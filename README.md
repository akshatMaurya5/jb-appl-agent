# Autonomous AI Job Application Agent

An end-to-end autonomous job search, matching, application, and recruiter outreach agent. Built for software engineers to discover vetted opportunities, bypass tedious ATS forms, solve email OTP codes, track pipeline velocity, and conduct recruiter outreach completely on your local machine.

---

## Key Capabilities

- **Zero-Token ATS Scanner**: Discovers fresh postings across Greenhouse, Ashby, Lever, Workday, SmartRecruiters, and iCIMS directly from public ATS datasets and RSS feeds.
- **Strict Matching & Eligibility**: Enforces a strict 1-5 Years of Experience (YOE) policy, verifies worldwide remote status or explicit international visa sponsorship, and scores roles by interview probability.
- **Multi-Agent Form Planning**: Grounded answer generation for essay questions, coding experience, system design, and quantitative high school/degree metrics across Antigravity CLI, Codex, OpenCode, and Claude Code.
- **Autonomous Browser Submission**: Playwright Chromium automation attaches your master CV, populates every single-line, textarea, and React-Select dropdown, handles multi-page application flows, and resolves 2FA verification codes automatically.
- **Recruiter Outreach Tooling**: Cold email generator and batch sender with automated Mail.app / SMTP delivery, tracking sent outreach and bounced contacts locally.
- **Interactive Visual Dashboard**: Real-time pipeline visualizer (`tracker-dashboard.html`) to monitor status transitions, score distributions, and application progress.

---

## Privacy and Data Security

Your personal data, job search records, and recruiter databases stay strictly local and are **never** committed to GitHub:

- **Candidate Facts**: `config/profile.yml`, `cv.md`, `article-digest.md`, `portals.yml` (Gitignored)
- **Application Database**: `data/*` including `data/applications.md`, `data/pipeline.md`, `data/scan-history.tsv`, `data/apply-runs/` (Gitignored)
- **Recruiter Outreach Database**: `job-emailer/data/*` including `inventory.json`, `sent-history.tsv`, `bounced-contacts.tsv` (Gitignored)
- **Environment Secrets**: `.env`, `job-emailer/.env` (Gitignored)

Only generic code, CLI tools, tests, and configuration templates exist in the repository.

---

## Prerequisites

- **Node.js**: v20.0.0 or higher
- **Playwright Chromium**: For browser autofill
- **Python 3.10+**: For automated email OTP extraction (macOS Mail.app / IMAP)
- **AI Coding CLI**: Antigravity CLI, Codex, OpenCode, or Claude Code

---

## Quickstart Setup

### 1. Install Dependencies

Clone this repository and install the project dependencies:

```bash
git clone https://github.com/akshatMaurya5/jb-appl-agent.git
cd jb-appl-agent
npm install
npx playwright install chromium
```

### 2. Configure Candidate Profile

Create your profile configuration from the provided template:

```bash
cp config/profile.template.yml config/profile.yml
```

Edit `config/profile.yml` with your personal and professional details:

```yaml
candidate:
  full_name: "Your Full Name"
  title: "Backend / Software Engineer"
  email: "your.email@example.com"
  phone: "+1-555-0199"
  location: "Bengaluru, India"
  city: "Bengaluru"
  state: "Karnataka"
  country: "India"
  current_company: "Your Company"
  resume_path: "/path/to/your/resume.pdf"  # Absolute path to your master resume PDF
  linkedin: "https://linkedin.com/in/yourprofile"
  github: "https://github.com/yourusername"
  demographics:
    gender: "Man"
    gender_identity: "Male"
    transgender: "No"
    disability: "No"
    ethnicity: "Asian"
    race: "Asian"
    veteran_status: "No"
    notice_period: "30 days"
    years_of_experience: 2.5

target_roles:
  experience_range:
    min_years: 1
    max_years: 5
    strict_policy: "Only find and apply to roles requiring 1 to 5 years of experience. Any role requiring > 5 years is strictly excluded."
  primary:
    - "Backend Engineer"
    - "Software Engineer"
    - "Distributed Systems Engineer"
    - "Site Reliability Engineer (SRE)"
    - "Platform / Infrastructure Engineer"

location:
  base_country: "India"
  needs_sponsorship: true
  work_authorization:
    authorized_countries:
      - "India"
```

> **Note**: You can also run the interactive profile onboarding wizard:
> ```bash
> node setup-profile.mjs
> ```

### 3. Attach Master Resume PDF

Ensure your master resume exists at the exact path configured under `candidate.resume_path` in `config/profile.yml` (e.g. `/Users/yourname/Desktop/Your_CV.pdf`). The browser automation attaches this file directly to every application.

---

## Operational Workflows

### 1. Discover Relevant Jobs

Search for live engineering roles matching your profile, experience bounds, and visa/remote eligibility:

```bash
# Discover top jobs matching your profile
node find-jobs.mjs 10

# Filter by custom keywords or search within the last N days
node find-jobs.mjs 15 --keywords "Go, Kafka, Distributed Systems" --since 2
```

Results are scored out of 5 based on match probability and staged in `data/last-found-jobs.json`.

In the agent chat, you can also run:
```bash
/find-jobs
```

---

### 2. Autonomous Job Application (Autofill)

Launch the Playwright automation engine to prefill or submit applications:

```bash
# Apply to a single job URL
node autofill.mjs "https://job-boards.greenhouse.io/company/jobs/123456"

# Apply to all newly discovered jobs from find-jobs
node autofill.mjs all

# Open and prefill applications on screen without submitting (for visual review)
node autofill.mjs all --prepare-only
```

In the agent chat, you can run:
```bash
/apply-job <number>
/apply-job all
```

#### What Autofill Does:
1. Opens visible Chromium browser.
2. Fills candidate personal details, addresses, URLs, and demographics.
3. Attaches your master resume PDF.
4. Generates and injects grounded responses to technical essay questions.
5. Selects accurate combobox and dropdown options (React-Select, standard selects, radios).
6. Automatically monitors incoming emails via `tools/fetch-verification-code-mail.py` to extract and inject 2FA OTP codes (for Workday and Ashby).
7. Leaves the window open for manual review when running in prepare-only mode.

---

### 3. Background Autonomous Apply Loop

To run an autonomous apply worker in the background that continuously consumes targets, handles cooldown periods, and captures diagnostic screenshots on failures:

```bash
node apply-runner.mjs
```

---

### 4. Recruiter Cold Email Outreach

The `job-emailer/` suite allows sending personalized outreach emails directly to hiring managers and recruiters:

1. Copy the environment configuration template:
   ```bash
   cp job-emailer/.env.template job-emailer/.env
   ```
2. Configure your API keys for Apollo or Prospeo (if using automated scraping).
3. Generate or view the contact inventory:
   ```bash
   node job-emailer/generate-html-inventory.mjs
   ```
4. Run the interactive CLI or batch sending scripts:
   ```bash
   node job-emailer/cli.mjs
   node job-emailer/batch-send-robust.mjs
   ```

All sent records and bounced emails are recorded in `job-emailer/data/` locally and are never pushed to GitHub.

---

### 5. Tracker Dashboard

View your application pipeline, submission velocity, and interview conversion stats:

```bash
./tracker-dashboard.sh
```

Or open `tracker-dashboard.html` in your browser.

To manually transition the state of a role in your tracker:
```bash
node set-status.mjs "Company Name" "Interview"
```

---

## Running Verification Tests

Run the unit test suite across apply-runner, form engine, and visa policy filters:

```bash
node --test tests/apply-runner.test.mjs tests/form-answer-engine.test.mjs tests/find-jobs-visa-policy.test.mjs
```

---

## Directory Structure

```text
├── .agents/skills/            # Agent skills (/apply-job, /find-jobs, /career-ops)
├── config/
│   ├── profile.template.yml   # Template for personal profile configuration
│   └── profile.yml            # Local candidate profile (gitignored)
├── data/                      # Local tracker, pipeline, and scan history (gitignored)
├── job-emailer/               # Cold outreach CLI and mailers (data gitignored)
├── lib/
│   ├── candidate-profile.mjs  # Flat profile resolver
│   ├── form-answer-engine.mjs # 4-tier answer resolution engine
│   ├── option-matching.mjs    # Fuzzy and exact option selection
│   └── question-context.mjs   # Clean question parsing
├── templates/
│   └── form-categories.yml    # Deterministic category mappings
├── tools/
│   ├── fetch-verification-code-mail.py # Automated email OTP reader
│   └── fill-canonical.mjs     # Standalone helper for complex questionnaires
├── autofill.mjs               # Core Playwright browser application engine
├── find-jobs.mjs              # Zero-token ATS job searcher
├── apply-runner.mjs           # Autonomous background apply daemon
├── tracker-dashboard.html     # Interactive visual dashboard
└── README.md                  # System setup documentation
```
