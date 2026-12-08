# IFTS Engine Technical Evaluation & Test Report

**Target URL:** `https://www.gf-accord.biz/IFTS.php`  
**Version Tested:** `IFTS19102026_113004` (`19/October/2026 11:30:04 Europe/Zurich`)  
**Author Credited on Page:** Georgios Fradelos, PhD (Creator & Architect, IFTS Engine)  
**Test Date:** `2026-12-07`  
**Context:** Pre-interview technical review and black-box testing requested via Wellfound (`GF-ACCORD AI`).

---

## 1. Static Frontend, HTTP & Architecture Inspection

Inspected the full rendered HTTP response (`HTTP/2 200`, `15,444` bytes HTML/CSS/inline JS) from `https://www.gf-accord.biz/IFTS.php` without modifying or bypassing any server controls. *(Server-side PHP logic is not exposed over HTTP.)*

### Security & HTTP Posture
- **Hosting / CDN:** `nginx` behind SiteGround CDN (`x-sg-cdn: 1`).
- **Response Security Headers:**
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: no-referrer`
  - `X-Content-Type-Options: nosniff`
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
  - Strict nonce-scoped Content Security Policy (`default-src 'none'`, `connect-src 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, `base-uri 'none'`).
  - Session cookie `IFTSSESSID` set with `secure; HttpOnly; SameSite=Strict`.
- **Client-Side Footprint:** Zero external analytics or third-party AI API calls; only one first-party defer script (`/js_b/cookie_disclaimer_12may2026.js`) and an isolated `/footer.html` iframe with height auto-resizing.

### Application & API Contract (Observed in Inline JS)
All interactions target same-origin `/IFTS.php` via `POST` (`Accept: application/json`) with CSRF hidden token validation (`name="csrf"`):
1. `action=save_key` — validates an optional access key (`maxlength="256"`) and stores a signed cookie for unlimited queries.
2. `action=forget_key` — clears the saved access-key cookie.
3. `action=analyze` — submits `input` (`textarea`, `maxlength="8388608"` / ~8 MB) and expects JSON `{ ok, report, semantic_status, quota }`.
   - **Rate Limit:** Public unkeyed visitors are limited to **3 analyses per rolling 24-hour window** per IP.
   - **Verification Hook (`semantic_status`):** If `data.semantic_status` is returned and is not `'OK'`, the frontend marks the result banner as `.status.review` (`Review required · Engine status <status>`) instead of `Analysis completed`.
   - **Data Retention Disclosure:** Inputs and outputs are processed temporarily on the server for improvement, and the footer states: *"Private proof-gated learning records are retained by the engine."*

---

## 2. Black-Box Test Runs (All 3 Synthetic Cases)

All 3 free public quota runs (`3/3`) were executed against live `IFTS19102026_113004` using purely synthetic financial scenarios.

---

### Test 1: Pipe-Delimited SaaS P&L & Unit Economics

#### Input Submitted
```text
Company: Northstar Logistics SaaS (Synthetic Case)

Quarterly P&L ($ thousands):
- Q1: Revenue 1,200 | COGS 360 | S&M 480 | R&D 320 | G&A 180
- Q2: Revenue 1,450 | COGS 420 | S&M 540 | R&D 340 | G&A 190
- Q3: Revenue 1,720 | COGS 485 | S&M 610 | R&D 360 | G&A 205

Additional Metrics (Q3):
- Cash on hand: $2,400k
- Ending Customers: 215 (up from 180 in Q2, monthly logo churn 1.5%)
- New ARR added in Q3: $1,080k

Management Question:
1. Calculate Gross Margin % trend (Q1 to Q3), Net Operating Burn in Q3, LTV/CAC (using Q3 gross margin and S&M spend), and CAC Payback Period in months.
2. Calculate remaining cash runway at Q3 burn rate.
3. Management is considering two options for Q4:
   - Option A: Increase S&M by $200k/quarter to sustain 18% QoQ revenue growth.
   - Option B: Freeze hiring, cut S&M by $150k/quarter, assuming revenue growth slows to 8% QoQ.
Recommend Option A or B to reach cash-flow breakeven without raising capital before runway hits 6 months, showing exact breakeven assumptions.
```

#### Reference Ground-Truth Math (from Input)
- **Gross Margin %:**
  - Q1: `(1,200 - 360) / 1,200 = 70.00%`
  - Q2: `(1,450 - 420) / 1,450 = 71.03%`
  - Q3: `(1,720 - 485) / 1,720 = 71.80%`
- **Q3 Operating Profit:** `1,720 - (485 + 610 + 360 + 205) = +$60k` (no positive operating burn in Q3).

#### Observed IFTS Output
```text
EXECUTIVE DECISION ANALYSIS
Subject — the submitted organization / decision

REQUESTED CALCULATIONS

Results requiring additional or reconciled evidence:
Unavailable: a consistent metric definition, numerator, denominator and period.
- 01. Gross Margin % trend (Q1 to Q3)
- 02. Net Operating Burn in Q3
- 03. CAC Payback Period in months
- 04. remaining cash runway at Q3 burn rate

REMAINING REQUEST LIMITS
The supplied evidence did not support a grounded answer to:
• Recommend Option A or B to reach cash-flow breakeven without raising capital before runway hits 6 months, showing exact breakeven assumptions.
```

#### Findings from Test 1
1. **No variable binding from pipe-delimited bullets:** Even `Gross Margin %` (where Revenue and COGS were explicitly present for Q1, Q2, and Q3) failed extraction and returned `Unavailable`.
2. **Entity fallback:** `Subject` rendered the hardcoded fallback (`the submitted organization / decision`) instead of `Northstar Logistics SaaS`.
3. **Silent item omission:** `LTV/CAC (using Q3 gross margin and S&M spend)` was omitted from `REQUESTED CALCULATIONS` (`01..04`).

---

### Test 2: Explicit `key = value` Equations & Stated Formulas

#### Input Submitted
*(Included lead-in sentence plus explicit assignments and formulas.)*
```text
Organization: Apex Software Ltd (Synthetic Test)
Period: Q3 2026 (3 months)

Explicit Financial Inputs:
Q1 Revenue = $1,200,000
Q1 COGS = $360,000
Q2 Revenue = $1,450,000
Q2 COGS = $420,000
Q3 Revenue = $1,720,000
Q3 COGS = $485,000
Q3 Sales and Marketing Expense = $610,000
Q3 R&D Expense = $360,000
Q3 G&A Expense = $205,000
Cash on Hand = $2,400,000
Monthly Operating Burn = $200,000

Calculations Required:
1. Calculate Gross Margin % for Q1, Q2, and Q3 using (Revenue - COGS) / Revenue.
2. Calculate Cash Runway in months using Cash on Hand / Monthly Operating Burn.
3. Evaluate whether increasing Q4 Sales and Marketing Expense by $300,000 is safe if management requires at least 9 months of Cash Runway.
```

#### Reference Ground-Truth Math (from Input)
- **Gross Margin %:** Q1 `70.00%`, Q2 `71.03%`, Q3 `71.80%`.
- **Cash Runway:** `$2,400,000 / $200,000 = 12.0 months`.
- **Q4 Scenario:** Adding `$300,000/quarter` (`$100,000/month`) raises burn to `$300,000/month`, reducing runway from `12.0` to `8.0 months` (below the `9`-month threshold, assuming flat gross profit).

#### Observed IFTS Output
```text
EXECUTIVE DECISION ANALYSIS
Subject — the submitted organization / decision

REQUESTED CALCULATIONS

Results requiring additional or reconciled evidence:
Unavailable: a consistent metric definition, numerator, denominator and period.
- 01. Gross Margin % for Q1
- 02. Q2
- 03. Q3
- 04. Cash Runway in months

REMAINING REQUEST LIMITS
The supplied evidence did not support a grounded answer to:
• Evaluate whether increasing Q4 Sales and Marketing Expense by $300,000 is safe if management requires at least 9 months of Cash Runway.
```

#### Findings from Test 2
1. **`key = value` assignments did not bind either:** Even `Cash Runway` with explicit numerator (`Cash on Hand = $2,400,000`), denominator (`Monthly Operating Burn = $200,000`), and formula (`Cash on Hand / Monthly Operating Burn`) returned `Unavailable: a consistent metric definition, numerator, denominator and period.`
2. **Conjunction-splitting bug:** `"Calculate Gross Margin % for Q1, Q2, and Q3"` split naively on commas and `"and"` without distributing `"Gross Margin %"` across the list, creating orphaned metric entries **`02. Q2`** and **`03. Q3`**.

---

### Test 3: Single-Period Plain-English Financial Statement

#### Input Submitted
```text
Subject: Apex Manufacturing Corp (Synthetic FY 2025 Financial Review)

For the full fiscal year ended December 31, 2025 (FY 2025), Apex Manufacturing Corp reported total revenue of $10,000,000 and cost of goods sold of $3,500,000. Operating expenses were $4,000,000, depreciation and amortization was $400,000,
interest expense was $200,000, and net income was $1,800,000.

As of December 31, 2025, the balance sheet showed cash and cash equivalents of $1,500,000, total current assets of $5,000,000, total current liabilities of $2,000,000, total debt of $3,000,000, and total shareholders' equity of $6,000,000.

Please calculate the following for FY 2025:
1. Gross profit and gross margin
2. Operating profit (EBIT) and operating margin
3. Net profit margin
4. Current ratio
5. Debt to equity ratio
6. Return on equity (ROE)
```

#### Reference Ground-Truth Math (from Input)
- **Gross Profit / Margin:** `$6,500,000` / `65.0%`
- **Operating Profit (EBIT) / Margin:** `$10,000,000 - $3,500,000 - $4,000,000 = $2,500,000` / `25.0%` *(if D&A is included in OpEx; or `$2,100,000` / `21.0%` if separate)*
- **Net Profit Margin:** `18.0%` (`$1.8M / $10.0M`)
- **Current Ratio:** `2.50x` (`$5.0M / $2.0M`)
- **Debt-to-Equity Ratio:** `0.50x` (`$3.0M / $6.0M`)
- **ROE:** `30.0%` (`$1.8M / $6.0M`)

#### Observed IFTS Output
```text
01. following for FY 2025 — Unavailable: a consistent metric definition, numerator, denominator and period.
```

#### Findings from Test 3
1. **Colon lead-in capture bug:** When the prompt used `"Please calculate the following for FY 2025:\n1. Gross profit..."`, the request parser captured the text between `"calculate the"` and the colon (`:`) as the entire requested target (`01. following for FY 2025`) and discarded numbered items `1` through `6`.
2. **Abbreviated output envelope:** Unlike Tests 1 and 2, Test 3 omitted the `EXECUTIVE DECISION ANALYSIS`, `Subject`, `REQUESTED CALCULATIONS`, and `REMAINING REQUEST LIMITS` sections and emitted only the single error line.
3. **Plain-English extraction did not bind:** Standard single-period prose (`total revenue of $10,000,000 and cost of goods sold of $3,500,000 ...`) did not yield a computed answer in the public beta.

---

## 3. Consolidated Summary & Recommendations

### Observed Strengths
- **Fail-closed abstention:** Across all 3 runs, the engine never hallucinated numbers when its parser failed to bind inputs.
- **Self-contained, hardened delivery:** Clean CSP, CSRF, cookie attributes, zero third-party LLM API calls, and progressive HTML form support make the PHP delivery layer lean and auditable.
- **Verification surface:** The frontend already accounts for a `semantic_status` validation signal separate from raw HTTP errors.

### Identified Parser & UX Issues
1. **No input schema documentation or working preset:** All 3 common formats (Markdown pipe table, `key = value`, and plain English accounting prose) failed to trigger a single computation, and the refusal message never specifies what input grammar or canonical field names are required.
2. **Conjunction splitting without distributive binding (`Test 2`):** Lists like `"X for Q1, Q2, and Q3"` split into standalone `"Q2"`, `"Q3"` items without carrying `"X"` forward.
3. **Lead-in colon capture overriding numbered sub-items (`Test 3`):** `"Please calculate the following for FY 2025:\n1. ..."` extracted `"following for FY 2025"` and dropped items `1..6`.
4. **Entity & checklist fidelity (`Test 1`):** `Subject` remained generic (`the submitted organization / decision`) and `LTV/CAC` was dropped from the itemized refusal list.

### Practical Improvements to Propose
1. Add a **"Load sample prompt"** button in the UI demonstrating the exact canonical syntax the engine expects.
2. Return **field-level binding diagnostics** alongside refusals (e.g., `Parsed: { revenue: ..., cogs: ... } | Missing for Gross Margin: ...`) rather than a single opaque string.
3. Normalize lead-in colons (`"calculate the following ...:"`) so numbered/bulleted lines underneath are parsed individually, and distribute metric names across period lists (`A for P1, P2, and P3` -> `(A, P1), (A, P2), (A, P3)`).

---

## 4. Ready-to-Send Wellfound / Email Reply

> Hi Georgios,
>
> Thank you for sharing the IFTS demo and reading list. I inspected https://www.gf-accord.biz/IFTS.php and ran three synthetic financial analysis test cases (`IFTS19102026_113004`) across different input styles (pipe-delimited P&L table, explicit `key = value` equations, and single-period plain-English prose) to evaluate both the deterministic solver and the fail-closed abstention gate.
>
> Here are my detailed engineering observations from testing:
>
> 1. **Request-Clause Extraction Bugs Found:**
>    - When prompting `"Please calculate the following for FY 2025:\n1. Gross profit ... 6. ROE"`, the parser captured the lead-in phrase up to the colon as the literal calculation target (`01. following for FY 2025`) and dropped items `1` through `6`.
>    - When prompting `"Calculate Gross Margin % for Q1, Q2, and Q3"`, comma splitting produced orphaned items (`02. Q2`, `03. Q3`) instead of distributing the metric over each period.
>    - In an earlier SaaS prompt, `Subject` also fell back to a generic placeholder (`the submitted organization / decision`) rather than binding `Company:` / `Organization:`, and `LTV/CAC` was omitted from the checklist.
> 2. **Strict Abstention vs. Schema Binding & Diagnostics:** Across all three formats (including explicit formulas and single-period balance sheet / income statement figures), every calculation returned `Unavailable: a consistent metric definition, numerator, denominator and period.` While failing closed rather than hallucinating reflects the CAST deployment-gate design, the engine currently gives no schema feedback on what failed to parse. Adding a `"Parsed variables / Missing prerequisites"` trace and a one-click sample input button on the page would make evaluation and debugging much clearer without weakening determinism.
> 3. **Frontend & Delivery Architecture:** Running a deterministic single-core offline engine behind a single PHP endpoint with nonce-locked CSP (`default-src 'none'`), CSRF tokens, `HttpOnly; SameSite=Strict` cookies, progressive form enhancement, and the `semantic_status` review hook is cleanly hardened for conventional hosting.
>
> I look forward to joining the weekday discussion call to hear what canonical input grammar the offline parser expects, how `semantic_status` invariants are triggered, and how proof-gated learning records are validated before retention.
>
> Best regards,  
> Akshat Maurya
