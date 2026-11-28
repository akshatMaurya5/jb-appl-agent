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
  const profilePath = resolve(REPO_ROOT, 'config/profile.yml');
  if (!existsSync(profilePath)) {
    return {
      name: 'Akshat Maurya',
      email: 'mauryaakshat5@gmail.com',
      phone: '+91-7889021799',
      linkedin: 'https://linkedin.com/in/akshatMaurya5',
      resumePath: resolve(process.env.HOME || '', 'Desktop/Akshat_Maurya_CV.pdf')
    };
  }
  try {
    const raw = yaml.load(readFileSync(profilePath, 'utf8')) || {};
    const c = raw.candidate || {};
    let resume = c.resume_path || resolve(process.env.HOME || '', 'Desktop/Akshat_Maurya_CV.pdf');
    if (!existsSync(resume)) {
      const alt = resolve(process.env.HOME || '', 'Desktop/Akshat_Maurya_CV.pdf');
      if (existsSync(alt)) resume = alt;
    }
    return {
      name: c.full_name || 'Akshat Maurya',
      email: c.email || 'mauryaakshat5@gmail.com',
      phone: c.phone || '+91-7889021799',
      linkedin: c.linkedin ? (c.linkedin.startsWith('http') ? c.linkedin : `https://${c.linkedin}`) : 'https://linkedin.com/in/akshatMaurya5',
      resumePath: resume
    };
  } catch {
    return {
      name: 'Akshat Maurya',
      email: 'mauryaakshat5@gmail.com',
      phone: '+91-7889021799',
      linkedin: 'https://linkedin.com/in/akshatMaurya5',
      resumePath: resolve(process.env.HOME || '', 'Desktop/Akshat_Maurya_CV.pdf')
    };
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
