// @ts-check
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';
import { config } from '../config.mjs';

function loadHighlightsFromCv(maxBullets = 3) {
  const cvPath = resolve(config.repoRoot, 'cv.md');
  if (!existsSync(cvPath)) return [];
  try {
    const lines = readFileSync(cvPath, 'utf8').split(/\r?\n/);
    const bullets = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith('- **')) {
        bullets.push(trimmed.replace(/\*\*/g, ''));
        if (bullets.length >= maxBullets) break;
      }
    }
    return bullets;
  } catch {
    return [];
  }
}

/**
 * Generate personalized Software Engineer application email
 * @param {Object} params
 * @param {string} params.recipientName - e.g. "Jane" or "Team"
 * @param {string} params.company - e.g. "PostHog" or "Stripe"
 * @param {string} [params.category] - "crypto" or "general"
 * @param {string} [params.customCompanyNote] - optional custom opening sentence
 * @param {string[]} [params.highlights] - optional bullet highlights from cv.md
 * @returns {{ subject: string, body: string }}
 */
export function generateOutreachDraft({ recipientName, company, category = 'general', customCompanyNote, highlights }) {
  const firstName = recipientName.trim().split(' ')[0] || 'there';
  const c = config.candidate;

  // STRICT RULE: Only standard hyphens (-), absolutely NO em dashes (— or –)
  const subject = `Software Engineer Application - ${company} - ${c.name}`;

  const isCrypto = category === 'crypto' ||
                   /crypto|web3|monad|uniswap|chainlink|alchemy|caldera|eigen|hyperlane|espresso|celestia|phantom|mysten|berachain/i.test(company);

  let opening = customCompanyNote;
  if (!opening) {
    if (isCrypto) {
      opening = `I have followed ${company}'s work in decentralized systems and blockchain infrastructure with great interest, and I am writing to express my strong interest in software and backend engineering opportunities at ${company}.`;
    } else {
      opening = `I have followed ${company}'s work and engineering platform with great interest, and I am writing to express my strong interest in software and backend engineering opportunities at ${company}.`;
    }
  }

  const resolvedHighlights = (Array.isArray(highlights) && highlights.length)
    ? highlights
    : loadHighlightsFromCv(isCrypto ? 4 : 3);

  const defaultBullets = [
    '- Distributed Systems & Backend Architecture: Engineered and scaled production backend services and event-driven pipelines.',
    '- Performance & Reliability: Improved system throughput, observability, and fault tolerance across high-concurrency workloads.',
    '- End-to-End Product Delivery: Built, tested, and operated cloud-native microservices and developer infrastructure.'
  ];

  const bulletsText = (resolvedHighlights.length ? resolvedHighlights : defaultBullets).join('\n');
  const backgroundSection = `By way of background, here is a brief snapshot of my engineering experience:

${bulletsText}`;

  const closing = `I have attached my resume for your review. Do you have any open roles or upcoming openings for backend or software engineers on your team? I would love to be considered.`;

  const contactLine = [c.phone, c.linkedin ? c.linkedin.replace(/^https?:\/\//, '') : '']
    .filter(Boolean)
    .join(' | ');
  const githubLine = c.github ? `\n${c.github.replace(/^https?:\/\//, '')}` : '';
  const signatureLines = [c.name, contactLine].filter(Boolean).join('\n') + githubLine;

  const body = `Hi ${firstName},

I hope you are having a great week.

${opening}

${backgroundSection}

${closing}

Best regards,
${signatureLines}`;

  return { subject, body };
}
