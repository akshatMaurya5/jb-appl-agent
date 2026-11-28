#!/usr/bin/env node
// @ts-check
import { config } from './config.mjs';
import { discoverRecruiters } from './lib/recruiter-finder.mjs';
import { generateOutreachDraft } from './lib/draft-generator.mjs';
import { sendMail } from './lib/mail-sender.mjs';
import { recordOutreach, isAlreadyContacted, getOutreachHistory } from './lib/outreach-tracker.mjs';
import { syncInventory, loadLocalInventory } from './lib/inventory-sync.mjs';

const args = process.argv.slice(2);
const command = args[0] || 'help';

function printHelp() {
  console.log(`
╔══════════════════════════════════════════════════════════════════════════════╗
║                       job-emailer — Recruiter Outreach                       ║
╚══════════════════════════════════════════════════════════════════════════════╝

USAGE:
  node job-emailer/cli.mjs <command> [options]

COMMANDS:
  sync                                  Sync all Apollo contacts to local inventory (tsv & json)
  html                                  Open visual HTML recruiter dashboard in browser
  enrich <name> <domain>                Enrich a single person email via Prospeo API
  inventory [filter]                    View local inventory (optionally filter by company or category)
  find <company>                        Search tech recruiters & emails for a company
  draft <company> [name]                Preview a personalized outreach email draft
  send <company> <email> [name]         Send an individual email with CV via macOS Mail
  history                               Show past outreach logs from sent-history.tsv
  help                                  Show this help message

OPTIONS:
  --dry-run                             Simulate sending without touching Mail.app
  --draft-only                          Create open draft windows in Mail.app (don't send)
  --domain <domain>                     Manually specify company domain (e.g. stripe.com)
  --name <recruiterName>                Target a specific recruiter name

EXAMPLES:
  node job-emailer/cli.mjs sync
  node job-emailer/cli.mjs inventory "Meta"
  node job-emailer/cli.mjs find "Airtable"
  node job-emailer/cli.mjs draft "Stripe" "Patrick"
  node job-emailer/cli.mjs send "Airtable" "joti.multani@airtable.com" "Joti"
  node job-emailer/cli.mjs history
`);
}

async function main() {
  const flags = {
    dryRun: args.includes('--dry-run'),
    draftOnly: args.includes('--draft-only'),
    domain: args.find((_, i) => args[i - 1] === '--domain') || '',
    name: args.find((_, i) => args[i - 1] === '--name') || ''
  };

  const positional = args.filter(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--domain' && args[args.indexOf(a) - 1] !== '--name').slice(1);

  switch (command.toLowerCase()) {
    case 'sync': {
      console.log('\n🔄 Syncing all contacts from Apollo API into local inventory...');
      const items = await syncInventory();
      console.log(`✔ Successfully synced ${items.length} contacts!`);
      const withEmail = items.filter(i => i.hasEmail).length;
      console.log(`  - With verified email: ${withEmail}`);
      console.log(`  - Without email: ${items.length - withEmail}`);
      console.log(`  - Saved to: job-emailer/data/inventory.json & job-emailer/data/inventory.tsv\n`);
      break;
    }

    case 'html': {
      const { execSync } = await import('child_process');
      const genScript = new URL('./generate-html-inventory.mjs', import.meta.url).pathname;
      execSync(`node "${genScript}"`, { stdio: 'inherit' });
      break;
    }

    case 'enrich': {
      const { enrichViaProspeo } = await import('./lib/recruiter-finder.mjs');
      const name = positional[0];
      const domain = flags.domain || positional[1];
      const linkedin = args.find((_, i) => args[i - 1] === '--linkedin') || '';

      if (!name && !linkedin) {
        console.error('Error: Please provide a name and domain, or a --linkedin URL.');
        console.error('Usage: node job-emailer/cli.mjs enrich "First Last" "company.com"');
        console.error('   or: node job-emailer/cli.mjs enrich --linkedin "https://linkedin.com/in/username"');
        process.exit(1);
      }

      console.log(`\n🔍 Enriching via Prospeo API...`);
      const res = await enrichViaProspeo({
        fullName: name,
        companyWebsite: domain,
        linkedinUrl: linkedin
      });

      if (!res) {
        console.log(`  ✖ No verified email found or rate limited.`);
      } else {
        console.log(`  ✔ Verified Email Found: ${res.email} (${res.status})`);
        if (res.title) console.log(`     Title: ${res.title}`);
        if (res.linkedin) console.log(`     LinkedIn: ${res.linkedin}`);
      }
      break;
    }

    case 'inventory': {
      let items = loadLocalInventory();
      if (!items.length) {
        console.log('\nInventory is empty. Running sync first...');
        items = await syncInventory();
      }

      const query = positional[0]?.toLowerCase();
      if (query) {
        items = items.filter(i => 
          i.company.toLowerCase().includes(query) ||
          i.category.toLowerCase().includes(query) ||
          i.location.toLowerCase().includes(query)
        );
      }

      console.log(`\n📋 Local Recruiter Inventory (${items.length} contact(s) matched):`);
      items.forEach((item, idx) => {
        const contacted = isAlreadyContacted(item.email) ? ' [ALREADY CONTACTED]' : '';
        const emailStr = item.email ? item.email : 'NO_EMAIL';
        console.log(`  ${idx + 1}. [${item.category}] ${item.name} (${item.title})`);
        console.log(`     Email: ${emailStr}${contacted} | Loc: ${item.location || 'N/A'}`);
      });
      break;
    }

    case 'find': {
      const company = positional[0];
      if (!company) {
        console.error('Error: Please specify a company name. E.g.: node job-emailer/cli.mjs find "Airtable"');
        process.exit(1);
      }
      console.log(`\n🔍 Searching recruiters for ${company}...`);
      const { domain, recruiters, provider } = await discoverRecruiters(company, { domain: flags.domain });
      console.log(`  Domain: ${domain}`);
      console.log(`  Data Provider: ${provider}`);

      if (!recruiters.length) {
        console.log(`\n  ⚠ No recruiters found automatically via API.`);
        if (!config.keys.apollo && !config.keys.hunter) {
          console.log(`  💡 Tip: Add APOLLO_API_KEY or HUNTER_API_KEY in .env for instant automatic scraping.`);
        }
        console.log(`  You can still use manual names: node job-emailer/cli.mjs send "${company}" "email@${domain}" "Recruiter Name"`);
      } else {
        console.log(`\nFound ${recruiters.length} recruiter(s):`);
        recruiters.forEach((r, idx) => {
          const contacted = isAlreadyContacted(r.email) ? ' [ALREADY CONTACTED]' : '';
          console.log(`  ${idx + 1}. ${r.name} — ${r.title}`);
          console.log(`     Email: ${r.email}${contacted}`);
          if (r.linkedin) console.log(`     LinkedIn: ${r.linkedin}`);
        });
      }
      break;
    }

    case 'draft': {
      const company = positional[0] || 'Company';
      const name = flags.name || positional[1] || 'Hiring Manager';
      const draft = generateOutreachDraft({ recipientName: name, company });
      console.log(`\n--- Draft for ${name} at ${company} ---`);
      console.log(`Subject: ${draft.subject}\n`);
      console.log(draft.body);
      console.log(`----------------------------------------`);
      break;
    }

    case 'send': {
      const company = positional[0];
      const email = positional[1];
      const name = flags.name || positional[2] || (email ? email.split('@')[0].split('.')[0] : 'there');

      if (!company || !email) {
        console.error('Error: Company and email are required.');
        console.error('Usage: node job-emailer/cli.mjs send <company> <email> [recruiterName]');
        process.exit(1);
      }

      if (isAlreadyContacted(email) && !flags.dryRun) {
        console.warn(`\n  ⚠ Warning: ${email} has already been contacted according to sent-history.tsv.`);
      }

      const draft = generateOutreachDraft({ recipientName: name, company });
      console.log(`\nPreparing to ${flags.draftOnly ? 'create draft for' : 'send to'}: ${name} (${email})`);
      console.log(`Company: ${company}`);
      console.log(`Resume: ${config.candidate.resumePath}`);

      try {
        const res = await sendMail({
          to: email,
          subject: draft.subject,
          body: draft.body,
          resumePath: config.candidate.resumePath
        }, { dryRun: flags.dryRun, draftOnly: flags.draftOnly });

        console.log(`  ✔ ${res.message}`);
        if (!flags.dryRun && !flags.draftOnly) {
          recordOutreach({
            company,
            recruiterName: name,
            email,
            status: 'sent',
            notes: 'Sent via job-emailer CLI'
          });
        }
      } catch (err) {
        console.error(`  ✖ Failed: ${err.message}`);
        process.exit(1);
      }
      break;
    }

    case 'history': {
      const history = getOutreachHistory();
      console.log(`\n📋 Past Outreach Log (${history.length} record(s)):`);
      if (!history.length) {
        console.log('  No outreach sent yet.');
      } else {
        history.forEach((h, i) => {
          const date = (h.timestamp || '').slice(0, 10);
          console.log(`  ${i + 1}. [${date}] ${h.company} — ${h.recruiterName} <${h.email}> (${h.status})`);
        });
      }
      break;
    }

    case 'help':
    default:
      printHelp();
      break;
  }
}

main().catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});
