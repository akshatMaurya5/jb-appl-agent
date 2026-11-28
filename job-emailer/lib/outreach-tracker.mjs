// @ts-check
import { existsSync, readFileSync, appendFileSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { config } from '../config.mjs';

const TRACKER_PATH = resolve(config.jobEmailerDir, 'data/sent-history.tsv');

/**
 * Initialize tracker TSV if missing
 */
function ensureTrackerFile() {
  if (!existsSync(TRACKER_PATH)) {
    writeFileSync(TRACKER_PATH, 'timestamp\tcompany\trecruiter_name\temail\tstatus\tnotes\n', 'utf8');
  }
}

/**
 * Check if a recruiter email was already sent
 * @param {string} email
 * @returns {boolean}
 */
export function isAlreadyContacted(email) {
  ensureTrackerFile();
  const content = readFileSync(TRACKER_PATH, 'utf8');
  const lines = content.split(/\r?\n/).slice(1);
  const target = email.toLowerCase().trim();
  return lines.some(line => {
    const parts = line.split('\t');
    return parts[3] && parts[3].toLowerCase().trim() === target;
  });
}

/**
 * Log sent outreach to sent-history.tsv
 * @param {Object} entry
 * @param {string} entry.company
 * @param {string} entry.recruiterName
 * @param {string} entry.email
 * @param {string} [entry.status]
 * @param {string} [entry.notes]
 */
export function recordOutreach({ company, recruiterName, email, status = 'sent', notes = '' }) {
  ensureTrackerFile();
  const timestamp = new Date().toISOString();
  const clean = s => String(s || '').replace(/[\t\r\n]/g, ' ').trim();
  const row = `${timestamp}\t${clean(company)}\t${clean(recruiterName)}\t${clean(email)}\t${clean(status)}\t${clean(notes)}\n`;
  appendFileSync(TRACKER_PATH, row, 'utf8');
}

/**
 * Get all past outreach history
 * @returns {Array<{ timestamp: string, company: string, recruiterName: string, email: string, status: string, notes: string }>}
 */
export function getOutreachHistory() {
  ensureTrackerFile();
  const content = readFileSync(TRACKER_PATH, 'utf8');
  const lines = content.split(/\r?\n/).filter(Boolean);
  if (lines.length <= 1) return [];
  return lines.slice(1).map(l => {
    const [timestamp, company, recruiterName, email, status, notes] = l.split('\t');
    return { timestamp, company, recruiterName, email, status, notes };
  });
}
