#!/usr/bin/env node
// @ts-check
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { config } from './config.mjs';
import { generateOutreachDraft } from './lib/draft-generator.mjs';
import { sendMail } from './lib/mail-sender.mjs';
import { recordOutreach, isAlreadyContacted } from './lib/outreach-tracker.mjs';

const args = process.argv.slice(2);
const isDryRun = args.includes('--dry-run');
const isDraftOnly = args.includes('--draft-only');
const shouldSend = args.includes('--send');
const targetCat = args.find((_, i) => args[i - 1] === '--category') || 'all';

// Optional delay parameter (default 2500ms = 2.5s for 1x1 safe sending)
const delayMs = parseInt(args.find((_, i) => args[i - 1] === '--delay') || '2500', 10);

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function cleanCompanyName(raw) {
  return raw
    .replace(/\s*\(YC[^)]*\)/gi, '')
    .replace(/\s*\(Sui\)/gi, '')
    .replace(/\s*\/ Category Labs/gi, '')
    .replace(/\s*\/ EigenLayer/gi, '')
    .trim();
}

function cleanRecipientGreeting(name, companyClean) {
  const lower = name.toLowerCase();
  if (
    lower.includes('team') ||
    lower.includes('careers') ||
    lower.includes('acquisition') ||
    lower.includes('people') ||
    lower.includes('recruiting') ||
    lower.includes('hiring')
  ) {
    return `${companyClean} Team`;
  }
  return name.trim().split(' ')[0];
}

async function main() {
  const inventoryPath = resolve(config.jobEmailerDir, 'data/inventory.json');
  const inventory = JSON.parse(readFileSync(inventoryPath, 'utf8'));

  const c1Keywords = ['YC', 'DevTools', 'High-Growth'];
  const c2Keywords = ['Crypto', 'Web3'];

  const targets = inventory.filter(item => {
    const cat = item.category || '';
    const isC1 = c1Keywords.some(k => cat.includes(k));
    const isC2 = c2Keywords.some(k => cat.includes(k));

    if (targetCat === '1') return isC1;
    if (targetCat === '2') return isC2;
    return isC1 || isC2;
  });

  console.log(`\n======================================================`);
  console.log(`🚀 JOB-EMAILER: 1x1 Outreach Sender`);
  console.log(`======================================================`);
  console.log(`Target: ${targetCat.toUpperCase()}`);
  console.log(`Mode: ${shouldSend ? 'LIVE SENDING (1x1 with ' + delayMs + 'ms pause)' : isDraftOnly ? 'CREATE DRAFTS IN MAIL.APP' : 'DRY RUN (Preview)'}`);
  console.log(`Resume Attachment: ${config.candidate.resumePath}`);
  console.log(`Total Staged Targets: ${targets.length}\n`);

  let count = 0;
  let sent = 0;
  let skipped = 0;
  let errors = 0;

  for (const item of targets) {
    count++;
    const email = (item.email || '').trim();
    const rawCompany = item.company;
    const cleanCompany = cleanCompanyName(rawCompany);
    const greetingName = cleanRecipientGreeting(item.name || '', cleanCompany);
    const catType = c2Keywords.some(k => (item.category || '').includes(k)) ? 'crypto' : 'general';

    console.log(`\n------------------------------------------------------`);
    console.log(`[${count}/${targets.length}] ${cleanCompany} -> ${greetingName} <${email}>`);
    console.log(`Original: "${item.name}" | Role: "${item.title || 'Team'}" | Category: ${catType}`);

    if (!email) {
      console.log(`  ⚠ Skipped: No email address.`);
      skipped++;
      continue;
    }

    if (isAlreadyContacted(email) && !isDryRun) {
      console.log(`  ⚠ Skipped: Already contacted previously in sent-history.tsv.`);
      skipped++;
      continue;
    }

    const draft = generateOutreachDraft({
      recipientName: greetingName,
      company: cleanCompany,
      category: catType
    });

    console.log(`Subject: "${draft.subject}"`);

    if (isDryRun || (!shouldSend && !isDraftOnly)) {
      console.log(`  [DRY RUN] Would send to ${email} with attachment: ${config.candidate.resumePath}`);
      continue;
    }

    try {
      const res = await sendMail({
        to: email,
        subject: draft.subject,
        body: draft.body,
        resumePath: config.candidate.resumePath
      }, {
        dryRun: false,
        draftOnly: isDraftOnly
      });

      console.log(`  ✔ Status: ${res.message}`);
      if (shouldSend) {
        recordOutreach({
          company: cleanCompany,
          recruiterName: item.name,
          email,
          status: 'sent',
          notes: `Batch Category ${catType} outreach`
        });
        sent++;
      }

      // Safe pacing between emails
      if (count < targets.length) {
        console.log(`  ⏳ Pausing ${delayMs / 1000}s before next send...`);
        await sleep(delayMs);
      }
    } catch (err) {
      console.error(`  ✖ Delivery Error for ${email}: ${err.message}`);
      errors++;
      // Wait a bit before continuing on error
      await sleep(1000);
    }
  }

  console.log(`\n======================================================`);
  console.log(`OUTREACH RUN COMPLETE`);
  console.log(`Total Targets: ${targets.length}`);
  console.log(`Successfully Sent: ${sent}`);
  console.log(`Skipped: ${skipped}`);
  console.log(`Errors: ${errors}`);
  console.log(`Log File: job-emailer/data/sent-history.tsv`);
  console.log(`======================================================\n`);
}

main().catch(err => {
  console.error('Fatal error in sender:', err);
  process.exit(1);
});
