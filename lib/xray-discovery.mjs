/**
 * Dual-method Google X-ray ATS query generation and live ATS API expansion/verification.
 * Supports non-crypto, crypto/Web3, or both tracks across Greenhouse, Ashby, Lever, Workday, and SmartRecruiters.
 */

import { existsSync, readFileSync } from 'node:fs';

export const XRAY_ATS_SOURCES = [
  { ats: 'Greenhouse', site: 'job-boards.greenhouse.io' },
  { ats: 'Ashby', site: 'jobs.ashbyhq.com' },
  { ats: 'Lever', site: 'jobs.lever.co' },
  { ats: 'Workday', site: 'myworkdayjobs.com' },
  { ats: 'SmartRecruiters', site: 'jobs.smartrecruiters.com' },
];

const NON_CRYPTO_TITLE_CLAUSE = '("Backend Engineer" OR "Software Engineer" OR "Platform Engineer" OR "Distributed Systems" OR "Golang" OR "Java" OR "Site Reliability Engineer")';
const CRYPTO_TITLE_CLAUSE = '("Backend Engineer" OR "Protocol Engineer" OR "Platform Engineer" OR "Infrastructure Engineer" OR "Golang" OR "Distributed Systems") ("crypto" OR "web3" OR "blockchain" OR "defi" OR "custody" OR "exchange" OR "stablecoin" OR "payments")';

function normalizeTrack(track = 'both') {
  const val = String(track || 'both').toLowerCase();
  if (val === 'crypto' || val === 'web3') return 'crypto';
  if (val === 'non-crypto' || val === 'noncrypto') return 'non-crypto';
  return 'both';
}

function locationClauseFor(locationMode = 'outside-india') {
  if (locationMode === 'india') {
    return '("Bengaluru" OR "Bangalore" OR "India") ("remote" OR "hybrid" OR "onsite")';
  }
  return '("Worldwide" OR "Remote" OR "visa sponsorship" OR "relocation" OR "Singapore" OR "London" OR "Amsterdam" OR "Berlin" OR "Dubai") ("remote" OR "hybrid")';
}

/**
 * Generate Google X-ray search strings across all 5 ATS domains.
 */
export function buildXrayQueries({ locationMode = 'outside-india', track = 'both', keywords = [] } = {}) {
  const mode = normalizeTrack(track);
  const locClause = locationClauseFor(locationMode);
  const extraClause = Array.isArray(keywords) && keywords.length
    ? ` (${keywords.map(k => `"${String(k).trim()}"`).filter(s => s !== '""').join(' OR ')})`
    : '';
  const tracks = mode === 'both' ? ['non-crypto', 'crypto'] : [mode];
  const queries = [];

  for (const t of tracks) {
    const titleClause = t === 'crypto' ? CRYPTO_TITLE_CLAUSE : NON_CRYPTO_TITLE_CLAUSE;
    for (const src of XRAY_ATS_SOURCES) {
      queries.push({
        track: t,
        ats: src.ats,
        site: src.site,
        query: `site:${src.site} ${titleClause}${extraClause} ${locClause}`,
      });
    }
  }
  return queries;
}

/**
 * Parse a raw X-ray URL into ATS metadata and whether it points to a job or a company board root.
 */
export function parseXrayUrl(rawUrl) {
  let u;
  try {
    u = new URL(String(rawUrl || '').trim());
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  const cleanUrl = `${u.origin}${u.pathname}${u.search}`.replace(/\/+$/, '');
  const parts = u.pathname.split('/').filter(Boolean);

  if (/greenhouse\.io$/i.test(host)) {
    const isEu = /\.eu\.greenhouse\.io$/i.test(host);
    const slug = parts[0] || '';
    if (!slug) return null;
    if (parts[1] === 'jobs' && parts[2]) {
      return { ats: 'Greenhouse', isEu, slug, jobId: parts[2], isBoardRoot: false, url: cleanUrl };
    }
    return { ats: 'Greenhouse', isEu, slug, jobId: null, isBoardRoot: parts.length === 1, url: cleanUrl };
  }

  const ghJid = u.searchParams.get('gh_jid');
  if (ghJid) {
    const guessedCompany = host.replace(/^(?:www\.|jobs\.|careers\.)/, '').split('.')[0] || null;
    return { ats: 'Greenhouse', isEu: false, slug: null, companyFallback: guessedCompany, jobId: ghJid, isBoardRoot: false, url: cleanUrl };
  }

  if (/jobs\.ashbyhq\.com$/i.test(host)) {
    const slug = parts[0] || '';
    if (!slug) return null;
    const maybeId = parts[1] && !/^application$/i.test(parts[1]) ? parts[1] : null;
    return { ats: 'Ashby', slug, jobId: maybeId, isBoardRoot: !maybeId, url: cleanUrl };
  }

  if (/lever\.co$/i.test(host)) {
    const isEu = /\.eu\.lever\.co$/i.test(host);
    const slug = parts[0] || '';
    if (!slug) return null;
    const maybeId = parts[1] && !/^apply$/i.test(parts[1]) ? parts[1] : null;
    return { ats: 'Lever', isEu, slug, jobId: maybeId, isBoardRoot: !maybeId, url: cleanUrl };
  }

  if (/jobs\.smartrecruiters\.com$/i.test(host)) {
    const slug = parts[0] || '';
    if (!slug) return null;
    return { ats: 'SmartRecruiters', slug, jobId: parts[1] || null, isBoardRoot: !parts[1], url: cleanUrl };
  }

  if (/myworkdayjobs\.com$/i.test(host)) {
    const slug = host.split('.')[0] || '';
    const isJob = /\/job\//i.test(u.pathname);
    return { ats: 'Workday', slug, jobId: isJob ? parts[parts.length - 1] : null, isBoardRoot: !isJob, url: cleanUrl };
  }

  return { ats: 'ATS', slug: host.replace(/^www\./, ''), jobId: null, isBoardRoot: false, url: cleanUrl };
}

/**
 * Read comma/newline separated URLs from a string, file path, or stdin ('-').
 */
export function readXrayInput(spec) {
  if (!spec) return [];
  let raw = '';
  if (spec === '-') {
    raw = readFileSync(0, 'utf8');
  } else if (existsSync(spec)) {
    raw = readFileSync(spec, 'utf8');
  } else {
    raw = String(spec);
  }
  const matches = raw.match(/https?:\/\/[^\s,;"'<>()]+/gi) || [];
  const seen = new Set();
  const out = [];
  for (const url of matches) {
    const cleaned = url.replace(/[.,;)]+$/, '');
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(cleaned);
  }
  return out;
}

function isoDateOrNull(raw) {
  if (!raw) return null;
  const parsed = typeof raw === 'number' ? new Date(raw) : new Date(String(raw));
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

function withinSinceWindow(postedDate, sinceDays) {
  if (!postedDate || !sinceDays) return true;
  const daysAgo = Math.floor((Date.now() - Date.parse(`${postedDate}T00:00:00Z`)) / (1000 * 60 * 60 * 24));
  return daysAgo <= sinceDays;
}

async function fetchJsonSafe(fetchFn, url) {
  try {
    const res = await fetchFn(url);
    if (!res?.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function fetchBoardPostings(parsed, fetchFn) {
  if (parsed.ats === 'Greenhouse' && parsed.slug) {
    const hosts = parsed.isEu
      ? ['boards-api.eu.greenhouse.io', 'boards-api.greenhouse.io']
      : ['boards-api.greenhouse.io', 'boards-api.eu.greenhouse.io'];
    for (const host of hosts) {
      const data = await fetchJsonSafe(fetchFn, `https://${host}/v1/boards/${encodeURIComponent(parsed.slug)}/jobs`);
      if (data && Array.isArray(data.jobs)) {
        return data.jobs.map(job => ({
          url: job.absolute_url || `https://job-boards.greenhouse.io/${parsed.slug}/jobs/${job.id}`,
          company: parsed.slug,
          title: job.title || '',
          location: job.location?.name || '',
          postedDate: isoDateOrNull(job.first_published || job.updated_at),
          id: String(job.id || ''),
        }));
      }
    }
  }
  if (parsed.ats === 'Ashby' && parsed.slug) {
    const data = await fetchJsonSafe(fetchFn, `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(parsed.slug)}`);
    if (data && Array.isArray(data.jobs)) {
      return data.jobs.map(job => ({
        url: job.jobUrl || `https://jobs.ashbyhq.com/${parsed.slug}/${job.id}`,
        company: parsed.slug,
        title: job.title || '',
        location: job.location || '',
        postedDate: isoDateOrNull(job.publishedAt || job.publishedDate),
        id: String(job.id || ''),
      }));
    }
  }
  if (parsed.ats === 'Lever' && parsed.slug) {
    const hosts = parsed.isEu ? ['api.eu.lever.co', 'api.lever.co'] : ['api.lever.co', 'api.eu.lever.co'];
    for (const host of hosts) {
      const arr = await fetchJsonSafe(fetchFn, `https://${host}/v0/postings/${encodeURIComponent(parsed.slug)}?mode=json`);
      if (Array.isArray(arr)) {
        return arr.map(job => ({
          url: job.hostedUrl || `https://jobs.lever.co/${parsed.slug}/${job.id}`,
          company: parsed.slug,
          title: job.text || '',
          location: job.categories?.location || '',
          postedDate: isoDateOrNull(job.createdAt),
          id: String(job.id || ''),
        }));
      }
    }
  }
  if (parsed.ats === 'SmartRecruiters' && parsed.slug) {
    const data = await fetchJsonSafe(fetchFn, `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(parsed.slug)}/postings?limit=100`);
    if (data && Array.isArray(data.content)) {
      return data.content.map(job => {
        const locParts = [job.location?.city, job.location?.region, job.location?.country].filter(Boolean);
        if (job.location?.remote) locParts.push('Remote');
        return {
          url: `https://jobs.smartrecruiters.com/${parsed.slug}/${job.id}`,
          company: job.company?.name || parsed.slug,
          title: job.name || '',
          location: locParts.join(', '),
          postedDate: isoDateOrNull(job.releasedDate),
          id: String(job.id || ''),
        };
      });
    }
  }
  return null;
}

/**
 * Verify direct X-ray URLs and expand ATS board root URLs into live, fresh entries.
 * Drops closed/404 postings when the ATS board responds without that job ID.
 */
export async function expandXrayTargets(urls, { sinceDays = 14, fetchFn = fetch, passesTitleFilter = () => true } = {}) {
  const boardCache = new Map();
  const seenUrls = new Set();
  const entries = [];
  const dropped = [];

  for (const rawUrl of urls || []) {
    const parsed = parseXrayUrl(rawUrl);
    if (!parsed) continue;

    if (parsed.slug && ['Greenhouse', 'Ashby', 'Lever', 'SmartRecruiters'].includes(parsed.ats)) {
      const cacheKey = `${parsed.ats}:${parsed.slug.toLowerCase()}`;
      if (!boardCache.has(cacheKey)) {
        boardCache.set(cacheKey, await fetchBoardPostings(parsed, fetchFn));
      }
      const jobs = boardCache.get(cacheKey);
      if (!jobs) {
        if (!parsed.isBoardRoot) {
          dropped.push({ url: parsed.url, reason: 'ats board unreachable or retired' });
        }
        continue;
      }

      const matchedJobs = parsed.isBoardRoot
        ? jobs.filter(job => passesTitleFilter(job.title))
        : jobs.filter(job => String(job.id).toLowerCase() === String(parsed.jobId || '').toLowerCase());

      if (!parsed.isBoardRoot && !matchedJobs.length) {
        dropped.push({ url: parsed.url, reason: 'posting closed or missing from live ATS API' });
        continue;
      }

      for (const job of matchedJobs) {
        if (!withinSinceWindow(job.postedDate, sinceDays)) {
          if (!parsed.isBoardRoot) dropped.push({ url: job.url, reason: `older than ${sinceDays} days (${job.postedDate})` });
          continue;
        }
        const key = job.url.toLowerCase().replace(/\/+$/, '');
        if (seenUrls.has(key)) continue;
        seenUrls.add(key);
        entries.push({
          url: job.url,
          company: job.company,
          title: job.title,
          location: job.location,
          postedDate: job.postedDate,
          discoveryMethod: 'xray',
        });
      }
      continue;
    }

    // Workday or custom-hosted ?gh_jid= URLs without direct slug expansion pass through for jdVerdict.
    if (!parsed.isBoardRoot) {
      const key = parsed.url.toLowerCase().replace(/\/+$/, '');
      if (seenUrls.has(key)) continue;
      seenUrls.add(key);
      entries.push({
        url: parsed.url,
        company: parsed.slug || parsed.companyFallback || 'employer',
        title: '',
        location: '',
        postedDate: null,
        discoveryMethod: 'xray',
      });
    }
  }

  return { entries, dropped };
}
