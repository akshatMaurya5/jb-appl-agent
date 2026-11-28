#!/usr/bin/env node
// @ts-check
import { readFileSync } from 'fs';
import { resolve } from 'path';
import { execSync } from 'child_process';
import { config } from './config.mjs';
import { generateOutreachDraft } from './lib/draft-generator.mjs';
import { sendMail } from './lib/mail-sender.mjs';
import { recordOutreach, isAlreadyContacted } from './lib/outreach-tracker.mjs';

const BATCH_SIZE = 5;
const EMAIL_PAUSE_MS = 4000;  // 4s between emails
const BATCH_PAUSE_MS = 10000; // 10s between batches of 5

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

function ensureMailAppHealthy() {
  try {
    execSync('osascript -e \'tell application "Mail" to get count of accounts\'', { timeout: 5000, stdio: 'pipe' });
  } catch {
    console.log('  ⚠️ Mail.app unresponsive, restarting Mail...');
    try {
      execSync('killall Mail', { stdio: 'ignore' });
    } catch {}
    execSync('sleep 2 && open -a Mail && sleep 3', { stdio: 'ignore' });
  }
}

async function main() {
  const inventoryPath = resolve(config.jobEmailerDir, 'data/inventory.json');
  const inventory = JSON.parse(readFileSync(inventoryPath, 'utf8'));

  const c1Keywords = ['YC', 'DevTools', 'High-Growth'];
  const c2Keywords = ['Crypto', 'Web3'];

  const allTargets = inventory.filter(item => {
    const cat = item.category || '';
    return c1Keywords.some(k => cat.includes(k)) || c2Keywords.some(k => cat.includes(k));
  });

  // Filter out any contact that was already sent (especially Greptile and Karan Goel)
  const pendingTargets = allTargets.filter(item => {
    const email = (item.email || '').trim().toLowerCase();
    return email && !isAlreadyContacted(email);
  });

  console.log(`\n======================================================`);
  console.log(`🚀 BATCH OUTREACH DISPATCHER`);
  console.log(`======================================================`);
  console.log(`Total Targets in Directory: ${allTargets.length}`);
  console.log(`Already Contacted (SKIPPED): ${allTargets.length - pendingTargets.length}`);
  console.log(`Pending to Deliver: ${pendingTargets.length}`);
  console.log(`Batch Size: ${BATCH_SIZE} emails per batch`);
  console.log(`Pacing: ${EMAIL_PAUSE_MS / 1000}s per email, ${BATCH_PAUSE_MS / 1000}s per batch`);
  console.log(`Attachment: ${config.candidate.resumePath}\n`);

  ensureMailAppHealthy();

  let sentCount = 0;
  let failedCount = 0;

  for (let i = 0; i < pendingTargets.length; i++) {
    const item = pendingTargets[i];
    const email = (item.email || '').trim();
    const rawCompany = item.company;
    const cleanCompany = cleanCompanyName(rawCompany);
    const greetingName = cleanRecipientGreeting(item.name || '', cleanCompany);
    const catType = c2Keywords.some(k => (item.category || '').includes(k)) ? 'crypto' : 'general';

    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const itemInBatch = (i % BATCH_SIZE) + 1;

    console.log(`\n[Batch ${batchNum} | #${itemInBatch}/${BATCH_SIZE} | Total: ${i + 1}/${pendingTargets.length}]`);
    console.log(`🏢 Company: ${cleanCompany} (from: "${rawCompany}")`);
    console.log(`👤 Recipient: ${item.name} (${greetingName}) <${email}>`);
    console.log(`💼 Role: ${item.title || 'Team'} | Category: ${catType}`);

    // Extra safety guard against duplicate
    if (isAlreadyContacted(email)) {
      console.log(`  ⚠️ Double-check: ${email} already in sent-history.tsv. Skipping!`);
      continue;
    }

    const draft = generateOutreachDraft({
      recipientName: greetingName,
      company: cleanCompany,
      category: catType
    });

    console.log(`📧 Subject: "${draft.subject}"`);

    let delivered = false;
    // Attempt 1
    try {
      const res = await sendMail({
        to: email,
        subject: draft.subject,
        body: draft.body,
        resumePath: config.candidate.resumePath
      });
      console.log(`  ✔ Status: ${res.message}`);
      recordOutreach({
        company: cleanCompany,
        recruiterName: item.name,
        email,
        status: 'sent',
        notes: `Batch Category ${catType} outreach`
      });
      sentCount++;
      delivered = true;
    } catch (err) {
      console.error(`  ⚠️ First attempt failed: ${err.message}`);
      console.log('  Restarting Mail.app before retry...');
      ensureMailAppHealthy();
      await sleep(3000);

      // Attempt 2 (retry once)
      try {
        const res2 = await sendMail({
          to: email,
          subject: draft.subject,
          body: draft.body,
          resumePath: config.candidate.resumePath
        });
        console.log(`  ✔ Retry Status: ${res2.message}`);
        recordOutreach({
          company: cleanCompany,
          recruiterName: item.name,
          email,
          status: 'sent',
          notes: `Batch Category ${catType} outreach (retry)`
        });
        sentCount++;
        delivered = true;
      } catch (err2) {
        console.error(`  ✖ Retry failed for ${email}: ${err2.message}`);
        failedCount++;
      }
    }

    // Pacing logic
    if (i + 1 < pendingTargets.length) {
      if ((i + 1) % BATCH_SIZE === 0) {
        console.log(`\n☕ Batch ${batchNum} complete! Pausing ${BATCH_PAUSE_MS / 1000}s for SMTP queue to clear...`);
        await sleep(BATCH_PAUSE_MS);
      } else {
        console.log(`  ⏳ Pausing ${EMAIL_PAUSE_MS / 1000}s...`);
        await sleep(EMAIL_PAUSE_MS);
      }
    }
  }

  console.log(`\n======================================================`);
  console.log(`🎉 ALL BATCHES FINISHED`);
  console.log(`Total Pending: ${pendingTargets.length}`);
  console.log(`Successfully Sent: ${sentCount}`);
  console.log(`Failed / Skipped: ${failedCount}`);
  console.log(`Log File: job-emailer/data/sent-history.tsv`);
  console.log(`======================================================\n`);
}

main().catch(err => {
  console.error('Fatal batch error:', err);
  process.exit(1);
});
