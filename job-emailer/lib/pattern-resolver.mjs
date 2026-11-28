// @ts-check
import https from 'https';
import dns from 'dns';
import { promisify } from 'util';
import { config } from '../config.mjs';

const resolveMx = promisify(dns.resolveMx);

/**
 * Common company domain mapping for common tech companies
 */
const KNOWN_DOMAINS = {
  airtable: 'airtable.com',
  wheely: 'wheely.com',
  stripe: 'stripe.com',
  supabase: 'supabase.com',
  anthropic: 'anthropic.com',
  celonis: 'celonis.com',
  robinhood: 'robinhood.com',
  ripple: 'ripple.com',
  rain: 'rain.com',
  phantom: 'phantom.com',
  alchemy: 'alchemy.com',
  retool: 'retool.com',
  databricks: 'databricks.com',
  snowflake: 'snowflake.com',
  coinbase: 'coinbase.com',
  kraken: 'kraken.com',
  figma: 'figma.com',
  notion: 'notion.so',
  linear: 'linear.app',
  monad: 'monad.xyz',
  berachain: 'berachain.com'
};

/**
 * Infer primary web domain from company name
 * @param {string} companyName
 * @returns {string}
 */
export function inferDomain(companyName) {
  const norm = companyName.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (KNOWN_DOMAINS[norm]) return KNOWN_DOMAINS[norm];
  if (companyName.includes('.')) return companyName.toLowerCase().trim();
  return `${norm}.com`;
}

/**
 * Query Hunter.io for domain email pattern
 * @param {string} domain
 * @returns {Promise<{ pattern: string, confidence: number } | null>}
 */
export async function getHunterDomainPattern(domain) {
  if (!config.keys.hunter) return null;
  return new Promise((resolve) => {
    const url = `https://api.hunter.io/v2/domain-search?domain=${encodeURIComponent(domain)}&api_key=${config.keys.hunter}`;
    https.get(url, { headers: { 'User-Agent': 'job-emailer/1.0' } }, res => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json?.data?.pattern) {
            resolve({
              pattern: json.data.pattern,
              confidence: json.data.score || 80
            });
            return;
          }
        } catch {
          // ignore
        }
        resolve(null);
      });
    }).on('error', () => resolve(null));
  });
}

/**
 * Formats full name into email based on pattern
 * @param {string} firstName
 * @param {string} lastName
 * @param {string} domain
 * @param {string} pattern - e.g. "{first}.{last}", "{first}", "{f}{last}"
 * @returns {string}
 */
export function formatEmailFromPattern(firstName, lastName, domain, pattern = '{first}.{last}') {
  const f = firstName.toLowerCase().replace(/[^a-z]/g, '');
  const l = lastName.toLowerCase().replace(/[^a-z]/g, '');
  const fi = f ? f[0] : '';
  const li = l ? l[0] : '';

  let user = pattern
    .replace('{first}', f)
    .replace('{last}', l)
    .replace('{f}', fi)
    .replace('{l}', li);

  // Fallback to {first}.{last} if pattern couldn't be resolved
  if (!user || user.includes('{')) {
    user = l ? `${f}.${l}` : f;
  }

  return `${user}@${domain}`;
}

/**
 * Validate that domain has active MX records
 * @param {string} domain
 * @returns {Promise<boolean>}
 */
export async function verifyDomainMx(domain) {
  try {
    const records = await resolveMx(domain);
    return Array.isArray(records) && records.length > 0;
  } catch {
    return false;
  }
}
