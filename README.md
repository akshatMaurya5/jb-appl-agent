# Autonomous AI Job Application & Career Operations Agent

An autonomous, end-to-end software engineering job search, evaluation, application submission, and recruiter outreach engine. Built to eliminate manual job hunting by discovering vetted engineering opportunities, verifying strict eligibility and visa requirements, generating grounded answers to technical questionnaires, auto-filling complex ATS portals via Playwright, solving 2FA email verification codes in real-time, and conducting personalized recruiter cold email outreach completely on your local machine.

---

## Architecture Overview

```mermaid
flowchart TD
    A["Public ATS Endpoints & RSS Feeds<br/>(Greenhouse, Ashby, Lever, Workday, iCIMS)"] --> B["Discovery Engine (find-jobs.mjs)<br/>Zero-Token ATS Scanner"]
    B --> C{"Eligibility & Fit Gate<br/>1-5 YOE Policy & Visa Sponsorship"}
    C -- "Rejected" --> D["Logged to data/scan-history.tsv"]
    C -- "Approved (Score >= 4.0/5)" --> E["Staged in data/last-found-jobs.json"]
    
    E --> F["4-Tier Answer Engine (form-answer-engine.mjs)"]
    F --> G["Tier 1: Explicit Company Overrides"]
    F --> H["Tier 2: Profile & Category Mappings"]
    F --> I["Tier 3: FAQ Exact & Similarity Match"]
    F --> J["Tier 4: Multi-Agent Form Planner<br/>(Antigravity / Codex / OpenCode / Claude)"]
    
    G & H & I & J --> K["Browser Automation Engine (autofill.mjs)<br/>Visible Playwright Chromium"]
    K --> L["Candidate Personal Details & Resume Upload"]
    K --> M["Technical Essay Answers & Dropdown Selection"]
    K --> N{"2FA Email Verification Required?"}
    N -- "Yes" --> O["Mail.app / IMAP OTP Reader<br/>(fetch-verification-code-mail.py)"]
    O --> K
    N -- "No" --> P["Submission & Verification Loop"]
    
    P --> Q["Application Tracker (data/applications.md)"]
    Q --> R["Interactive Dashboard (tracker-dashboard.html)"]
    
    E --> S["Recruiter Cold Outreach Suite (job-emailer/)"]
    S --> T["Recruiter Finding & Pattern Resolution"]
    S --> U["Personalized Email Generation & SMTP/Mail Delivery"]
    U --> V["Local Sent History & Bounce Tracking"]
```

---

## Core Subsystems

### 1. ATS Discovery and Eligibility Engine
- **Zero-Token Direct ATS Queries**: Fetches live postings directly from 93+ employer ATS endpoints across Greenhouse, Ashby, Lever, Workday, SmartRecruiters, and iCIMS without burning LLM tokens.
- **Strict 1-5 Years of Experience (YOE) Gate**: Analyzes job titles and retrieves raw job description text via ATS APIs (`fetch-jd.mjs`) to disqualify senior roles requiring >5 YOE or junior roles requiring 0 YOE.
- **International Visa Sponsorship and Remote Verification**: Strictly verifies that international opportunities outside the candidate's resident country explicitly provide visa sponsorship or are truly open to worldwide remote candidates. Country-restricted remote roles (such as US-only or UK-only) without sponsorship are automatically disqualified.
- **Scoring Algorithm**: Rates each role from `0.0` to `5.0` based on tech stack alignment (Go, Java, Python, Node.js, TypeScript, Kafka, Distributed Systems), experience suitability, and interview probability.

### 2. The 4-Tier Form Answer Engine
Application forms present diverse and unpredictable questions. The answer resolution engine processes every field through four cascading tiers:
- **Tier 1 (Company Overrides)**: Direct per-company answers specified in `config/profile.yml`.
- **Tier 2 (Category Deterministic Engine)**: Maps standardized fields using `templates/form-categories.yml` to profile facts: contact details, notice periods (e.g. 30 days), salary expectations, current location, legal attestations, and demographic declarations.
- **Tier 3 (FAQ Exact & Semantic Matching)**: Reuses validated answers from `FAQS.md` for historical questions with sensitive gating.
- **Tier 4 (Multi-Agent Form Planner)**: Dispatches complex, open-ended technical essays to the active CLI agent (Antigravity, Codex, OpenCode, or Claude Code). Answers are strictly grounded in candidate facts from `cv.md` and `config/profile.yml` to prevent hallucination.

### 3. Autonomous Playwright Browser Engine
- **Intelligent DOM Navigation**: Handles single-page forms, multi-step job wizards, custom React-Select comboboxes, custom file-upload buttons, and radio groups.
- **Resume Attachment**: Attaches the master CV PDF from your configured local path directly into file inputs or dropzones.
- **Safety Modes**:
  - `--prepare-only`: Opens the visible browser window, attaches the resume, fills all textareas and dropdowns, and halts before submission, allowing candidate visual review.
  - End-to-End Submission: Submits the form, monitors the DOM for confirmation messages or redirect URLs, and logs submission proof.
- **Failure Artifact Capture**: If an application encounters an unexpected layout or anti-bot checkpoint, it captures diagnostic screenshots, HTML snapshots, and field inventories in `data/apply-runs/`.

### 4. Real-Time 2FA and Email OTP Resolution
- Portals such as Workday and Ashby frequently require a 6-digit or 8-digit verification code sent to the candidate's email before accepting an application.
- `tools/fetch-verification-code-mail.py` communicates with the local macOS Mail.app via AppleScript (or IMAP over TLS) to detect the latest verification email, parse the authentication code via regex, and return it to Playwright to proceed without manual user intervention.

### 5. Recruiter Cold Email Outreach Suite (`job-emailer/`)
- **Pattern-Based Email Resolution**: Resolves recruiter email formats (e.g. `first.last@company.com`, `first@company.com`) using company domains.
- **Enrichment Integration**: Optional integration with Apollo and Prospeo APIs to source verified engineering recruiters and talent acquisition leads.
- **Tailored Outreach Drafting**: Generates concise, professional cold outreach emails referencing the candidate's backend experience, distributed systems scale, and portfolio links.
- **Delivery and Tracking**: Dispatches emails via local macOS Mail.app or SMTP with human-like randomized delays to protect domain reputation. Records sent messages and bounces locally.

### 6. Pipeline Tracking and Interactive Dashboard
- **Application Ledger**: Tracks every application row in `data/applications.md` with timestamps, job title, company name, match score, report links, and application status.
- **Interactive UI Dashboard**: Launch `./tracker-dashboard.sh` or open `tracker-dashboard.html` to visualize application velocity, conversion funnel stages (Applied, Screen, Interview, Offer, Rejected), and company breakdowns.
- **Status Updates**: Update application states canonically using `node set-status.mjs <Company> <State>`.

---

## Privacy and Data Security Guarantee

Your personal data, job search activity, and recruiter outreach databases remain 100% private to your machine and are **never** committed or pushed to remote repositories:

| Category | Local File / Directory | Git Status |
| :--- | :--- | :--- |
| **Candidate Profile** | `config/profile.yml` | Gitignored |
| **Master Resume** | `cv.md`, PDF CV files | Gitignored |
| **Application Tracker** | `data/applications.md` | Gitignored |
| **Pending Jobs Queue** | `data/pipeline.md`, `data/last-found-jobs.json` | Gitignored |
| **Scan History** | `data/scan-history.tsv` | Gitignored |
| **Application Failure Artifacts** | `data/apply-runs/*` | Gitignored |
| **Recruiter Contact Database** | `job-emailer/data/inventory.json`, `inventory.tsv` | Gitignored |
| **Sent Outreach History** | `job-emailer/data/sent-history.tsv` | Gitignored |
| **Bounced Contacts & OOO Logs** | `job-emailer/data/bounced-contacts.tsv`, `ooo-tracker.tsv` | Gitignored |
| **API Keys & Secrets** | `.env`, `job-emailer/.env` | Gitignored |

Only engine source code, CLI utilities, test suites, and sample templates are tracked in Git.

---

## System Requirements

- **Operating System**: macOS, Linux, or Windows (WSL2 recommended)
- **Node.js**: v20.0.0 or higher
- **Python**: v3.10 or higher (for email OTP resolver)
- **Browser**: Playwright Chromium
- **Coding CLI (Optional for Agent Planning)**: Antigravity CLI, Codex, OpenCode, or Claude Code

---

## Step-by-Step Setup Guide

### Step 1: Clone Repository and Install Dependencies

```bash
# Clone the repository
git clone https://github.com/akshatMaurya5/jb-appl-agent.git
cd jb-appl-agent

# Install Node.js dependencies
npm install

# Install Playwright browser binaries
npx playwright install chromium
```

---

### Step 2: Configure Candidate Profile & Resume Markdown

You can bootstrap your setup directly from your existing resume PDF in two ways:

#### Option A: AI-Assisted Setup From Your Resume (Fastest)

Place your master resume PDF somewhere convenient (for example, `~/Desktop/Resume.pdf` or inside `documents/`), then start your coding agent in the repo root and ask it to populate your profile from your resume:

```text
Read my resume at /absolute/path/to/Resume.pdf and config/profile.template.yml.
From my resume, generate:
1. cv.md in the repo root (canonical Markdown version of my resume)
2. config/profile.yml with all contact, education, location/visa, target_roles, compensation, and form_answers populated
3. Update portals.yml title_filter and location_filter if my target roles or regions differ
Ask me for any required field missing from the resume (email, phone, work authorization, visa sponsorship needs, compensation expectations, or demographic preferences).
```

> You can also run `intake` mode (`Run career-ops intake mode`) after dropping documents into `documents/` to extract verified facts into `cv.md`, `config/profile.yml`, and `modes/_profile.md`.

#### Option B: Manual Template or Interactive Wizard

Copy the template and fill it out, or run the interactive terminal wizard:

```bash
cp config/profile.template.yml config/profile.yml
# or run the interactive questionnaire:
node setup-profile.mjs
```

Configure `config/profile.yml` using the schema below (matching `lib/candidate-profile.mjs`, `find-jobs.mjs`, and `lib/form-answer-engine.mjs`):

```yaml
candidate:
  full_name: "Jane Doe"
  title: "Backend / Software Engineer"
  email: "jane.doe@example.com"
  phone: "+1-555-0199"
  location: "San Francisco, CA, USA"
  city: "San Francisco"
  state: "California"
  country: "United States"
  address: "San Francisco, CA, United States"
  postal_code: "94105"
  current_company: "Acme Corp"
  languages:
    - "English"
  resume_path: "/Users/janedoe/Desktop/Jane_Doe_CV.pdf"  # Absolute path to your master resume PDF
  linkedin: "https://linkedin.com/in/janedoe"
  github: "https://github.com/janedoe"
  portfolio_url: "https://janedoe.dev"

  demographics:
    gender: "Woman"
    gender_identity: "Woman"
    transgender: "No"
    disability: "No"
    neurodivergent: "No"
    ethnicity: "White"
    race: "White"
    sexual_orientation: "Heterosexual"
    veteran_status: "No"
    pronouns: "she/her/hers"
    years_of_experience: 3.5
    notice_period: "30 days"
    earliest_start_date: "30 days notice period"
    previously_employed: "No"
    non_compete: "No"
    referral_source: "Company Career Page"
    manager_notified: "Yes"

  education:
    university: "University of California, Berkeley"
    degree: "Bachelor of Science"
    major: "Computer Science"
    city: "Berkeley"
    country: "United States"
    start_year: 2017
    end_year: 2021

target_roles:
  experience_range:
    min_years: 1
    max_years: 5
    strict_policy: "Only find and apply to roles requiring 1 to 5 years of experience. Any role requiring > 5 years is strictly excluded."
  primary:
    - "Backend Engineer"
    - "Software Engineer"
    - "Distributed Systems Engineer"
    - "Go Engineer / Golang Developer"
    - "Java Backend Engineer"
    - "Platform / Infrastructure Engineer"
    - "Site Reliability Engineer (SRE)"
    - "Member of Technical Staff (MTS)"

location:
  country: "United States"
  city: "San Francisco"
  timezone: "America/Los_Angeles (PST/PDT)"
  authorized_in:
    - "United States"
  needs_sponsorship: false
  onsite_availability: true
  relocation_willingness: "Open to relocation"
  preferred_locations:
    - "San Francisco"
    - "Remote - US"

compensation:
  salary_form_policy:
    international_default_numeric: "140000"
    india_default_numeric: "3000000"
    text_default: "$140,000 - $160,000 USD depending on total compensation and location"

# Optional defaults used by the form autofiller for recurring open-ended / policy fields
form_answers:
  work_authorization: "Authorized to work in the United States without sponsorship."
  relatives: "No"
  why_us: "Excited to build reliable backend infrastructure and developer tooling at scale."
  proudest_project: "Designed and scaled a distributed service handling high-throughput production traffic."

application_authorizations:
  legal_acknowledgements_all_companies: true
```

---

### Mandatory vs Optional Fields Reference

If another person wants to run **job search (`find-jobs`) and autonomous form autofill (`apply-job`)** cleanly, here is what is strictly required vs optional:

#### 1. Mandatory Files

| File | Purpose | Notes |
|---|---|---|
| `config/profile.yml` | Candidate identity, visa policy, YOE limits, and form answers | Copied from `config/profile.template.yml` |
| `candidate.resume_path` (PDF) | Master resume uploaded into ATS file inputs | Must exist on disk at the exact absolute path |
| `cv.md` | Plain-Markdown copy of your resume | Required by evaluation, CV tailoring, and form-answer planning so LLM tiers only state verified facts |
| `portals.yml` | ATS board list + `title_filter` / `location_filter` | Shipped with defaults; edit `title_filter` / `location_filter` if your target roles or target regions change |

#### 2. Mandatory vs Recommended Fields in `config/profile.yml`

| Level | Fields | Why It Matters |
|---|---|---|
| **Mandatory (Job Search & Scoring)** | `candidate.full_name`, `candidate.title`, `candidate.demographics.years_of_experience`, `target_roles.primary`, `target_roles.experience_range.min_years` / `max_years`, `location.country`, `location.authorized_in`, `location.needs_sponsorship` | Controls `/find-jobs` YOE caps, sponsorship eligibility checks, and role fit scoring |
| **Mandatory (Form Autofill)** | `candidate.email`, `candidate.phone`, `candidate.city`, `candidate.state`, `candidate.country`, `candidate.address`, `candidate.postal_code`, `candidate.resume_path`, `candidate.linkedin`, `candidate.demographics.notice_period`, `candidate.education` (`university`, `degree`, `major`, `start_year`, `end_year`), `application_authorizations.legal_acknowledgements_all_companies` | Required by nearly every Greenhouse, Ashby, Lever, Workday, and SmartRecruiters form; missing fields pause autofill and leave controls empty |
| **Recommended (High Hit Rate)** | `candidate.github`, `candidate.portfolio_url`, `candidate.current_company`, `candidate.languages`, `location.city`, `location.timezone`, `location.onsite_availability`, `location.relocation_willingness`, `location.preferred_locations`, `compensation.salary_form_policy` (`international_default_numeric`, `india_default_numeric`, `text_default`), `candidate.demographics.previously_employed`, `non_compete`, `referral_source` | Prevents repeated prompts on salary inputs, location/relocation dropdowns, and conflict-of-interest questions |
| **Optional (EEO & Custom Answers)** | `candidate.demographics` EEO fields (`gender`, `race`, `ethnicity`, `veteran_status`, `disability`, `pronouns`), `form_answers` (`why_us`, `proudest_project`, `background`, `work_authorization`, `relatives`), `modes/_profile.md` | Defaults gracefully or can be drafted per application from `cv.md` |

Quick sanity check after editing `config/profile.yml`:

```bash
node find-jobs.mjs 5 --no-scan --dry-run
```

---

### Step 3: Verify Master Resume PDF

Ensure your master resume exists at the exact path configured under `candidate.resume_path` in `config/profile.yml`:

```bash
ls -la "/Users/janedoe/Desktop/Jane_Doe_CV.pdf"
```

The Playwright browser engine attaches this file automatically to the resume field in every application form.

---

### Step 4: Configure Email OTP Helper (Optional, for 2FA Sites)

When applying to Workday or Ashby portals requiring verification codes:
- **macOS Users**: Ensure macOS Mail.app is logged into the email account specified in `candidate.email`. The script will query Mail.app via AppleScript automatically.
- **Non-macOS / IMAP Users**: Set IMAP credentials in `.env` if using a direct IMAP server connection:
  ```env
  EMAIL_IMAP_SERVER="imap.gmail.com"
  EMAIL_IMAP_USER="your.email@example.com"
  EMAIL_IMAP_PASSWORD="your-app-password"
  ```

---

### Step 5: Configure Recruiter Outreach Suite (Optional)

If using the cold outreach suite in `job-emailer/`:

```bash
cp job-emailer/.env.template job-emailer/.env
```

Configure your scraping and pattern API keys in `job-emailer/.env`:
```env
APOLLO_API_KEY="your-apollo-key"
PROSPEO_API_KEY="your-prospeo-key"
HUNTER_API_KEY=""
```

---

## Operating Guide & CLI Commands

### 1. Job Discovery

Search for fresh engineering opportunities matching your profile:

```bash
# Scan and rank the top 10 matching jobs
node find-jobs.mjs 10

# Scan jobs posted in the last 2 days matching specific technologies
node find-jobs.mjs 15 --keywords "Go, Distributed Systems, Kafka" --since 2

# Search without re-running network ATS scans (uses existing staged data)
node find-jobs.mjs 10 --no-scan
```

Jobs passing the 1-5 YOE and visa checks are saved to `data/last-found-jobs.json`.

In the AI chat, simply run:
```bash
/find-jobs
```

---

### 2. Autonomous Form Filling & Submission

Launch the Playwright browser engine:

```bash
# Apply to a single specific job URL end-to-end
node autofill.mjs "https://job-boards.greenhouse.io/canonical/jobs/1747487"

# Apply to all newly discovered jobs sequentially
node autofill.mjs all

# Visual review mode: prefill forms on screen and keep the browser open without submitting
node autofill.mjs all --prepare-only
```

In the AI chat:
```bash
/apply-job 1       # Applies to job #1 from the last find-jobs list
/apply-job all     # Applies to all jobs from the last find-jobs list
```

---

### 3. Background Autonomous Apply Loop

Run an autonomous daemon that continuously processes the application queue, respects cooldown windows, and records failures:

```bash
node apply-runner.mjs
```

---

### 4. Recruiter Cold Email Outreach

Run cold email workflows to reach hiring managers directly:

```bash
# Launch the interactive recruiter outreach CLI
node job-emailer/cli.mjs

# Generate visual HTML contact inventory
node job-emailer/generate-html-inventory.mjs

# Run robust batch sender with randomized delays
node job-emailer/batch-send-robust.mjs
```

---

### 5. Application Tracking & Analytics

View and manage your pipeline:

```bash
# Launch the local visual dashboard in your browser
./tracker-dashboard.sh

# Transition the state of an application canonically
node set-status.mjs "Databricks" "Screen"
node set-status.mjs "Wayfair" "Interview" --note "Technical round scheduled"

# View pipeline lifetime stats and funnel conversion velocity
node stats.mjs --summary
node funnel-velocity.mjs --summary
```

---

## Verification & Testing

Verify that all subsystems, category planners, and eligibility filters are healthy:

```bash
node --test tests/apply-runner.test.mjs tests/form-answer-engine.test.mjs tests/find-jobs-visa-policy.test.mjs
```

All 20 core test suites should pass cleanly.

---

## Repository Structure

```text
├── .agents/
│   ├── agents/                     # Project agents (form-answer-planner, orchestrator)
│   └── skills/                     # Agent skills (/apply-job, /find-jobs, /career-ops)
├── config/
│   ├── profile.template.yml        # Public profile template
│   └── profile.yml                 # Private candidate profile (gitignored)
├── data/                           # Private tracker, pipeline, scan history (gitignored)
├── job-emailer/                    # Recruiter cold email outreach suite
│   ├── lib/                        # Email generators, pattern resolvers, mailers
│   ├── data/                       # Outreach databases and sent history (gitignored)
│   ├── .env.template               # Template for API keys
│   └── cli.mjs                     # Interactive outreach CLI
├── lib/
│   ├── candidate-profile.mjs       # Centralized profile builder
│   ├── form-answer-engine.mjs      # 4-tier answer resolution engine
│   ├── option-matching.mjs         # Combobox and select option matcher
│   ├── question-context.mjs        # Question label parser and sanitizer
│   └── watchdog.mjs                # Deadlock watchdog and failure recorder
├── templates/
│   ├── form-categories.yml         # Deterministic category mappings
│   └── cv-template.html            # CV HTML template
├── tests/
│   ├── apply-runner.test.mjs       # Apply runner unit tests
│   ├── find-jobs-visa-policy.test.mjs # Sponsorship and remote filter tests
│   └── form-answer-engine.test.mjs # Answer engine unit tests
├── tools/
│   ├── fetch-verification-code-mail.py # Real-time email OTP reader
│   └── fill-canonical.mjs          # Standalone helper for complex forms
├── autofill.mjs                    # Playwright browser application engine
├── find-jobs.mjs                   # Zero-token ATS job searcher
├── apply-runner.mjs                # Background autonomous apply daemon
├── tracker-dashboard.html          # Interactive visual dashboard
└── README.md                       # Complete documentation
```

---

## License

This project is licensed under the MIT License.
