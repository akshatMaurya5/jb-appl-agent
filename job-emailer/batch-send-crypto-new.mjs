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

const newCryptoIds = new Set([
  'paradigm-dan-mccarthy', 'paradigm-georgios-konstantopoulos',
  'offchain-jobs', 'offchain-steven-goldfeder', 'offchain-harry-kalodner',
  'matter-labs-alex-gluchowski', 'aptos-mo-shaikh', 'aptos-avery-ching',
  'layerzero-bryan-pellegrino', 'layerzero-ryan-zarick', 'dydx-antonio-juliano',
  'opensea-devin-finzer', 'opensea-alex-atallah', 'starkware-eli-ben-sasson',
  'starkware-uri-kolodny', 'fireblocks-michael-shaulov', 'fireblocks-idan-ofrat',
  'movement-cooper-scanlon', 'movement-rushi-manche', 'succinct-uma-roy',
  'succinct-john-guibas', 'megalabs-yilong-li', 'megalabs-shuyao-kong',
  'fuel-nick-dodson', 'fuel-john-adler', 'avail-anurag-arjun',
  'avail-prabal-banerjee', 'scroll-sandy-peng', 'scroll-ye-zhang',
  'scroll-haichen-shen', 'taiko-daniel-wang', 'taiko-brecht-devos',
  'axiom-yi-sun', 'axiom-jonathan-wang', 'douro-michael-cahill', 'douro-jayant-krishnamurthy'
]);

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

function cleanCompanyName(raw) {
  return raw
    .replace(/\s*\(Arbitrum\)/gi, '')
    .replace(/\s*\(ZKsync\)/gi, '')
    .replace(/\s*\(MegaETH\)/gi, '')
    .replace(/\s*\(Pyth Network\)/gi, '')
    .replace(/\s*\(YC[^)]*\)/gi, '')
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

  const targets = inventory.filter(item => newCryptoIds.has(item.id));

  // Strict duplicate check against sent-history.tsv
  const pendingTargets = targets.filter(item => {
    const email = (item.email || '').trim().toLowerCase();
    return email && !isAlreadyContacted(email);
  });

  console.log(`\n======================================================`);
  console.log(`🚀 NEW CRYPTO BATCH OUTREACH DISPATCHER`);
  console.log(`======================================================`);
  console.log(`Total Targets in Set: ${targets.length}`);
  console.log(`Already Contacted (SKIPPED): ${targets.length - pendingTargets.length}`);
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

    const batchNum = Math.floor(i / BATCH_SIZE) + 1;
    const itemInBatch = (i % BATCH_SIZE) + 1;

    console.log(`\n[Batch ${batchNum} | #${itemInBatch}/${BATCH_SIZE} | Total: ${i + 1}/${pendingTargets.length}]`);
    console.log(`🏢 Company: ${cleanCompany}`);
    console.log(`👤 Recipient: ${item.name} (${greetingName}) <${email}>`);
    console.log(`💼 Role: ${item.title || 'Team'}`);

    if (isAlreadyContacted(email)) {
      console.log(`  ⚠️ Double-check: ${email} already in sent-history.tsv. Skipping!`);
      continue;
    }

    const draft = generateOutreachDraft({
      recipientName: greetingName,
      company: cleanCompany,
      category: 'crypto'
    });

    console.log(`📧 Subject: "${draft.subject}"`);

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
        notes: `New Crypto batch outreach`
      });
      sentCount++;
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
          notes: `New Crypto batch outreach (retry)`
        });
        sentCount++;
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
  console.log(`🎉 ALL NEW CRYPTO BATCHES FINISHED`);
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
