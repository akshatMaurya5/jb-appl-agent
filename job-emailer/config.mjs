// @ts-check
import { existsSync, readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import * as yaml from 'js-yaml';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..');

// Load environment variables from .env if present
function loadEnv() {
  const envPaths = [
    resolve(REPO_ROOT, '.env'),
    resolve(__dirname, '.env'),
    resolve(REPO_ROOT, '.env.local')
  ];
  for (const envPath of envPaths) {
    if (!existsSync(envPath)) continue;
    try {
      const content = readFileSync(envPath, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;
        const eqIdx = trimmed.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    } catch {
      // ignore
    }
  }
}

loadEnv();

// Load candidate details from config/profile.yml
function loadProfile() {
  const defaultResume = resolve(process.env.HOME || '', 'Documents/Resume.pdf');
  const emptyProfile = {
    name: process.env.CANDIDATE_NAME || 'Your Name',
    email: process.env.CANDIDATE_EMAIL || '',
    phone: process.env.CANDIDATE_PHONE || '',
    linkedin: process.env.CANDIDATE_LINKEDIN || '',
    github: process.env.CANDIDATE_GITHUB || '',
    resumePath: process.env.CANDIDATE_RESUME_PATH || defaultResume
  };
  const profilePath = resolve(REPO_ROOT, 'config/profile.yml');
  if (!existsSync(profilePath)) {
    return emptyProfile;
  }
  try {
    const raw = yaml.load(readFileSync(profilePath, 'utf8')) || {};
    const c = raw.candidate || {};
    const resume = c.resume_path || emptyProfile.resumePath;
    const normalizeUrl = (u) => (!u ? '' : (u.startsWith('http') ? u : `https://${u}`));
    return {
      name: c.full_name || emptyProfile.name,
      email: c.email || emptyProfile.email,
      phone: c.phone || emptyProfile.phone,
      linkedin: normalizeUrl(c.linkedin) || emptyProfile.linkedin,
      github: normalizeUrl(c.github) || emptyProfile.github,
      resumePath: resume
    };
  } catch {
    return emptyProfile;
  }
}

export const config = {
  repoRoot: REPO_ROOT,
  jobEmailerDir: __dirname,
  candidate: loadProfile(),
  keys: {
    apollo: process.env.APOLLO_API_KEY || '',
    hunter: process.env.HUNTER_API_KEY || '',
    prospeo: process.env.PROSPEO_API_KEY || ''
  }
};
