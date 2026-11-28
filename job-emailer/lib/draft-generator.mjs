// @ts-check
import { config } from '../config.mjs';

/**
 * Generate personalized Software Engineer application email
 * @param {Object} params
 * @param {string} params.recipientName - e.g. "Coua" or "Karan"
 * @param {string} params.company - e.g. "PostHog" or "Monad Labs"
 * @param {string} [params.category] - "crypto" or "general"
 * @param {string} [params.customCompanyNote] - optional custom opening sentence
 * @returns {{ subject: string, body: string }}
 */
export function generateOutreachDraft({ recipientName, company, category = 'general', customCompanyNote }) {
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

  let backgroundSection = '';
  if (isCrypto) {
    backgroundSection = `By way of background, I am a Software Engineer with 2.5 years of experience building high-throughput distributed systems, low-latency queues, and on-chain event pipelines:

- High-Scale Distributed Systems (Visa): Engineered mission-critical event infrastructure processing 200M+ transactions/day across active-active data centers using Apache Kafka, sustaining 99.9% availability through network degradations.
- Ultra-Low Latency Ingestion: Re-architected persistence using OpenHFT Chronicle Queue, achieving ~1M events/sec off-heap memory-mapped throughput.
- On-Chain Analytics & Indexing (Samaritan AI): Analyzed 1M+ Uniswap transactions on Ethereum using SQL and BigQuery, and built custom subgraphs via The Graph protocol for real-time contract event indexing.
- Concurrent Backend Services (Storefox AI): Engineered distributed event pipelines using Go and Kafka with sub-second delivery latency.`;
  } else {
    backgroundSection = `By way of background, I am a Software Engineer with 2.5 years of experience building high-throughput, low-latency distributed systems and event-driven backend services:

- High-Scale Distributed Systems (Visa): Engineered mission-critical notification and telemetry infrastructure processing 200M+ transactions/day across active-active data centers using Apache Kafka, sustaining 99.9% availability.
- High-Performance Ingestion: Redesigned profiling persistence to OpenHFT Chronicle Queue, achieving ~1M events/sec throughput leveraging off-heap memory-mapped architecture.
- Event-Driven Backend Services (Storefox AI): Engineered high-concurrency event services on Go and Kafka, delivering sub-second alert latency to 50k+ active users.`;
  }

  const closing = `I have attached my resume for your review. Do you have any open roles or upcoming openings for backend or software engineers on your team? I would love to be considered.`;

  const body = `Hi ${firstName},

I hope you are having a great week.

${opening}

${backgroundSection}

${closing}

Best regards,
${c.name}
${c.phone} | linkedin.com/in/akshatMaurya5
github.com/akshatMaurya5`;

  return { subject, body };
}
