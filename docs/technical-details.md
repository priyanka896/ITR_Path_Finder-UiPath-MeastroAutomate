# ITR Pathfinder — Technical Details

A structured deep-dive into how the flow is built, for reviewers who want
more detail than the README or video script.

---

## Node-by-node breakdown

### 1. Manual trigger
Inputs:
- `form16_pdf` (file, required) — the Form 16 PDF to process
- `recipient_email` (string, required) — where to deliver the recommendation

### 2. `validate_inputs` — Script
First gate. Rejects runs with empty/malformed `recipient_email` or missing
`form16_pdf` before any paid LLM call fires.
- Returns `{ ok: true, recipient_email, email_rejection: null }` on success
- Returns `{ ok: false, email_rejection: { code, message } }` on failure

Key design: regex `^[^\s@]+@[^\s@]+\.[^\s@]{2,}$` is deliberately loose —
catches the common footguns (empty, `me`, `me@`, `@gmail.com`) without
reimplementing RFC 5322.

### 3. `check_inputs_valid` — Decision
- `true` → continue to extraction
- `false` → terminate at `end_invalid_inputs`

### 4. `extract_form16` — Autonomous Agent
Uses UiPath's built-in `Analyze_Files` tool. System prompt instructs the LLM
to read the attached PDF and return 28 structured fields as JSON. Schema
constraint keeps the output clean.

28 fields extracted:
- **Identifiers (7)**: `employer_name`, `employer_tan`, `employer_pan`,
  `employee_name`, `employee_pan`, `assessment_year`, `period`
- **Salary components (6)**: `total_gross_salary`, `hra_exemption`,
  `total_exempt_allowances`, `standard_deduction`, `professional_tax`,
  `income_chargeable_salaries`
- **Other income (3)**: `income_from_house_property`,
  `income_from_other_sources`, `gross_total_income`
- **Deductions (5)**: `deduction_80c`, `deduction_80d`, `deduction_80ccd1b`,
  `deduction_80ccd2`, `total_chapter_via`
- **Tax computation (7)**: `total_taxable_income`, `tax_on_total_income`,
  `rebate_87a`, `surcharge`, `cess`, `net_tax_payable`, `tds`

### 5. `validate` — Script
Cross-checks the extraction with arithmetic recovery. Every output field
carries a **provenance tag**:

| Tag | Meaning |
|---|---|
| `extracted` | Read directly from the PDF |
| `derived_arithmetic` | Computed exactly from other extracted fields |
| `derived_approximate` | Computed with an assumption; flagged for review |
| `assumed_zero` | Null coerced to 0 (category absent on the document) |
| `missing` | Could not be recovered — needs human review |

Arithmetic recoveries implemented:
- `gross_total_income = income_chargeable_salaries + income_from_house_property + income_from_other_sources`
- `income_chargeable_salaries = total_gross_salary - total_exempt_allowances - standard_deduction - professional_tax`
- `total_chapter_via` policy: three-path recovery (extracted exact match
  vs GTI-taxable gap, extracted-sum-only, approximate)
- `total_taxable_income = gross_total_income - total_chapter_via`
- `total_exempt_allowances = gross - chargeable - std_ded - prof_tax`
  (with fallback to `hra_exemption` as an approximation)
- `cess = net_tax_payable - tax_on_total_income + rebate - surcharge`
- Back-calculation: `tax_on_total_income` and `cess` from `net_tax_payable`
  assuming 4% cess rate

Format checks: PAN (`^[A-Z]{5}\d{4}[A-Z]$`), TAN (`^[A-Z]{4}\d{5}[A-Z]$`),
Assessment Year (`^\d{4}-\d{2}$`).

### 6. `check_review` — Decision
Routes to `review_form16` if the validator flagged any field (format
error, unrecoverable missing, arithmetic mismatch).

### 7. `review_form16` — Quick Form (Human Task)
Reviewer sees the extracted values + flagged fields, picks one of three
decisions: `approve`, `approve_with_corrections`, `reject`. Writes a
`comments` field.

### 8. Review-path email chain
`build_review_email_payload` → `compose_review_email_content`
(Content Generation, Gemini) → `prepare_review_email` → `send_email_review`
→ `end_review_sent`. Red/amber/green header per decision.

### 9. `check_eligibility` — Decision
`gross_total_income <= 5,000,000` → continue to ITR-1 processing.
Otherwise → `generate_ca_notice` with `income_above_50L` reason.

### 10. `ask_supplements` — Quick Form (Human Task)
Taxpayer answers 5 Y/N eligibility questions + 7 numeric supplement fields:
- Capital gains (Y/N) — short/long term from securities or property
- Business income (Y/N) — freelance, consulting, business
- Multiple properties (Y/N)
- Foreign assets (Y/N) — foreign bank accounts or assets
- Director / unlisted shares (Y/N)
- Additional 80C, 80CCD-1B, 80D (parents), 80G, 80TTA (numeric)
- Other (amount + description)

### 11. `merge_deductions` — Script
Enforces statutory caps from the rules JSON:
- **80C**: Rs 1,50,000
- **80CCD-1B**: Rs 50,000
- **80TTA**: Rs 10,000

Preserves Form 16's original `total_chapter_via` (which can include
untracked 80 sections like 80E) as the base, ADDS accepted supplements on
top. Transparently logs any excess over caps.

### 12. `check_itr1_signals` — Decision
Routes to CA notice if any of the 5 Y/N answers is true.

### 13. `compute_tax` — Script
Pure JavaScript tax calculator. Reads AY 2026-27 slabs, cess rate, 87A
rebate limits from `knowledge/rules/itr_rules_ay2026_27.json`. Computes
under both Old and New regimes.

Implements:
- Slab-based progressive taxation
- Standard deduction: Rs 50,000 (Old), Rs 75,000 (New)
- 87A rebate with marginal relief on both regimes
- Surcharge with marginal relief at the Rs 50L, Rs 1Cr, Rs 2Cr, Rs 5Cr
  thresholds
- Section 288B rounding: total tax rounded to nearest Rs 10
- Section 24(b) home-loan-interest loss: allowed in Old, disallowed in New

Output includes side-by-side `old` and `new` objects plus `better` and
`rupee_delta`.

### 14. `generate_worksheet` — Script
Builds a Markdown worksheet with:
- Recommendation + rupee savings
- Part A: General info (PII-masked identifiers)
- Part B: Gross total income (with provenance tags)
- Part C: Deductions and taxable total income
- Part D: Tax computation (with refund/payable derivation)
- Regime comparison table (both regimes side by side)
- Flagged-fields warning section (if any)
- Provenance key
- Disclaimer

### 15. Eligible-path email chain
`build_email_payload_eligible` → `compose_email_content_eligible`
(Content Generation, Gemini) → `prepare_email` → `send_email` →
`end_worksheet`. Blue-header styled HTML email.

### 16. `generate_ca_notice` — Script
Produces specific-reason CA referral notice. Reads income + 5 Y/N
questionnaire flags. Can trigger multiple reasons simultaneously (e.g.
high income + capital gains).

Reason catalogue:
- `income_above_50L` → ITR-2 + Schedule AL disclosure
- `capital_gains` → ITR-2, sections 54, 54F, 112A
- `business_or_profession_income` → ITR-3 (or ITR-4 presumptive)
- `multiple_house_properties` → ITR-2
- `foreign_assets_or_income` → ITR-2 + Schedule FA
- `director_or_unlisted_shares` → ITR-2

### 17. Ineligible-path email chain
`build_email_payload_ineligible` → `compose_email_content_ineligible`
(Content Generation, Gemini) → `prepare_email_ineligible` →
`send_email_ineligible` → `end_ca_notice`. Red-header styled HTML email
with Form 16 summary table for the CA.

### 18. Error handling on every Gmail node
- Retry: 3 attempts, 1s initial delay, exponential backoff, 30s max duration
- Time limit: 90 seconds
- Error-output edge → shared `log_email_failure` (or
  `log_email_failure_review` on the review path) → `end_email_failed`

---

## Rules JSON schema (`itr_rules_ay2026_27.json`)

```json
{
  "assessment_year": "2026-27",
  "regimes": {
    "old": {
      "standard_deduction": 50000,
      "slabs": [...],
      "rebate_87a": { "limit": 500000, "max_rebate": 12500 },
      "surcharge_thresholds": [...]
    },
    "new": {
      "standard_deduction": 75000,
      "slabs": [...],
      "rebate_87a": { "limit": 700000, "max_rebate": 25000, "marginal_relief": true },
      "surcharge_thresholds": [...]
    }
  },
  "cess_rate": 0.04,
  "section_288b_rounding": 10,
  "deduction_caps": {
    "80C": 150000,
    "80CCD_1B": 50000,
    "80TTA": 10000
  }
}
```

No tax rate is baked into any Script — everything flows from this JSON.

---

## Evaluation suite

5 personas × 3 evaluators per data point:
1. **Exact Match** — asserts the 17 output fields on the terminal End node
2. **LLM Judge Evaluator** — semantic quality of the delivered email
3. **LLM Judge Trajectory** — node execution order correctness

See `knowledge/personas/eval-results-2026-11-22.md` for the full run.

---

## Studio Web Script node quirks encountered

1. **TypeScript strict mode** flags property access on `|| {}` fallbacks
   ("Property X does not exist on type '{}'"). Resolved by using
   `Reflect.get(obj, 'key')` throughout, which returns `any` without
   changing runtime behaviour.
2. **JSDoc `@type` inline casts** are not reliably honoured. The
   before-declaration JSDoc pattern (`/** @type {any} */` on its own line
   then `const x = ...`) works for simple cases but can regress; `Reflect.get`
   is more reliable.
3. **Content Generation chip templates** need null-safe forms to clear the
   "possibly null" warning on cross-node references. Two equivalent forms:
   - `{{ $vars.X.output ? Reflect.get($vars.X.output, 'key') : '' }}`
   - `{{ ($vars.X.output && Reflect.get($vars.X.output, 'key')) || '' }}`
4. **Gmail node timeout vs error handles**: Enabling "Error handling" gives
   you a proper `error` output handle. The `timeout` handle fires only on
   time-limit expiration, not general delivery failures. Wire failure edges
   from `error`, not `timeout`.
5. **Autonomous Agent string inputs** do not auto-inject into the LLM
   conversation — they route into tool calls. For LLM composition that
   consumes a structured payload, use Content Generation (which supports
   chip-based template interpolation), not Autonomous Agent.

---

## Build chronology

See [`BUILD_LOG.md`](../BUILD_LOG.md) for the full day-by-day journal.

High-level phases:
1. Feasibility, requirements spec, taxonomy design
2. Form 16 extraction (Autonomous Agent + Analyze Files)
3. Validator with provenance tagging
4. Tax calculator with both regimes
5. Email composition (first attempt with Autonomous Agent, then swapped to
   Content Generation)
6. Human-in-the-loop Quick Forms
7. CA notice branch with specific reasons
8. 5-persona evaluation suite
9. Error handling + fallback terminals
10. Review-path completion (email on all branches)
11. PII masking review
12. Linter warning cleanup (Reflect.get migration)
13. Package scrub + repo build

---

## Future work (post-contest)

Honest roadmap of what would make this production-ready:
- **Form 16 extraction failure handling** — `onError` edge on the Agent
  with retry + human escalation
- **Correction loop on `approve_with_corrections`** — feed reviewer's
  corrected validated record back into `compute_tax`
- **Persistence to Storage Bucket** — attach the worksheet PDF to the email
  and archive to a bucket for the taxpayer's records
- **Action Center team routing** — dedicated reviewer queue for
  `review_form16` instead of taxpayer self-review
- **AIS reconciliation** — pull the taxpayer's AIS from incometax.gov.in
  and cross-check TDS, interest, dividend, securities transactions
- **Additional terminals**: `onError` edge on Content Generation (if the
  LLM returns malformed JSON, fall back to a template email); schema
  validation on the LLM output before `prepare_email`
- **Multi-year support** — load rules JSON by AY; currently hardcoded to
  AY 2026-27
