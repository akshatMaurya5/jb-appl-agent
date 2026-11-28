// @ts-check
import https from 'https';
import fs from 'fs';
import path from 'path';
import { config } from '../config.mjs';

const INVENTORY_JSON_PATH = path.resolve(config.jobEmailerDir, 'data/inventory.json');
const INVENTORY_TSV_PATH = path.resolve(config.jobEmailerDir, 'data/inventory.tsv');

/**
 * Fetch all contacts from Apollo API
 * @returns {Promise<any[]>}
 */
export async function fetchAllApolloContacts() {
  if (!config.keys.apollo) {
    throw new Error('APOLLO_API_KEY is not set in environment or job-emailer/.env');
  }

  const allContacts = [];
  let page = 1;
  let totalPages = 1;

  while (page <= totalPages) {
    const postData = JSON.stringify({ page, per_page: 50 });
    const res = await new Promise((resolve, reject) => {
      const req = https.request('https://api.apollo.io/v1/contacts/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData),
          'X-Api-Key': config.keys.apollo,
          'User-Agent': 'job-emailer/1.0'
        }
      }, (r) => {
        let body = '';
        r.on('data', chunk => body += chunk);
        r.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(new Error(`Failed to parse Apollo JSON on page ${page}`));
          }
        });
      });
      req.on('error', reject);
      req.write(postData);
      req.end();
    });

    if (res.contacts && Array.isArray(res.contacts)) {
      allContacts.push(...res.contacts);
    }
    totalPages = res.pagination?.total_pages || 1;
    page++;
  }

  return allContacts;
}

/**
 * Categorize a contact based on company and location
 * @param {any} c
 * @returns {string}
 */
export function categorizeContact(c) {
  const company = (c.organization_name || c.account?.name || '').toLowerCase();
  const email = (c.email || c.contact_emails?.[0]?.email || '').toLowerCase();
  const loc = `${c.city || ''} ${c.state || ''} ${c.country || ''} ${c.formatted_address || ''}`.toLowerCase();
  const title = (c.title || '').toLowerCase();

  const isUk = loc.includes('united kingdom') || loc.includes('london') || loc.includes('england') || loc.includes('uk');
  const isIreland = loc.includes('ireland') || loc.includes('dublin');
  const isIndia = loc.includes('india') || loc.includes('bengaluru') || loc.includes('bangalore') || loc.includes('hyderabad') || loc.includes('delhi') || loc.includes('gurugram') || loc.includes('mumbai');
  const isNetherlands = loc.includes('netherlands') || loc.includes('amsterdam') || loc.includes('almere');
  const isSingapore = loc.includes('singapore');
  const isGermany = loc.includes('germany') || loc.includes('berlin') || loc.includes('munich');
  const isUs = loc.includes('united states') || loc.includes('usa') || loc.includes('california') || loc.includes('new york') || loc.includes('texas') || loc.includes('florida') || loc.includes('washington') || loc.includes('oregon') || loc.includes('ohio') || loc.includes('wyoming') || loc.includes('north carolina') || loc.includes('massachusetts') || loc.includes('illinois') || loc.includes('michigan');

  if (company.includes('coinbase') || email.includes('coinbase.com')) {
    if (isIndia) return 'Coinbase (India)';
    if (isSingapore) return 'Coinbase (Singapore)';
    if (isUk) return 'Coinbase (UK)';
    if (isUs) return 'Coinbase (US)';
    return 'Coinbase (Global)';
  }

  if (company.includes('meta') || email.includes('@meta.com') || email.includes('@fb.com')) {
    if (isUk) return 'Meta (London)';
    if (isIreland || title.includes('emea')) return 'Meta (Dublin / EMEA)';
    return 'Meta (Global)';
  }

  if (company.includes('bloomberg') || email.includes('bloomberg')) {
    if (isUk) return 'Bloomberg (London)';
    if (isIreland) return 'Bloomberg (Dublin)';
    return 'Bloomberg (US / Global)';
  }

  if (company.includes('airtable') || email.includes('airtable.com')) {
    return 'Airtable';
  }

  if (company.includes('uber') || email.includes('@uber.com')) {
    if (isIndia) return 'Uber (India)';
    return 'Uber (Global)';
  }

  if (company.includes('databricks') || email.includes('databricks.com')) {
    if (isNetherlands) return 'Databricks (Amsterdam)';
    if (isIndia) return 'Databricks (India)';
    return 'Databricks (Global)';
  }

  if (company.includes('booking') || email.includes('booking.com')) {
    if (isIndia) return 'Booking.com (India)';
    return 'Booking.com (Outside India)';
  }

  if (company.includes('airbnb') || email.includes('airbnb.com')) {
    if (isIndia) return 'Airbnb (India)';
    return 'Airbnb (Outside India)';
  }

  if (company.includes('rippling') || email.includes('rippling.com')) {
    if (isIndia) return 'Rippling (India)';
    return 'Rippling (Global)';
  }

  if (company.includes('ebay') || email.includes('ebay.com')) {
    if (isIreland) return 'eBay (Ireland)';
    return 'eBay (Global)';
  }

  if (company.includes('bytedance') || company.includes('tiktok') || email.includes('bytedance.com')) {
    if (isSingapore) return 'ByteDance (Singapore)';
    if (isUk) return 'ByteDance (London)';
    if (isGermany) return 'ByteDance (Germany)';
    return 'ByteDance (Global)';
  }

  return 'Other';
}

/**
 * Synchronize Apollo contacts to local inventory files
 */
export async function syncInventory() {
  const rawContacts = await fetchAllApolloContacts();

  const inventory = rawContacts.map(c => {
    const first = c.first_name || (c.name || '').split(' ')[0] || '';
    const last = c.last_name || (c.name || '').split(' ').slice(1).join(' ') || '';
    const email = c.email || c.contact_emails?.[0]?.email || '';
    const company = c.organization_name || c.account?.name || '';
    const category = categorizeContact(c);
    const loc = [c.city, c.state, c.country].filter(Boolean).join(', ');

    return {
      id: c.id,
      name: c.name || `${first} ${last}`.trim(),
      firstName: first,
      lastName: last,
      title: c.title || 'Recruiter',
      company,
      category,
      email,
      hasEmail: Boolean(email),
      location: loc || c.formatted_address || '',
      linkedin: c.linkedin_url || '',
      source: 'apollo-crm',
      syncedAt: new Date().toISOString()
    };
  });

  // Ensure data directory exists
  const dataDir = path.dirname(INVENTORY_JSON_PATH);
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  // 1. Write JSON
  fs.writeFileSync(INVENTORY_JSON_PATH, JSON.stringify(inventory, null, 2), 'utf8');

  // 2. Write TSV
  const headers = ['Category', 'Company', 'Name', 'Title', 'Email', 'Location', 'LinkedIn', 'HasEmail'];
  const tsvRows = [headers.join('\t')];
  for (const item of inventory) {
    tsvRows.push([
      item.category.replace(/[\t\n\r]/g, ' '),
      item.company.replace(/[\t\n\r]/g, ' '),
      item.name.replace(/[\t\n\r]/g, ' '),
      item.title.replace(/[\t\n\r]/g, ' '),
      item.email.replace(/[\t\n\r]/g, ' '),
      item.location.replace(/[\t\n\r]/g, ' '),
      item.linkedin.replace(/[\t\n\r]/g, ' '),
      item.hasEmail ? 'yes' : 'no'
    ].join('\t'));
  }
  fs.writeFileSync(INVENTORY_TSV_PATH, tsvRows.join('\n'), 'utf8');

  return inventory;
}

/**
 * Load local inventory
 * @returns {any[]}
 */
export function loadLocalInventory() {
  if (!fs.existsSync(INVENTORY_JSON_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(INVENTORY_JSON_PATH, 'utf8'));
  } catch {
    return [];
  }
}
