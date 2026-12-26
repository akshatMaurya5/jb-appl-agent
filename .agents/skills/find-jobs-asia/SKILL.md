---
name: find-jobs-asia
description: >-
  Discover and shortlist backend, distributed systems, Go, Java, cloud, and platform
  engineering jobs in Asian markets, plus global remote roles open to candidates in India.
  Searches crypto/Web3 and non-crypto employers, supports natural-language filters, and
  diversifies results across employers. Use for prompts like "find-jobs-asia last 4 days"
  or "companies I have never applied to"; excludes Binance and Airwallex.
arguments: search_request
user_invocable: true
user-invocable: true
argument-hint: "[count and filters, e.g. '10 last 4 days', 'companies never applied to', 'crypto', 'remote India']"
license: MIT
---

# find-jobs-asia — Asia Job Discovery

Use this skill when the user invokes `find-jobs-asia <request>`. Interpret the rest of the
prompt as flexible search filters, not as a fixed command grammar. Examples:

- `find-jobs-asia 10`
- `find-jobs-asia jobs listed in the last 4 days`
- `find-jobs-asia find companies I have never applied to`
- `find-jobs-asia 12 crypto and non-crypto, last 7 days`
- `find-jobs-asia remote India roles at foreign companies`

Default to 10 results, both crypto/Web3 and non-crypto, and the candidate's current
backend/distributed-systems/Go/cloud profile. If the prompt supplies a count, date window,
company-history constraint, industry track, language, or work-mode filter, honor it. Ask a
question only if a required preference cannot reasonably be inferred; otherwise use these
defaults and report them.

## Candidate and project context

Resolve `PROJECT_ROOT` from this skill's location by walking upward to the directory that
contains both `AGENTS.md` and `modes/`. Follow the repository's `AGENTS.md` for the data-root
and tracker path rules, source-of-truth limits, and untrusted job-posting handling.

Before searching, read the relevant user-layer profile and targeting files (`config/profile.yml`,
`modes/_profile.md`, `cv.md`, `portals.yml`) and the canonical tracker, pipeline, scan history,
and blacklist. Read `{DATA_ROOT}/FAQS.md` only if the workflow needs prior form answers.
Run `node doctor.mjs --json` first for a search that needs profile context. If required
onboarding files are missing, follow `AGENTS.md`; do not create or personalize user data as
a side effect of a search.

Use source-backed profile facts only. Target backend, distributed systems, Go, Java, cloud,
platform, SRE, and infrastructure engineering; exclude Forward Deployed Engineer/FDE roles.
Apply the user's saved experience, location, sponsorship, and relocation policy. Do not claim
local work authorization from willingness to relocate.

## Geography and eligibility

Search both **onsite/relocation roles with visa sponsorship** and **remote roles**. Prioritize
onsite roles in **Singapore, Malaysia, Japan, Hong Kong, South Korea, Taiwan, Indonesia,
Vietnam, and the Philippines** when the posting explicitly offers visa sponsorship or relocation
support. Also include truly worldwide/global remote roles and remote-from-India roles when the
employer is based outside India and the posting explicitly permits work from India. Do not make
remote-from-India eligibility a prerequisite for sponsored onsite roles. Use the profile's saved
preferences if they are more specific.

For onsite jobs, actively search for and verify explicit visa sponsorship or relocation support;
the job does not need to permit remote work from India if the candidate can relocate and work
there under its stated policy. For country-bound remote jobs, verify that the posting permits
the candidate to work remotely from India. A remote label alone is not proof of India
eligibility. For global remote, confirm the posting does not exclude India or restrict hiring
to another country/region.

Treat Binance and Airwallex as hard exclusions, including company-name variants and postings
on third-party boards. Do not return them even if they otherwise match. Respect any additional
company blacklist in the user's data.

## Search and diversity workflow

1. **Parse the request.** Extract count, freshness window (for example, last 4 days), industry
   track (`crypto`, `non-crypto`, or both), countries, remote/onsite preference, and whether the
   user wants employers never previously applied to. Default to both industry tracks and the
   Asian locations above. Do not treat a request for “new companies” as a request for new jobs
   at companies already applied to.
2. **Check history before discovery.** Use the canonical tracker to identify employers with any
   prior application. If the user asks for companies never applied to, exclude every such
   employer (normalize aliases carefully). Always deduplicate URLs and company/role pairs against
   tracker, pipeline, scan history, and blacklist. Never infer a successful application from a
   stale scanner status; use the canonical tracker state.
3. **Discover through varied sources.** Run the repository's ATS discovery and JD verification
   workflow from `.agents/skills/find-jobs/SKILL.md` (including `find-jobs.mjs` and X-ray ATS
   discovery when useful). Search both the enabled general ATS boards and crypto/Web3 sources
   such as CryptocurrencyJobs and current public listings on Web3.career and CryptoJobsList.
   Search company career pages and other legitimate public listings when ATS coverage is thin.
   Do not call a source's private API or use credentials unless the project already supports it.
4. **Enforce the requested freshness exactly.** Prefer the employer's original posting date. For
   “last N days,” reject a posting whose known publication date is older than N days. A scanner's
   first-seen date is not the posting date. If the employer does not expose a reliable date,
   label it `date unverified`; exclude it when the user explicitly requires a strict date window.
5. **Verify and filter.** Confirm each listing is active on the employer's canonical application
   page; reject closed, removed, duplicate, stale, ineligible, or unverifiable postings. Apply
   the profile's YOE and sponsorship/remote policy. Do not invent a visa policy from the job's
   location or employer size.
6. **Diversify employers.** Return at most one role per employer by default. Balance crypto and
   non-crypto results when both tracks have enough eligible roles; otherwise use the remaining
   slots for eligible roles from the other track and state the actual mix. Avoid repeatedly
   returning the same handful of employers: rank eligible, unseen employers first, then employers
   with fewer prior applications, subject to fit and freshness. Do not lower eligibility or
   liveness standards to hit the requested count. If there are not enough distinct companies,
   return fewer and say so; never pad with Binance, Airwallex, duplicates, or a second role at a
   company unless the user explicitly asks for multiple roles per employer.
7. **Stage only verified results.** Use the existing `find-jobs.mjs` staging behavior when the
   jobs are compatible with its workflow. For extra public-source listings it cannot stage,
   report the verified canonical URL and source without fabricating ATS metadata. Do not write
   to the tracker or mark anything applied during discovery.

If the user explicitly asks to apply in the same prompt, continue with
`.agents/skills/apply-job/SKILL.md` after discovery. Otherwise this skill only finds and reports
jobs; it does not submit applications.

## Report format

List the actual results with one employer per item:

```text
Found N eligible roles (window: <requested/default>, mix: <crypto/non-crypto counts>):

[1] Company — Role
    Location/work mode: ... | Posted: YYYY-MM-DD or date unverified
    Track: Crypto/Web3 or Non-crypto | ATS/source: ... | Match: X.X/5
    Why: concise profile fit and any sponsorship/India-remote evidence
    Apply: canonical employer application URL
```

For a “never applied” search, state that each returned company had no prior application in the
canonical tracker. Mention any failure to establish that from tracker data. Do not call a result
"new" unless it is new to the relevant tracker/history checks. End with the exact count returned
and a short note if the requested count could not be met.
