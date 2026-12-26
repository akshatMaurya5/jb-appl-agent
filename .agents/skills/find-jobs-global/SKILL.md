---
name: find-jobs-global
description: >-
  Find and shortlist backend, distributed systems, Go, Java, cloud, platform, and SRE roles
  across global tech hubs and worldwide remote employers. Searches crypto/Web3 and non-crypto
  roles, accepts natural-language filters, and deliberately balances results across locations
  and employers. Use for prompts like "find-jobs-global 10 last 4 days" or "new roles at
  companies I have not applied to".
arguments: search_request
user_invocable: true
user-invocable: true
argument-hint: "[count and filters, e.g. '10 last 4 days', 'never-applied companies', 'crypto', 'Europe and APAC']"
license: MIT
---

# find-jobs-global — Global Job Discovery

Use this skill when the user invokes `find-jobs-global <request>`. Interpret the prompt as
flexible search criteria, not a fixed command grammar. Examples:

- `find-jobs-global 10`
- `find-jobs-global jobs posted in the last 4 days`
- `find-jobs-global 12 across Europe, Asia, and the US`
- `find-jobs-global companies I have never applied to`
- `find-jobs-global new roles at companies I have applied to before`
- `find-jobs-global 10 crypto and non-crypto, global remote included`

Default to 10 results, a 14-day freshness window, both crypto/Web3 and non-crypto, and the
candidate's source-backed backend/distributed-systems/Go/cloud profile. Honor any count,
date range, market, employer-history, role, industry, work-mode, or other filter in the prompt.
If a phrase is ambiguous but has a reasonable interpretation, use it and report the assumption.

## Candidate and project context

Resolve `PROJECT_ROOT` from this skill's location by walking upward to the directory that
contains both `AGENTS.md` and `modes/`. Follow repository `AGENTS.md` for data-root resolution,
source-of-truth boundaries, external-content handling, and tracker paths.

Before searching, read the relevant user-layer files (`config/profile.yml`, `modes/_profile.md`,
`cv.md`, `portals.yml`) and canonical tracker, pipeline, scan history, and blacklist. Run
`node doctor.mjs --json` for searches that depend on profile context. If onboarding prerequisites
are missing, follow `AGENTS.md`; do not create or personalize user data as a search side effect.

Use only facts supported by the trusted profile/CV. Prioritize backend, distributed systems,
Go, Java, cloud, platform, infrastructure, SRE, and adjacent systems roles. Enforce the profile's
experience range and exclude Forward Deployed Engineer/FDE roles. Do not invent skills, local
work authorization, sponsorship, or employer policy.

## Geography and work eligibility

Use the profile's current preferred locations as the starting set, but search globally rather
than letting the largest ATS boards or the US dominate. Search for both onsite roles with
explicit visa sponsorship/relocation and remote roles. An international onsite role does not
need to permit remote work from India if its sponsorship/relocation policy makes the candidate
eligible to relocate and work there. Include worldwide/global remote roles only when the posting
permits hiring from the candidate's actual location in India. For country-bound remote roles,
verify that India is an allowed hiring location; the word “remote” by itself is insufficient.

When the user does not name locations, cover multiple location clusters:

- **North America:** US and Canada.
- **UK and Ireland.**
- **Western Europe:** Netherlands, Germany, France, Spain, Portugal, Switzerland, Austria,
  Belgium, and Luxembourg.
- **Nordics and Central/Eastern Europe:** Denmark, Finland, Norway, Sweden, Poland, Estonia,
  Lithuania, Czechia, Romania, and other profile-compatible hubs.
- **Asia-Pacific:** Singapore, Malaysia, Japan, Hong Kong, South Korea, Taiwan, Indonesia,
  Vietnam, the Philippines, Australia, and New Zealand.
- **Middle East:** UAE, Saudi Arabia, and Qatar.
- **Latin America:** Mexico, Brazil, Chile, Colombia, and other profile-compatible hubs when
  sponsorship or location eligibility is clear.
- **Worldwide remote:** a separate bucket; do not count “remote” as globally eligible unless
  the employer explicitly accepts applicants in India.

These are search clusters, not permission to assume a role's eligibility. Apply the user's
saved location policy and posting-specific requirements. If the user names a subset, prioritize
it while keeping any requested diversity within that subset.

## Employer history and exclusions

Use the canonical tracker and scan history to classify each employer and role:

- **Unapplied employer:** no application to that employer appears in the canonical tracker.
- **New role at an applied employer:** employer has application history, but this exact posting
  is a distinct, active, untracked role.
- **Duplicate:** same posting or substantially identical company/role already appears in the
  tracker, pipeline, or scan history; exclude it.

Unless the user asks for one history type only, include a blend of unapplied employers and
distinct new roles at previously applied employers when available. Clearly mark the history
type in results. If the user requests “companies I have never applied to,” exclude every
employer with any prior application. If they request new roles at previously applied employers,
exclude employers without that history and exclude already-tracked roles. Normalize known
company aliases before comparing. Never use scan-history presence alone to claim a role was
applied; use tracker state for application history.

Always exclude Binance and Airwallex, including name variants and third-party-board postings.
Respect every additional company in the user's blacklist.

## Search workflow and diversity

1. **Parse the prompt.** Extract count, freshness window, crypto/non-crypto selection, location
   scope, work mode, and employer-history filter. Default to both industry tracks and the global
   location clusters above.
2. **Build candidates across regions.** Use the repository discovery workflow in
   `.agents/skills/find-jobs/SKILL.md`: ATS scan, region-targeted X-ray queries/ingestion, and
   public crypto/Web3 sources when relevant. Search enabled employer ATS boards, CryptocurrencyJobs,
   and current public listings on Web3.career/CryptoJobsList. Add region-specific queries for
   underrepresented clusters instead of repeatedly querying only the US. Do not call a private
   API or use credentials unless the project already supports it.
3. **Enforce freshness.** Prefer the employer's original posting date. For “last N days,” exclude
   a known posting date older than N days. `scan-history.tsv` first-seen is not the publication
   date. When the user explicitly gives a strict window, exclude listings with no reliable date;
   otherwise show `date unverified` and do not imply freshness.
4. **Verify eligibility and liveness.** Check that every role is still accepting applications
   on the employer's canonical page. Exclude closed, removed, duplicate, over-experience,
   unsupported-location, or unverifiable roles. Verify visa sponsorship/relocation or India
   remote eligibility from the posting; never infer it from company size or geography.
5. **Balance the shortlist after filtering.** Sponsored onsite and relocation-supported roles
   are first-class eligible results alongside India-eligible remote roles. Do not use
   remote-from-India support as a proxy or prerequisite for international onsite eligibility.
   Default to at most one role per employer and at most two roles per country. For 8+ requested results, aim for at least four distinct location
   clusters and cap any one cluster at 40% of results when enough eligible postings exist.
   Represent distinct countries within Europe rather than treating Europe as one city/location.
   When both industry tracks have enough eligible postings, include both and keep their mix
   reasonably balanced. A named user filter overrides these defaults.
6. **Rotate employer history.** When the prompt does not specify history, prioritize a healthy
   share of employers never applied to, while leaving room for high-fit, genuinely new postings
   at prior employers. Never return multiple roles from the same employer to fill a count unless
   the user explicitly asks for that. Do not weaken fit, liveness, experience, or eligibility
   filters to meet the requested count. Return fewer when diversity/eligibility limits require it.
7. **Stage verified jobs.** Use `find-jobs.mjs` staging when its supported candidate pool and
   output match the selected roles. For verified public-source roles that the script cannot
   stage, report the original canonical application URL and source without fabricating ATS data.
   Discovery does not write tracker state or mark an application as submitted.

If the user explicitly requests applications in the same prompt, continue with
`.agents/skills/apply-job/SKILL.md` for the verified staged roles. Otherwise, only find and
report jobs.

## Result format

Report the actual location and employer mix so imbalance is visible:

```text
Found N eligible roles (date window: <window>; crypto: X; non-crypto: Y):
Location mix: <cluster/country counts>
Employer history: <unapplied employers: X; new roles at previously applied employers: Y>

[1] Company — Role
    Location/work mode: ... | Posted: YYYY-MM-DD or date unverified
    Track: Crypto/Web3 or Non-crypto | ATS/source: ... | Match: X.X/5
    History: Unapplied employer / New role at previously applied employer
    Why: concise profile fit and sponsorship or India-remote evidence
    Apply: canonical employer application URL
```

Never call a role or employer “new” without saying whether it is new to the tracker, the
employer history, or only the current search. For a strict “never applied” request, state that
each employer had no application recorded in the canonical tracker, and disclose if history
could not be resolved. End with the exact returned count and note any shortfall.
