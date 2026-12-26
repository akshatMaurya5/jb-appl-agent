# Codex Handover: Job Search and Application Pipeline

Updated 2026-12-19. This file summarizes the current pipeline behavior and the recent changes for the next Codex session.

## Current state

- The user primarily runs applications through Antigravity CLI. `config/profile.yml` sets Antigravity as the default form-answer planner.
- Planner selection honors `CAREER_OPS_FORM_PLANNER_CLI`, then the detected host runtime, `CAREER_OPS_CLI`, the profile default, and finally local detection. It does not silently switch to a different provider after a selected CLI fails.
- Native project agents are defined for Antigravity (`.agents/agents/`), Codex (`.codex/agents/form_answer_planner.toml`), and OpenCode (`.opencode/agents/`). Planner questions are grounded in the candidate profile/CV and current form options.
- The latest live scan was deliberately strict: 45 raw scan matches were rejected after eligibility checks; `data/last-found-jobs.json` currently contains `[]`. The runner treats that empty latest-discovery list as authoritative and will not revive raw pending pipeline entries.
- No applications were opened or submitted during the latest code-audit session.

## Browser workflow decision

- The proposed Brave AppleScript-first workflow was reverted after a trial did not attach the resume. Do not assume an existing Brave session is the active application path.
- The current application skill and `autofill.mjs` workflow use visible Playwright Chromium, which provides the reliable resume attachment and form verification path. `autofill.mjs` still runs a headless preflight before opening its visible browser.
- No browser automation code was changed for the Brave experiment. If evaluating a future existing-session integration, it must prove that the required resume attachment is present before submission; otherwise stop without submitting.

## Candidate authorization and required terms

- `config/profile.yml` no longer contains a blanket `form_answers.work_authorization: Yes`. Work authorization is country-specific: the profile lists India as the authorized country, so the engine answers Yes for India and No for other jurisdictions unless the profile is updated with additional authorization.
- For international roles, sponsorship questions are answered Yes from `location.needs_sponsorship: true`. A current-visa question is treated separately from future employment sponsorship.
- The user's standing authorization to accept required application terms is already recorded as `application_authorizations.legal_acknowledgements_all_companies: true`. It covers affirmative agreement/consent needed to submit, not optional marketing choices or factual claims about the candidate.

## Crypto / Web3 targeting

- Added Crypto/Web3 backend and infrastructure as a secondary target industry in `config/profile.yml` and `modes/_profile.md`, while keeping the user's 1–5 YOE, country eligibility, sponsorship, and skill-grounding rules.
- Enabled the existing zero-auth CryptocurrencyJobs RSS provider in `portals.yml` and removed Blockchain/Web3/Crypto from global negative title filters. Added backend/protocol/wallet/digital-asset title matches.
- Updated `.agents/skills/find-jobs/SKILL.md` with a reusable crypto discovery prompt and board list: CryptocurrencyJobs, Web3.career, CryptoJobsList, plus existing employer ATS boards. Aggregator results must be checked against the employer's canonical, live application page and passed through the normal duplicate, experience, location, and sponsorship filters before staging.
- CryptoJobsList's official API policy says API access is for public projects and excludes private/personal job applications; the guide therefore points the agent to public listings and does not suggest API-key setup for this personal workflow.

## Employee relationship / HR conflict questions

- The candidate's explicit `form_answers.relatives: No` also covers employer questions about relationships that trigger HR review or a conflict check (family, spouse/partner, roommate, business partner, and similar categories).
- Added generic question patterns for employee relationship/conflict wording. For checkbox lists like Boomi's, select the offered `None` option and leave all relationship options unchecked. Do not count referrals or acquaintances when the form explicitly excludes them.

## Application forms that prohibit AI-authored answers

- Keep the authorship restriction in `.agents/skills/apply-job/SKILL.md`: when a form requires the applicant's own words or warns that AI-generated text can disqualify them, do not ask any planner/subagent to draft or polish those responses, even as text intended for later editing.
- The workflow now specifies a practical handoff: fill other supported fields and attach the resume, leave restricted response fields empty, keep the visible tab open for manual review, and do not submit or mark Applied. Tell the user which prompts require their own writing; stop the batch on that job.

## Reusable AI / LLM work answer

- Updated `config/profile.yml → form_answers.ai_llm_experience` with a reusable first-person answer for questions about day-to-day AI/LLM use. It focuses on Sentinel AI, Claude/OpenAI APIs, MCP access to ClickHouse telemetry, evidence-backed RCA, bounded non-production recovery, human-reviewed production changes, and the ByteBuddy/MCP telemetry server.
- Expanded the `essay-ai-experience` category patterns in `templates/form-categories.yml` to match paraphrases such as “How do you use LLMs?”, “What role does AI play in your workflow?”, and day-to-day AI usage questions, so the saved profile answer is selected before planner drafting.
- The attached resume path is already configured as `/Users/akshatmaurya/Desktop/Akshat_Maurya_Resume.pdf`; its extracted work-history and AI/LLM content match the current `cv.md`, so no duplicate CV rewrite was needed.

## Job-title exclusions

- Forward Deployed Engineer roles are excluded at both scan and profile-ranking stages. The user profile excludes `Forward Deployed`, `Forward-Deployed`, and standalone `FDE` titles, and the search skill no longer lists FDE as a target archetype.

## Timeouts and when a job stops

Timeouts are in `config/profile.yml` under `autofill.watchdog` and have defaults in `lib/watchdog.mjs`:

| Phase | Current budget | Behavior on timeout |
| --- | ---: | --- |
| Fill and reach the final submit action | 300 seconds (5 minutes) | Capture failure diagnostics, leave the current tab open, stop the batch. |
| Wait for the email OTP | 120 seconds, polling every 10 seconds | Stop that application without confirming it; keep its tab open and do not advance to another job. |
| Detect post-submit confirmation | 300 seconds (5 minutes) | If confirmation is still absent, leave the tab open, do not mark Applied, and stop the batch. |
| Background runner child hard limit | 900 seconds (15 minutes) | Kill a hung child process and stop the cycle; record the timeout. This includes fill, up to two OTP windows, confirmation, and slack. |

The 5-minute job budget applies **before final submission**. OTP and post-submit confirmation have separate budgets, so a job is not cut off simply because it has entered an expected verification wait. The runner's 15-minute hard limit is the outer safety net. A hard kill cannot reliably close a browser owned by an external process; the current-page watchdog and failure-artifact capture are the normal stop path.

The 90-second diagnostic timer is not a job timeout. If the script has not found a submit action by then, it inventories the live form state for diagnosis while the 300-second fill budget continues.

To adjust budgets, edit `autofill.watchdog.job_timeout_seconds`, `otp_poll_seconds`, and `confirm_deadline_seconds` in the user profile. `CAREER_OPS_JOB_TIMEOUT_SECONDS` can override the pre-submit fill budget for a run. Keep the runner's outer deadline long enough to include all phase budgets.

## Manual-prefill mode is still supported

Use this when the user wants Antigravity to fill the form but wants to inspect and submit it manually:

```bash
node autofill.mjs 'https://company.example/jobs/123' --prepare-only
```

`--prepare-only` performs the form fill, skips the final submit/OTP workflow, and keeps the visible application tab open for review. It does not mark the role Applied. On an unresolved field or timeout, it keeps the current tab open and stops instead of moving to the next role. The regular invocation retains the automatic submit path.

## Recent implementation changes

### Answer planning and form controls

- Added per-host native planner definitions for Antigravity, Codex, and OpenCode, with an orchestrator/planner split and restricted answer-planner permissions.
- Runtime detection prevents Copilot/Codex/OpenCode callers from being redirected to Antigravity; selected-provider failures are reported instead of silently falling through.
- Planner subprocesses receive a minimized environment without API/mail credentials. Planner timeout is 60 seconds; a timed-out identical prompt is not blindly retried.
- Improved form question context, category answers, option similarity matching, and rendering of typed answers into text inputs, dropdowns, radio groups, and other controls. Current visible choices are included so the planner cannot invent a dropdown option.
- Required fields are re-inventoried and checked before submission. Missing answers stop submission rather than silently sending an incomplete form.
- OTP entry supports both one-field and segmented auto-advancing widgets, verifies all characters persisted, and retries with a fresh code after clearing the widget when verification fails.

### Serial execution and recovery

- Each application remains serial. The batch stops on timeout, a missing form, unresolved submission, or an unconfirmed result; it does not continue to the next job while the current one is unresolved.
- Failure artifacts capture the form inventory, page HTML, screenshot, and transcript for diagnosis.
- The runner uses `data/last-found-jobs.json` as the authoritative batch when present, including when it is empty. It only falls back to raw pipeline targets if no valid latest-discovery list exists.

### Discovery eligibility

- Candidate targeting now requires explicit sponsorship evidence or truly worldwide remote eligibility for external roles when sponsorship is needed. “EMEA remote” alone is not treated as worldwide.
- Profile title exclusions remove internships, working-student roles, and similar student placements.
- Accepted jobs are ranked using JD fit before freshness. If nothing meets policy, the staged discovery result is empty rather than retaining stale jobs.

## Validation performed

- Focused suite: 38 tests passed across runner, planner dispatch, answer engine, discovery policy, OTP entry/flow, and watchdog behavior.
- `node validate-system-paths-coverage.mjs`: passed (2,405 tracked files covered).
- `git diff --check`: passed.
- Antigravity and Codex native planner smoke checks succeeded. OpenCode discovered its project agent, but the live planner call could not run because the account's free quota was exhausted.

## Useful next steps

1. Run `node find-jobs.mjs` (or the relevant discovery command) after confirming sponsorship and title filters still match the user's intent; the last staged list is empty.
2. Inspect the discovered target/JD evidence before launching a batch.
3. For a manual review run, use `--prepare-only`; for a full run, let `autofill.mjs` own submit, OTP, and confirmation so the runner can accurately track the outcome.
4. If an ATS fails, inspect the newest `data/apply-runs/` artifact before changing shared matching rules.

