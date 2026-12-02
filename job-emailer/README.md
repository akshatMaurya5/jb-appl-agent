# `job-emailer` — Recruiter Discovery & Autonomous Email Outreach

A specialized utility inside `career-ops` for discovering technical recruiters, resolving company email patterns, generating tailored Software Engineer application drafts, and dispatching individual 1-on-1 cold emails via macOS Mail with your master CV attached.

---

## Architecture & Features

```
job-emailer/
├── cli.mjs                  # Unified command-line interface
├── config.mjs               # Environment & candidate profile loader
├── .env.template            # API key templates (Apollo, Hunter, Prospeo)
├── lib/
│   ├── recruiter-finder.mjs # Discovers recruiters via Apollo / Hunter / WebSearch
│   ├── pattern-resolver.mjs # Derives company email patterns ({first}.{last}@)
│   ├── draft-generator.mjs  # Generates grounded, tailored outreach drafts
│   ├── mail-sender.mjs      # Dispatches individual emails via macOS Mail + CV
│   └── outreach-tracker.mjs # Logs sent emails to prevent duplicate outreach
└── data/
    └── sent-history.tsv     # Append-only outreach ledger
```

- **Zero-BCC, 100% 1-on-1 Outreach:** Sends individual emails addressed to each recruiter by first name.
- **Master Resume Attached:** Uses the candidate CV configured in `config/profile.yml` (`candidate.resume_path`).
- **Duplicate Prevention:** Tracks all sent messages in `job-emailer/data/sent-history.tsv`.
- **API Extensible:** Built-in connectors for **Apollo.io** and **Hunter.io**.

---

## Setup & API Keys

Add your keys to `.env` in the repository root (or `job-emailer/.env`):

```bash
# In .env:
APOLLO_API_KEY=your_apollo_api_key_here
HUNTER_API_KEY=your_hunter_api_key_here
```

* **Apollo.io:** Get a free API key at [app.apollo.io/#/settings/integrations/api](https://app.apollo.io/#/settings/integrations/api).
* **Hunter.io:** Get a free API key at [hunter.io/api_keys](https://hunter.io/api_keys).

---

## Usage

### 1. Search Recruiters for a Company
```bash
node job-emailer/cli.mjs find "Airtable"
node job-emailer/cli.mjs find "Stripe" --domain stripe.com
```

### 2. Preview an Outreach Draft
```bash
node job-emailer/cli.mjs draft "Airtable" "Joti"
```

### 3. Send Outreach via macOS Mail
```bash
# Direct send with CV attached
node job-emailer/cli.mjs send "Airtable" "joti.multani@airtable.com" "Joti"

# Open as draft in Mail.app (don't send automatically)
node job-emailer/cli.mjs send "Wheely" "ek@wheely.com" "Elisaveta" --draft-only

# Dry run (simulate without opening Mail.app)
node job-emailer/cli.mjs send "Stripe" "patrick@stripe.com" "Patrick" --dry-run
```

### 4. View Past Outreach History
```bash
node job-emailer/cli.mjs history
```
