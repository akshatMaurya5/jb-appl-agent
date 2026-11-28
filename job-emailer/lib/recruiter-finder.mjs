// @ts-check
import https from 'https';
import { config } from '../config.mjs';
import { inferDomain, getHunterDomainPattern, formatEmailFromPattern } from './pattern-resolver.mjs';

/**
 * @typedef {Object} Recruiter
 * @property {string} name
 * @property {string} firstName
 * @property {string} lastName
 * @property {string} title
 * @property {string} email
 * @property {string} [linkedin]
 * @property {string} source
 */

/**
 * Helper to make JSON requests with Apollo API key
 */
async function apolloFetch(endpoint, method = 'GET', body = null) {
  if (!config.keys.apollo) return null;
  return new Promise((resolve) => {
    const url = endpoint.startsWith('http') ? endpoint : `https://api.apollo.io${endpoint}`;
    const urlObj = new URL(url);
    const postData = body ? JSON.stringify(body) : null;

    const req = https.request({
      protocol: urlObj.protocol,
      hostname: urlObj.hostname,
      port: urlObj.port || 443,
      path: urlObj.pathname + urlObj.search,
      method,
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': config.keys.apollo,
        'User-Agent': 'job-emailer/1.0',
        ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {})
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch {
          resolve(null);
        }
      });
    });

    req.on('error', () => resolve(null));
    if (postData) req.write(postData);
    req.end();
  });
}

/**
 * Search user's Apollo Contacts / CRM (works seamlessly on Free plan)
 * @param {string} companyName
 * @param {string} domain
 * @returns {Promise<Recruiter[]>}
 */
export async function findRecruitersViaApolloContacts(companyName, domain) {
  if (!config.keys.apollo) return [];

  const data = await apolloFetch('/v1/contacts/search', 'POST', {
    q_keywords: companyName,
    page: 1,
    per_page: 25
  });

  if (!data?.contacts || !Array.isArray(data.contacts)) return [];

  const recruiters = [];
  const compNorm = companyName.toLowerCase();
  const domainNorm = domain.toLowerCase().replace(/^www\./, '');

  for (const c of data.contacts) {
    const orgName = (c.organization_name || c.account?.name || '').toLowerCase();
    const contactEmail = (c.email || c.contact_emails?.[0]?.email || '').toLowerCase();

    // Check if contact belongs to company
    const matchesOrg = orgName.includes(compNorm) || 
                       compNorm.includes(orgName) || 
                       contactEmail.endsWith(`@${domainNorm}`);
    if (!matchesOrg) continue;

    const first = c.first_name || (c.name || '').split(' ')[0] || '';
    const last = c.last_name || (c.name || '').split(' ').slice(1).join(' ') || '';
    const email = c.email || c.contact_emails?.[0]?.email || formatEmailFromPattern(first, last, domain);

    if (first && email) {
      recruiters.push({
        name: c.name || `${first} ${last}`.trim(),
        firstName: first,
        lastName: last,
        title: c.title || 'Technical Recruiter',
        email,
        linkedin: c.linkedin_url || '',
        source: 'apollo-contacts'
      });
    }
  }

  return recruiters;
}

/**
 * Find recruiters via Apollo.io search (requires Paid Apollo tier)
 * @param {string} companyName
 * @param {string} domain
 * @returns {Promise<Recruiter[]>}
 */
export async function findRecruitersViaApollo(companyName, domain) {
  if (!config.keys.apollo) return [];

  const data = await apolloFetch('/v1/mixed_people/search', 'POST', {
    q_organization_domains: domain,
    person_titles: [
      'Technical Recruiter',
      'Senior Technical Recruiter',
      'Engineering Recruiter',
      'Talent Acquisition Partner',
      'Lead Technical Recruiter',
      'Head of Talent',
      'Recruiter'
    ],
    page: 1,
    per_page: 8
  });

  const people = data?.people || [];
  return people.map(p => {
    const first = p.first_name || (p.name || '').split(' ')[0] || '';
    const last = p.last_name || (p.name || '').split(' ').slice(1).join(' ') || '';
    return {
      name: p.name || `${first} ${last}`.trim(),
      firstName: first,
      lastName: last,
      title: p.title || 'Technical Recruiter',
      email: p.email || formatEmailFromPattern(first, last, domain),
      linkedin: p.linkedin_url || '',
      source: 'apollo-prospects'
    };
  }).filter(p => p.firstName && (p.email || p.name));
}

/**
 * Enrich a single person or find their verified email via Prospeo API
 * @param {Object} params
 * @param {string} [params.firstName]
 * @param {string} [params.lastName]
 * @param {string} [params.fullName]
 * @param {string} [params.companyName]
 * @param {string} [params.companyWebsite]
 * @param {string} [params.linkedinUrl]
 * @returns {Promise<{ email: string, status: string, title?: string, linkedin?: string } | null>}
 */
export async function enrichViaProspeo(params) {
  if (!config.keys.prospeo) return null;

  const dataPayload = {};
  if (params.linkedinUrl) dataPayload.linkedin_url = params.linkedinUrl;
  if (params.fullName) dataPayload.full_name = params.fullName;
  if (params.firstName) dataPayload.first_name = params.firstName;
  if (params.lastName) dataPayload.last_name = params.lastName;
  if (params.companyName) dataPayload.company_name = params.companyName;
  if (params.companyWebsite) dataPayload.company_website = params.companyWebsite;

  return new Promise((resolve) => {
    const postData = JSON.stringify({
      only_verified_email: true,
      data: dataPayload
    });

    const req = https.request('https://api.prospeo.io/enrich-person', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-KEY': config.keys.prospeo,
        'Content-Length': Buffer.byteLength(postData),
        'User-Agent': 'job-emailer/1.0'
      }
    }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.person?.email?.email) {
            resolve({
              email: json.person.email.email,
              status: json.person.email.status || 'VERIFIED',
              title: json.person.current_job_title,
              linkedin: json.person.linkedin_url
            });
            return;
          }
        } catch {
          // ignore
        }
        resolve(null);
      });
    });

    req.on('error', () => resolve(null));
    req.write(postData);
    req.end();
  });
}

/**
 * Find recruiters via Hunter.io API
 * @param {string} domain
 * @returns {Promise<Recruiter[]>}
 */
export async function findRecruitersViaHunter(domain) {
  if (!config.keys.hunter) return [];

  return new Promise((resolve) => {
    const url = `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(domain)}&department=recruiting,human_resources&api_key=${config.keys.hunter}`;
    https.get(url, { headers: { 'User-Agent': 'job-emailer/1.0' } }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const emails = json?.data?.emails || [];
          const results = emails.map(e => {
            const first = e.first_name || (e.value || '').split('@')[0].split('.')[0] || '';
            const last = e.last_name || (e.value || '').split('@')[0].split('.')[1] || '';
            const fullName = `${first} ${last}`.trim() || e.value.split('@')[0];
            return {
              name: fullName,
              firstName: first || fullName,
              lastName: last,
              title: e.position || 'Talent Acquisition',
              email: e.value,
              linkedin: e.linkedin || '',
              source: 'hunter'
            };
          });
          resolve(results);
          return;
        } catch {
          // ignore
        }
        resolve([]);
      });
    }).on('error', () => resolve([]));
  });
}

/**
 * Find recruiters for a target company across available providers
 * @param {string} companyName
 * @param {Object} [options]
 * @param {string} [options.domain]
 * @param {string} [options.pattern]
 * @returns {Promise<{ domain: string, recruiters: Recruiter[], provider: string }>}
 */
export async function discoverRecruiters(companyName, options = {}) {
  const domain = options.domain || inferDomain(companyName);

  // 1. Search Apollo Saved Contacts (Free tier works, 600+ user contacts)
  if (config.keys.apollo) {
    const contactResults = await findRecruitersViaApolloContacts(companyName, domain);
    if (contactResults.length > 0) {
      return { domain, recruiters: contactResults, provider: 'apollo-contacts' };
    }
  }

  // 2. Try Apollo Prospects Search (if paid plan available)
  if (config.keys.apollo) {
    const apolloResults = await findRecruitersViaApollo(companyName, domain);
    if (apolloResults.length > 0) {
      return { domain, recruiters: apolloResults, provider: 'apollo-search' };
    }
  }

  // 3. Try Hunter.io API if key is present
  if (config.keys.hunter) {
    const hunterResults = await findRecruitersViaHunter(domain);
    if (hunterResults.length > 0) {
      return { domain, recruiters: hunterResults, provider: 'hunter' };
    }
  }

  // 4. Default / Pattern resolution
  let pattern = options.pattern;
  if (!pattern && config.keys.hunter) {
    const patInfo = await getHunterDomainPattern(domain);
    if (patInfo?.pattern) pattern = patInfo.pattern;
  }
  if (!pattern) pattern = '{first}.{last}';

  return {
    domain,
    recruiters: [],
    provider: 'none (no recruiters matched in saved contacts or APIs)'
  };
}
