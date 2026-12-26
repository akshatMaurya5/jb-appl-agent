---
name: find-jobs
description: >-
  Find relevant software engineering jobs matching the candidate's profile across Go, Java, Python, Node.js, TypeScript, and JavaScript.
  Fetches latest postings with exact posting dates, filters out duplicates, and rates EVERY job found out of 5 based on
  match to his profile (score = probability of a shortlist / interview call), with a written rationale per job.
  Leverages the full career-ops scan infrastructure (93+ ATS boards across Greenhouse, Ashby, Lever, Workday, SmartRecruiters, etc.).
  Defaults to roles outside India; pass "india" to search India-based roles.
  After surfacing jobs, the user can run /apply-job <number> or /apply-job all for end-to-end autonomous Playwright submission.
arguments: count_or_keywords
user_invocable: true
user-invocable: true
argument-hint: "[number of jobs, e.g. '5' or '10', or custom keywords like 'kafka', 'go', 'singapore']"
license: MIT
---

# /find-jobs — Automated Candidate Job Discovery

This skill finds new, active software engineering opportunities tailored to the candidate's profile. It leverages the **full career-ops scan infrastructure** (`scan.mjs` + `find-jobs.mjs`) covering 93+ ATS boards across **Greenhouse, Ashby, Lever, Workday, SmartRecruiters, Feishu Jobs, BambooHR, Breezy, TeamTailor, Recruitee, Personio**, and aggregator boards (SolidJobs, Feishu, Phenom, etc.). The skill covers every stack in `config/profile.yml`: Go, Java, Python, Node.js, TypeScript, JavaScript.

> **Apply path:** After this skill stages jobs into `data/last-found-jobs.json`, the user triggers `/apply-job <number>` or `/apply-job all` for fully autonomous end-to-end Playwright form submission including resume upload, form fill, OTP verification, and confirmation.

> **Combined prompt:** If the user's same request explicitly says to both find jobs and apply, this skill is the discovery half of a composed workflow. After it stages and reports only eligible jobs, continue directly with `.agents/skills/apply-job/SKILL.md` for those staged jobs; do not stop for a second command. Keep jobs serial and honor any `--prepare-only`/manual-prefill preference. Load `config/profile.yml`, `modes/_profile.md`, `cv.md`, `portals.yml`, tracker/pipeline/history, and `{DATA_ROOT}/FAQS.md` when present before acting; follow `AGENTS.md` for source-of-truth and path resolution.

---

## ATS Coverage & Board Hierarchy

The underlying `scan.mjs` supports the following ATS providers — all zero-token, no browser:

| Priority | Provider | Auto-detected from URL | JD API for YOE check |
|---|---|---|---|
| 1 | **Greenhouse** | `boards.greenhouse.io/*`, `job-boards.greenhouse.io/*` | ✅ `boards-api.greenhouse.io/v1/boards/{slug}/jobs` |
| 2 | **Ashby** | `jobs.ashbyhq.com/*` | ✅ `api.ashbyhq.com/posting-api/job-board/{slug}` |
| 3 | **Lever** | `jobs.lever.co/*`, `jobs.eu.lever.co/*` | ✅ `api.lever.co/v0/postings/{slug}/{id}` |
| 4 | **Workday** | `*.myworkdayjobs.com/*` | ✅ Workday CXS API |
| 5 | **SmartRecruiters** | `careers.smartrecruiters.com/*` | ✅ SmartRecruiters API |
| 6 | **BambooHR** | `*.bamboohr.com/careers` | ✅ BambooHR list + detail API |
| 7 | **Breezy** | `*.breezy.hr` | ✅ Breezy JSON API |
| 8 | **TeamTailor** | `*.teamtailor.com/jobs` | ✅ RSS feed |
| 9 | **Feishu Jobs** | `jobs.feishu.cn/*` | ✅ Feishu Jobs API |
| 10 | **Phenom** | `phenom.people.com/*` | ✅ Phenom API |
| 11 | **Recruitee** | `*.recruitee.com/*` | ✅ Recruitee public API |
| 12 | **Personio** | `*.jobs.personio.de/*` | ✅ Personio API |
| 13 | **SolidJobs** | `solid.jobs/public-api/*` | ✅ SolidJobs REST API |
| 14 | **JustJoin** | `justjoin.it/*` | ✅ JustJoin public API |

> **Lever is fully supported**: `scan.mjs` reads all 17 Lever company boards in `portals.yml` via `api.lever.co/v0/postings/{slug}`, `fetch-jd.mjs` can retrieve full JD text from Lever's API for YOE / sponsorship checks, and `autofill.mjs` has explicit Lever DOM handlers (`.application-question`, `[data-qa="checkboxes"]`, `[data-qa="radios"]`). Lever jobs are **not excluded** from find-jobs output — they go through the same scoring and are staged for `/apply-job`.

---

## Operating Principles

### 1. Target Archetypes & Expanded Title Synonyms

- **Software Engineer / Developer Family:** Software Engineer (I/II/III/1/2/3), Software Developer, SDE (SDE-2, SDE-3, SDE II, SDE III), SWE (SWE II, SWE III), Member of Technical Staff (MTS, SMTS, MTS 2/3), Application Engineer.
- **Backend & Server-Side:** Backend Engineer (I/II/III/1/2/3), Back-End Engineer, Backend Software Engineer, Backend Developer, Server-Side Engineer, Backend Systems/Infrastructure/Platform Engineer, API Engineer, Microservices Engineer.
- **Java / JVM:** Java Engineer, Java Software Engineer, Java Developer, Java Backend/Systems/Platform/Microservices Engineer, JVM Engineer, Spring Boot Engineer, Core Java Developer.
- **Go / Golang:** Go Engineer, Go Software Engineer, Go Developer, Go Backend/Systems/Platform Engineer, Golang Engineer/Developer/Backend.
- **Python:** Python Backend Engineer, Python Software Engineer, Python Developer, Python Systems/Platform Engineer, Software Engineer - Python.
- **Node.js / Node:** Node.js Backend/Software Engineer, Node.js Developer, Node Backend/Developer, NodeJS Engineer.
- **TypeScript & JavaScript:** TypeScript Engineer/Developer, TypeScript Backend/Full Stack Engineer, JavaScript Engineer/Developer, Full Stack Engineer (Backend-leaning).
- **Distributed Systems / Systems Software:** Distributed Systems Engineer, Distributed Software/Backend/Infrastructure/Computing Engineer, Systems Software Engineer, Systems Engineer/Developer/Programmer.
- **Infrastructure / Platform / Cloud / SRE:** Infrastructure Engineer, Platform Engineer, Cloud Engineer, Cloud Infrastructure/Platform Engineer, Site Reliability Engineer (SRE), Production Engineer, DevOps Engineer, Data Platform Engineer.
- **AI Systems / Agentic (secondary archetype):** AI Engineer, ML Engineer, LLM Engineer, Agentic Engineer, GenAI Engineer, AI Platform Engineer. Exclude Forward Deployed Engineer / FDE titles.
- **Crypto / Web3 (secondary industry):** Backend Engineer, Protocol Engineer, Platform/Infrastructure Engineer, SRE, Wallet/Exchange/Custody/Payments Engineer, and distributed-systems roles at crypto-native companies. Prioritize transferable Go/Java/Kafka/cloud/backend work. Do not require Solidity or claim prior crypto experience unless the profile supports it; exclude smart-contract-only roles when they require unlisted skills.
- **Preferred architecture patterns:** high-concurrency, high-throughput, low-latency, event-driven, distributed-systems.
- **Supported tech stack:** Go, Java, Python, Node.js, TypeScript, JavaScript, Spring Boot, Apache Kafka, Microservices, OpenHFT Chronicle Queue, ByteBuddy, low-latency queues, Kubernetes, cloud infrastructure.

### 2. Posting Date Extraction & Freshness Prioritization

- Always extract and display the exact posting date (`postedAt` ISO date, `posted: YYYY-MM-DD` from pipeline, `first_seen` from `data/scan-history.tsv`).
- Prioritize freshest postings first (posted within the last 1–14 days gets the highest freshness bonus).
- Freshness scoring weights: ≤3 days → +35 internal rank / +0.3 shortlist score; ≤7 days → +25/+0.2; ≤14 days → +15/+0.1.

### 3. Shortlist Probability Scoring (0–5 scale) — REQUIRED FOR EVERY JOB

**Every job surfaced must carry a `/5` rating.** The rating answers one question only: *how likely is the candidate to get shortlisted and reach an interview call for this posting?*

| Score | Tier | Criteria |
|---|---|---|
| **4.5–5.0** | Exceptional Fit | Exact core stack (Go or Java + Kafka/distributed/high-concurrency), strictly within 1–4 YOE band, worldwide remote or EU/UK/SG with explicit visa sponsorship & relocation |
| **4.0–4.4** | Strong Fit | Core backend / platform / infra matching Go/Java/Python/Node/TS backend; within 1–5 YOE; worldwide remote or verified sponsorship |
| **3.0–3.9** | Moderate Fit | Adjacent stack (Full Stack, TypeScript/JS product eng, generalist SWE), higher market competition, or soft YOE ceiling (4–5 YOE preferred) |
| **2.0–2.9** | Low Fit / High Risk | Skewed toward heavy frontend/mobile, ambiguous sponsorship, or secondary tech stack |
| **0.0–1.9** | Disqualified | Requires >5 YOE, country-restricted remote without sponsorship, hard-blocked tech/location |

Score components: stack match (core Go/Java/Kafka/distributed > Python/Node/TS > backend-title-only > none) + YOE band fit + location/sponsorship signal + posting freshness.

**Format — never strip the rationale:**
```
[1] Palantir — Backend Software Engineer, Infrastructure
    Location: London, United Kingdom (Visa Sponsorship Provided) | Posted: 2026-10-30 | Match: 4.5/5.0
    Why: core stack (Java/distributed systems/Kafka); YOE 2–5 fits 2.5; sponsorship signal; posted within 7 days
    ATS: Lever | URL: https://jobs.lever.co/palantir/f70cdff7…
```

The same rating drives `/apply-job all` prioritization — a missing or wrong score sends the apply runner to the wrong jobs first.

### 4. Experience Filter (STRICT 1–5 Years)

- **Target band:** 1–5 years required experience (1–3, 2–4, 3–5, mid-level/unspecified roles fitting 1–5 YOE).
- **Hard exclusion:** Roles explicitly requiring >5 YOE (6+, 7+, 8+, 10+), or titles implying >5 YOE (Staff Engineer, Principal, Director, VP, Chief, Head of) where JD confirms it → **immediately disqualified**.
- **Also exclude:** Intern, entry-level (<1 year), student, graduate programs explicitly restricted to new grads.

### 5. Location Policy

- **Default (outside India):** Worldwide / Global remote, India-based remote roles only when the posting identifies the employer as headquartered or based outside India, or international onsite in target hubs (UK/London, US, Canada, Germany/Berlin, Netherlands/Amsterdam, France/Paris, Spain, Portugal, Ireland/Dublin, Poland, Estonia, Lithuania, Sweden, Switzerland, UAE/Dubai, Australia/Sydney/Melbourne, Singapore, Malaysia/Kuala Lumpur, Denmark/Copenhagen, Finland/Helsinki, Norway/Oslo, Austria/Vienna, Czechia/Prague, Hong Kong, New Zealand/Auckland, Saudi Arabia/Riyadh, Qatar/Doha, Japan/Tokyo, Thailand).
  - Onsite in a target hub requires explicit visa sponsorship or relocation signal in the location field or JD.
  - Country-bound remote (e.g. "Remote, Spain", "Remote · United States") needs the same sponsorship signal. "Remote — Global/Worldwide" / "APAC Remote" / "EMEA Remote" pass directly.
- **India mode:** `/find-jobs <count> india` — only roles located in India (onsite, hybrid, or India-based remote). Worldwide-only location is not treated as India.

### 5a. Crypto / Web3 discovery sources and prompt

When the user asks for crypto/Web3 roles, include these crypto-focused sources in discovery alongside enabled employer ATS boards:

- **CryptocurrencyJobs** — already enabled in `portals.yml`; its public RSS provider feeds the normal scan/dedup pipeline.
- **Web3.career** — https://web3.career/ (engineering, remote, and regional listings; its site advertises a Web3 jobs API, but do not add API calls or credentials unless the provider is implemented and approved for this project).
- **CryptoJobsList** — https://cryptojobslist.com/ (candidate-facing listings; its API requires an approved key and the API terms exclude private/personal job-search use, so use its public job pages for manual discovery rather than calling its API).

Use this search instruction when discovering crypto roles:

> Find active backend, distributed-systems, Go, Java, platform, cloud-infrastructure, SRE, wallet, exchange, custody, payments, stablecoin, and protocol-platform engineering roles at crypto/Web3 companies. Prioritize 1–5 YOE and locations outside India that offer explicit work-visa sponsorship, or truly worldwide remote roles that accept candidates based in India. Search CryptocurrencyJobs, Web3.career, CryptoJobsList, and enabled Greenhouse/Ashby/Lever/company career boards. Deduplicate against the tracker, pipeline, and scan history. Verify each role is still open on the employer's canonical careers/application page; use the original listing only as a discovery source. Do not infer visa sponsorship from a remote label, token compensation, or crypto-industry location flexibility. Rank Go/Java/backend/distributed infrastructure above Solidity-only work unless the profile later confirms smart-contract skills.

Before staging a board-sourced listing, normalize it into the same pipeline record, capture the canonical employer application URL, and run the existing liveness, experience, sponsorship, and duplicate checks. If the listing cannot be verified on the employer's site, do not count it as an eligible target.

### 6. Strict Deduplication

- Cross-check `data/applications.md` (applied/evaluated companies), `data/pipeline.md` (already staged URLs), and `data/scan-history.tsv` (every URL ever seen by the scanner).
- Never surface a URL or company/role already discovered, evaluated, or applied to.
- One posting per company per run (company diversity cap).

### 7. Liveness & JD Verification (fast path — no browser)

- Listings come from ATS public APIs via `scan.mjs` → live by construction; do NOT run `check-liveness.mjs` per posting.
- JD text for the shortlist comes from `fetch-jd.mjs` which supports: **Greenhouse, Lever, Ashby, Workday, SmartRecruiters, Zoho Recruit** — no browser needed.
- A posting is rejected from the shortlist when:
  - JD explicitly requires >5 YOE
  - Onsite role in a blocked location (India by default)
  - JD explicitly refuses visa sponsorship ("no visa sponsorship", "must be legally authorized")
  - Onsite role outside preferred hubs with no sponsorship/relocation signal
  - Remote role restricted to a country (not worldwide) with no sponsorship

### 8. Autonomous Application Compatibility

When staging jobs for `/apply-job all`, exclude:
- Postings whose forms forbid AI-assisted completion (e.g. Canonical mandatory "answer in your own words / no AI tools" essays)
- Postings requiring unassisted original coding exercises (e.g. Perplexity, Replit proprietary take-homes)
Under sequential batch rules, such forms pause at required fields and stop the batch intentionally.

---

## End-to-End Apply Flow

After `/find-jobs` stages jobs → user runs `/apply-job <number>` or `/apply-job all`:

```
find-jobs → data/last-found-jobs.json
                    ↓
            autofill.mjs <indices>
                    ↓
   ┌─────────────────────────────────────────┐
   │  Headless preflight                      │
   │  · Detect ATS (Greenhouse/Ashby/Lever/…)│
   │  · Upload resume to parser if present   │
   │  · Inventory all form controls          │
   │  · Plan answers (profile → FAQ → agent) │
   └────────────────┬────────────────────────┘
                    ↓
   ┌─────────────────────────────────────────┐
   │  Visible Chromium session               │
   │  · Attach candidate master resume PDF   │
   │  · Fill contact, location, demos, URLs  │
   │  · Fill text answers & dropdowns        │
   │  · Verify loop (up to 3 rounds, 100%)   │
   │  · Click Submit Application             │
   │  · OTP: poll Mail.app 10s×120s          │
   │    → Gmail MCP fallback                 │
   │  · Confirm submission                   │
   └────────────────┬────────────────────────┘
                    ↓
       set-status.mjs → Applied in applications.md
       followup-seed.mjs → 7-day follow-up seeded
       Tab stays OPEN indefinitely on desktop
```

**ATS-specific apply notes:**
- **Greenhouse:** Supports OTP verification flow; resume auto-attached to `_systemfield_resume`.
- **Ashby:** Parser upload + required attachment are separate — both filled. OTP via email.
- **Lever:** DOM handlers for `.application-question`, `[data-qa="checkboxes/radios"]`, EEO dropdowns. Standard form submit; no OTP in most cases.
- **Workday / SmartRecruiters:** Supported via autofill.mjs generic form engine + category engine for dropdowns.

---

## Search Parameters (edit `portals.yml`, not this skill)

**Role families** — machine-readable source is `portals.yml → title_filter.positive`:
- Software Engineer / Developer, Backend / Server-Side, Java / JVM, Go / Golang, Python, Node.js / Node, TypeScript & JavaScript, Distributed Systems / Systems Software, Infrastructure / Platform / Cloud / SRE, AI Systems / Agentic.
- **Excluded (hard negatives):** Product Manager, Program/Project/Engineering Manager, Director, VP, Head of, Chief, Solutions/Pre-sales, GTM/RevOps, trainer/teaching, intern/junior, Contact Center / Support Agent.

**Tunables** (`portals.yml → find_jobs`):

| Key | Current Value | Meaning |
|---|---|---|
| `count` | 10 | postings staged per run |
| `since_days` | 14 | posting freshness window |
| `shortlist_multiplier` | 3 | JD-check this many × count, then keep best |
| `jd_timeout_ms` | 15000 | per-posting ATS JD fetch timeout |
| `jd_concurrency` | 6 | parallel JD fetches |
| `preferred_locations` | UK, US, CA, DE, NL, FR, ES, PT, IE, PL, EE, LT, SE, CH, UAE, AU, SG, MY, DK, FI, NO, AT, CZ, HK, NZ, SA, QA, JP + remote India + more | ranking bonus + country-bound remote gate |

**Supported commands:**
- `/find-jobs` → default count (10), outside India
- `/find-jobs 5` → `node find-jobs.mjs 5` (outside India)
- `/find-jobs 10 india` → `node find-jobs.mjs 10 india`
- `/find-jobs 5 --keywords "kafka,payment"` → keyword boost for this run
- `/find-jobs 5 --since 30` → wider freshness window
- `/find-jobs 5 --no-scan` → rank existing Pending pipeline without re-scanning

---

## Workflow Execution (Dual-Method Discovery: ATS API Scan + Google X-Ray)

When discovering jobs, ALWAYS run **both methods** (unless a single method is explicitly requested) to maximize recall across both curated portals and unindexed ATS company boards, covering **both non-crypto and crypto/Web3 tracks** (`--track both` unless the user specifies crypto-only or non-crypto-only):

### Method 1: Zero-Token ATS Pipeline Sweep
```bash
node find-jobs.mjs <count> [india] [--since N] [--keywords "..."] [--no-scan] [--dry-run]
```
For full multi-thousand-board coverage beyond `portals.yml`, supplement with `node scan-ats-full.mjs --since N --ats greenhouse,ashby,lever` (plus `smartrecruiters`/`workday` checks).

### Method 2: Google X-Ray ATS Search (`lib/xray-discovery.mjs`)
Searches Google across all 5 major ATS hosts (`site:job-boards.greenhouse.io`, `site:jobs.ashbyhq.com`, `site:jobs.lever.co`, `site:myworkdayjobs.com`, `site:jobs.smartrecruiters.com`) for both non-crypto and crypto/Web3 engineering postings:

1. Generate queries: `node find-jobs.mjs --xray-queries [india] [--track both|non-crypto|crypto] [--keywords "..."]`
2. Run WebSearch with the generated X-ray strings (`site:...` across all 5 ATS domains).
3. Feed surfaced job URLs and discovered company board roots back into `find-jobs.mjs --ingest-xray <urls|file>` so `expandXrayTargets()` automatically expands board roots, verifies live posting status & exact `postedDate` against the live ATS APIs (dropping closed/404 or ancient evergreen Google-cached links), enforces `1–5 YOE`, sponsorship/location eligibility, and deduplicates against `data/applications.md` alongside Method 1 results.

**What it does, in order:**
1. **`scan.mjs` runs concurrently** across all enabled ATS boards (`Greenhouse`, `Ashby`, `Lever`, `Workday`, `SmartRecruiters`, `Feishu`, `BambooHR`, `Breezy`, `TeamTailor`, `SolidJobs`, `Phenom`, `CryptocurrencyJobs`, etc.) applying `title_filter` / `location_filter` / blacklist / dedup against `data/applications.md`, `data/pipeline.md`, and `data/scan-history.tsv`.
2. **Google X-Ray (`--xray-queries` + `--ingest-xray`)** discovers additional company boards and direct postings (both crypto and non-crypto) via WebSearch and merges live API-verified candidates into the same candidate pool (`discovery_method: "xray"`).
3. **Rank & JD check** shortlisted postings via `fetch-jd.mjs` (ATS API, no browser): rejects >5 YOE, no-sponsorship onsite, country-restricted remote without sponsorship, and closed URLs.
4. **Write** accepted top N to `data/last-found-jobs.json` → format ready for `/apply-job all`.
5. **Print** numbered list with ATS provider, discovery method, location, posting date, `/5` shortlist score, rationale, YOE signal.

**Typical runtime:** ~60–90 s scan + ~15 s JD checks (vs. several minutes of web search + per-posting browser loads).

---

## Output Format — Present Exactly This Structure

After running the command, present the output with `/5` ratings and rationale **always intact**:

```
Found N new jobs across Greenhouse / Ashby / Lever / Workday (last 14 days):

[1] Company — Role Title
    Location: <location> | Posted: YYYY-MM-DD | ATS: Greenhouse | Match: 4.5/5.0
    Why: <score_rationale>
    YOE: <yoe signal> | URL: <url>

[2] …

Apply: /apply-job all   (all N autonomously, in order)
       /apply-job 2     (just job #2)
       /apply-job 1 3 5 (specific jobs)
```

Always remind the user of the apply command at the end. Never strip the rationale or the ATS label.

---

## Gap Awareness & Fallback

- **WebSearch-only companies** (22 in current config: OpenAI, Salesforce, Klarna, Shopify, Revolut, Bosch, etc.) are NOT covered by `find-jobs.mjs` / `scan.mjs` since they lack a public ATS API. They are listed in the scan summary as "Agent/WebSearch handoff". If the user asks about these companies specifically, offer to run `/career-ops scan` which surfaces WebSearch query templates, or suggest adding them to `portals.yml` with their real ATS board slug.
- **Parloa & Mistral AI** are marked unreachable (slugs may have changed). Run `node verify-portals.mjs` to diagnose.
- **Lever apply note:** Lever forms are supported by `autofill.mjs` and jobs from Lever boards are staged like any other. The old "zero-lever policy" in `find-jobs.mjs` (line 404) has been removed in this enriched skill — Lever jobs flow through normally.
