// ============================================================================
// ITR Pathfinder — Form 16 extraction validator
// ============================================================================
// Reads the Agent node's JSON output, applies format checks, arithmetic
// recovery, and provenance tagging. Routes anything unresolvable to the
// Human validation task via the `summary.needs_review_fields` list.
//
// Place as a `core.action.script` node after the Agent in the Flow. Access
// the result as $vars.<thisNodeId>.output.validated / .summary
//
// Input: $vars.<AGENT_NODE_ID>.output.content (JSON string with 28 keys)
// Output: { validated: {<field>: {value, provenance, confidence, needs_review, note}}, summary }
//
// Provenance values:
//   extracted            — agent read it from the document
//   derived_arithmetic   — computed from other extracted fields, exact
//   derived_approximate  — computed with assumptions or from approximate inputs
//   assumed_zero         — null coerced to 0 (category not present on doc)
//   missing              — null, no recovery possible, needs human review
// ============================================================================

// CONFIG — matches the Agent node id in form16-intake.flow.
const AGENT_NODE_ID = 'extract_form16';

// --- 1. Parse agent output ---------------------------------------------------
/** @type {any} */
let raw;
try {
  const agentOutput = $vars[AGENT_NODE_ID].output;
  const content = typeof agentOutput === 'string' ? agentOutput : (agentOutput && agentOutput.content);
  raw = typeof content === 'string' ? JSON.parse(content) : content;
} catch (e) {
  return {
    validated: null,
    summary: { ready_for_downstream: false, parse_error: String(e) },
    error: { code: 'PARSE_FAILED', message: 'Agent output is not valid JSON', detail: String(e) }
  };
}
if (!raw || typeof raw !== 'object') {
  return {
    validated: null,
    summary: { ready_for_downstream: false, parse_error: 'empty agent output' },
    error: { code: 'EMPTY_AGENT_OUTPUT', message: 'Agent returned no object' }
  };
}

// --- 2. Schema ---------------------------------------------------------------
const STRING_FIELDS = [
  'employer_name', 'employer_tan', 'employer_pan',
  'employee_name', 'employee_pan',
  'assessment_year', 'period'
];
const NUMBER_FIELDS = [
  'total_gross_salary', 'hra_exemption', 'total_exempt_allowances',
  'standard_deduction', 'professional_tax', 'income_chargeable_salaries',
  'income_from_house_property', 'income_from_other_sources', 'gross_total_income',
  'deduction_80c', 'deduction_80d', 'deduction_80ccd1b', 'deduction_80ccd2',
  'total_chapter_via',
  'total_taxable_income', 'tax_on_total_income',
  'rebate_87a', 'surcharge', 'cess',
  'net_tax_payable', 'tds'
];
const ALL_FIELDS = STRING_FIELDS.concat(NUMBER_FIELDS);

// --- 3. Helpers --------------------------------------------------------------
/** @type {Record<string, any>} */
const validated = {};
/** @type {Array<{field: string, reason: string}>} */
const reviewFlags = [];
/** @type {string[]} */
const issues = [];

function dropReviewFlag(key) {
  for (let j = reviewFlags.length - 1; j >= 0; j--) {
    if (reviewFlags[j].field === key) reviewFlags.splice(j, 1);
  }
}

/**
 * @param {string} key
 * @param {any} value
 * @param {string} provenance
 * @param {{confidence?: number, needs_review?: boolean, reason?: string, note?: string}} [opts]
 */
function setField(key, value, provenance, opts = {}) {
  /** @type {Record<string, number>} */
  const confidenceMap = {
    extracted: 0.9,
    derived_arithmetic: 1.0,
    derived_approximate: 0.6,
    assumed_zero: 0.8,
    missing: 0.0
  };
  // Idempotent re-set: clear any stale review flag for this key before deciding
  // whether to re-add one. This prevents duplicate entries when a field starts
  // as 'missing' (flagged) and is later recovered (flag may or may not reapply).
  dropReviewFlag(key);
  validated[key] = {
    value: value,
    provenance: provenance,
    confidence: opts.confidence != null ? opts.confidence : confidenceMap[provenance],
    needs_review: !!opts.needs_review,
    note: opts.note || null
  };
  if (opts.needs_review) {
    reviewFlags.push({ field: key, reason: opts.reason || opts.note || 'low_confidence' });
  }
}
function v(k) { return validated[k] ? validated[k].value : null; }
function prov(k) { return validated[k] ? validated[k].provenance : null; }
function isApprox(k) {
  return validated[k] && (validated[k].provenance === 'derived_approximate' || validated[k].needs_review);
}
function present(...keys) {
  for (let i = 0; i < keys.length; i++) {
    if (!validated[keys[i]] || validated[keys[i]].value === null) return false;
  }
  return true;
}
function addReviewFlag(key, reason) {
  // Only add if not already flagged (avoids duplicates from format + recovery paths).
  for (let i = 0; i < reviewFlags.length; i++) {
    if (reviewFlags[i].field === key) return;
  }
  reviewFlags.push({ field: key, reason: reason });
}

// --- 4. Carry forward extracted values ---------------------------------------
for (let i = 0; i < ALL_FIELDS.length; i++) {
  const k = ALL_FIELDS[i];
  const val = raw[k];
  if (val === null || val === undefined || val === '') {
    setField(k, null, 'missing', { needs_review: true, reason: 'agent_missing', note: 'Agent did not extract this field' });
  } else {
    setField(k, val, 'extracted');
  }
}

// --- 5. Format checks on identifiers -----------------------------------------
const panRe = /^[A-Z]{5}\d{4}[A-Z]$/;
const tanRe = /^[A-Z]{4}\d{5}[A-Z]$/;
const ayRe = /^\d{4}-\d{2}$/;

function checkFormat(key, re, label) {
  const val = v(key);
  if (val && !re.test(val)) {
    validated[key].needs_review = true;
    validated[key].note = (validated[key].note ? validated[key].note + '; ' : '') + label + ' format invalid: ' + val;
    addReviewFlag(key, 'format_invalid');
    issues.push(key + ': ' + label + ' format invalid (' + val + ')');
  }
}
checkFormat('employer_pan', panRe, 'PAN');
checkFormat('employee_pan', panRe, 'PAN');
checkFormat('employer_tan', tanRe, 'TAN');
checkFormat('assessment_year', ayRe, 'Assessment Year');

// --- 5b. Cross-check: when total_chapter_via is extracted and equals the sum
//     of non-null deductions, any null deduction is genuinely 0 (not missing).
//     Covers new regime (80C/80D/80CCD1B absent, only 80CCD2 present) and
//     old regime where the agent captured the total but missed empty sections.
if (present('total_chapter_via')) {
  const d80c = v('deduction_80c');
  const d80d = v('deduction_80d');
  const d80ccd1b = v('deduction_80ccd1b');
  const d80ccd2 = v('deduction_80ccd2');
  const knownSum = (d80c || 0) + (d80d || 0) + (d80ccd1b || 0) + (d80ccd2 || 0);
  if (Math.abs(v('total_chapter_via') - knownSum) < 1) {
    const deductionFields = ['deduction_80c', 'deduction_80d', 'deduction_80ccd1b', 'deduction_80ccd2'];
    for (let i = 0; i < deductionFields.length; i++) {
      const f = deductionFields[i];
      if (!present(f)) {
        setField(f, 0, 'assumed_zero', {
          note: 'Total Chapter VI-A matches sum of extracted deductions; this null represents an absent section'
        });
      }
    }
  }
}

// --- 6. Arithmetic recoveries ------------------------------------------------

// 6a. gross_total_income = chargeable + house_property + other_sources
if (!present('gross_total_income') &&
    present('income_chargeable_salaries', 'income_from_house_property', 'income_from_other_sources')) {
  const gti = v('income_chargeable_salaries') + v('income_from_house_property') + v('income_from_other_sources');
  setField('gross_total_income', gti, 'derived_arithmetic', {
    note: 'Derived: chargeable + house_property + other_sources'
  });
}

// 6b. income_chargeable_salaries = gross - exempt - std_ded - prof_tax
if (!present('income_chargeable_salaries') &&
    present('total_gross_salary', 'total_exempt_allowances', 'standard_deduction', 'professional_tax')) {
  const chargeable = v('total_gross_salary') - v('total_exempt_allowances') - v('standard_deduction') - v('professional_tax');
  setField('income_chargeable_salaries', chargeable, 'derived_arithmetic', {
    note: 'Derived: gross - exempt - std_ded - prof_tax'
  });
}

// 6c. total_chapter_via — policy:
//   - If GTI and taxable are both known, the GTI-taxable gap is authoritative
//     (works for both regimes, handles partial-null deduction lines in new regime).
//     * If gap == sum of extracted deductions: derived_arithmetic, no flag.
//     * If gap != sum of extracted deductions: use the gap, FLAG as approximate
//       because untracked 80 sections (or null-extracted ones) exist.
//   - If GTI or taxable missing and ALL FOUR tracked deductions were extracted:
//     fall back to sum-of-4 but FLAG — untracked 80E/80G/80TTA/etc. may be present.
//   - Otherwise (partial nulls, no cross-check): leave missing, route to human review.
if (!present('total_chapter_via')) {
  const d80c = v('deduction_80c');
  const d80d = v('deduction_80d');
  const d80ccd1b = v('deduction_80ccd1b');
  const d80ccd2 = v('deduction_80ccd2');
  const extractedSum = (d80c || 0) + (d80d || 0) + (d80ccd1b || 0) + (d80ccd2 || 0);
  const allFourKnown = d80c != null && d80d != null && d80ccd1b != null && d80ccd2 != null;

  if (present('gross_total_income', 'total_taxable_income')) {
    const gap = v('gross_total_income') - v('total_taxable_income');
    if (Math.abs(gap - extractedSum) < 1) {
      setField('total_chapter_via', gap, 'derived_arithmetic', {
        note: allFourKnown
          ? 'GTI - taxable matches sum of 4 tracked deductions'
          : 'GTI - taxable matches sum of extracted deductions (others null — typical for new regime)'
      });
    } else {
      setField('total_chapter_via', gap, 'derived_approximate', {
        needs_review: true,
        reason: 'untracked_deductions',
        note: 'Derived as GTI - taxable = ' + gap + '; exceeds sum of extracted deductions (' + extractedSum + ') by ' + (gap - extractedSum) + ' — untracked or null-extracted 80 sections present'
      });
    }
  } else if (allFourKnown) {
    setField('total_chapter_via', extractedSum, 'derived_approximate', {
      needs_review: true,
      reason: 'incomplete_vi_a_sum',
      note: 'Sum of 4 tracked deductions only; no GTI/taxable cross-check — untracked 80 sections may be missing'
    });
  }
  // else: insufficient info to derive; stays missing, will be flagged in summary.
}

// 6d. total_taxable_income = gross_total_income - total_chapter_via
//     Propagates approximation: if chapter_via is approximate, so is this.
if (!present('total_taxable_income') && present('gross_total_income', 'total_chapter_via')) {
  const taxable = v('gross_total_income') - v('total_chapter_via');
  if (isApprox('total_chapter_via')) {
    setField('total_taxable_income', taxable, 'derived_approximate', {
      needs_review: true,
      reason: 'upstream_approximate',
      note: 'Derived: GTI - Chapter VI-A total (Chapter VI-A is approximate; this value inherits uncertainty)'
    });
  } else {
    setField('total_taxable_income', taxable, 'derived_arithmetic', {
      note: 'Derived: GTI - Chapter VI-A total'
    });
  }
}

// 6e. total_exempt_allowances = gross - chargeable - std_ded - prof_tax
//     This is exact when all four inputs are known (works for both regimes;
//     in new regime derives to ≈0 since HRA/LTA/etc. aren't exempt there).
if (!present('total_exempt_allowances') &&
    present('total_gross_salary', 'income_chargeable_salaries', 'standard_deduction', 'professional_tax')) {
  const exempt = v('total_gross_salary') - v('income_chargeable_salaries') - v('standard_deduction') - v('professional_tax');
  if (exempt >= 0) {
    setField('total_exempt_allowances', exempt, 'derived_arithmetic', {
      note: 'Derived: gross - chargeable - std_ded - prof_tax'
    });
  }
}

// 6f. total_exempt_allowances ≈ hra_exemption (fallback when reverse math unavailable).
if (!present('total_exempt_allowances') && present('hra_exemption') && v('hra_exemption') > 0) {
  setField('total_exempt_allowances', v('hra_exemption'), 'derived_approximate', {
    needs_review: true,
    reason: 'assumed_hra_only_exemption',
    note: 'Assumed equal to HRA exemption (may miss other section-10 exemptions)'
  });
}

// --- 7. Tax computation recoveries -------------------------------------------

// 7a. cess = net - tax + rebate - surcharge (both tax and net known)
if (!present('cess') && present('tax_on_total_income', 'net_tax_payable')) {
  const cess = v('net_tax_payable') - v('tax_on_total_income') + (v('rebate_87a') || 0) - (v('surcharge') || 0);
  if (cess >= 0) {
    setField('cess', cess, 'derived_arithmetic', {
      note: 'Derived: net - tax + rebate - surcharge'
    });
  }
}

// 7b. tax = net - cess + rebate - surcharge (both net and cess known)
if (!present('tax_on_total_income') && present('net_tax_payable', 'cess')) {
  const tax = v('net_tax_payable') - v('cess') + (v('rebate_87a') || 0) - (v('surcharge') || 0);
  if (tax > 0) {
    setField('tax_on_total_income', tax, 'derived_arithmetic', {
      note: 'Derived: net - cess + rebate - surcharge'
    });
  }
}

// 7c. net_tax_payable ≈ tds (common case: TDS matches net; small refund/balance otherwise)
if (!present('net_tax_payable') && present('tds')) {
  setField('net_tax_payable', v('tds'), 'derived_approximate', {
    needs_review: true,
    reason: 'assumed_net_equals_tds',
    note: 'Assumed net_tax_payable = TDS (' + v('tds') + '); differs if refund or balance due'
  });
}

// 7d. If both tax and cess missing but we have net_tax_payable, back-calculate (cess ≈ 4%)
if (!present('tax_on_total_income') && !present('cess') && present('net_tax_payable')) {
  const net = v('net_tax_payable');
  const surch = v('surcharge') || 0;
  const reb = v('rebate_87a') || 0;
  // net = tax + surcharge + cess - rebate; cess = 0.04 * (tax + surcharge)
  // So (net + rebate) = 1.04 * (tax + surcharge)
  const totalBeforeCess = Math.round((net + reb) / 1.04);
  const tax = totalBeforeCess - surch;
  const cess = net + reb - totalBeforeCess;
  if (tax > 0 && cess >= 0 && cess < totalBeforeCess * 0.05) {
    setField('tax_on_total_income', tax, 'derived_approximate', {
      needs_review: true,
      reason: 'back_calc_tax',
      note: 'Back-calculated from net / 1.04 (assumes only 4% cess)'
    });
    setField('cess', cess, 'derived_approximate', {
      needs_review: true,
      reason: 'back_calc_cess',
      note: 'Back-calculated as net - (tax + surcharge)'
    });
  }
}

// --- 8. Null → 0 coercion for fields where null semantically means "0" ------
const NULL_IS_ZERO = [
  'rebate_87a', 'surcharge',
  'deduction_80ccd1b', 'deduction_80ccd2',
  'income_from_house_property', 'income_from_other_sources',
  'hra_exemption'
];
for (let i = 0; i < NULL_IS_ZERO.length; i++) {
  const k = NULL_IS_ZERO[i];
  if (validated[k] && validated[k].value === null) {
    validated[k].value = 0;
    validated[k].provenance = 'assumed_zero';
    validated[k].confidence = 0.8;
    validated[k].needs_review = false;
    validated[k].note = 'Null interpreted as 0 (no such category on Form 16)';
    dropReviewFlag(k);
  }
}

// --- 9. Arithmetic consistency warnings (non-blocking) -----------------------
if (present('gross_total_income', 'total_chapter_via', 'total_taxable_income')) {
  const expected = v('gross_total_income') - v('total_chapter_via');
  if (Math.abs(expected - v('total_taxable_income')) > 1) {
    issues.push('taxable_mismatch: GTI - VI-A = ' + expected + ', but taxable = ' + v('total_taxable_income'));
  }
}
if (present('total_gross_salary', 'total_exempt_allowances', 'standard_deduction', 'professional_tax', 'income_chargeable_salaries')) {
  const expected = v('total_gross_salary') - v('total_exempt_allowances') - v('standard_deduction') - v('professional_tax');
  if (Math.abs(expected - v('income_chargeable_salaries')) > 1) {
    issues.push('chargeable_mismatch: gross - exempt - std - prof = ' + expected + ', but chargeable = ' + v('income_chargeable_salaries'));
  }
}
if (present('tax_on_total_income', 'cess', 'net_tax_payable')) {
  const reb = v('rebate_87a') || 0;
  const surch = v('surcharge') || 0;
  const expected = v('tax_on_total_income') + surch + v('cess') - reb;
  if (Math.abs(expected - v('net_tax_payable')) > 1) {
    issues.push('net_mismatch: tax + surcharge + cess - rebate = ' + expected + ', but net = ' + v('net_tax_payable'));
  }
}

// --- 10. Summary -------------------------------------------------------------
/** @type {Record<string, number>} */
const countByProvenance = { extracted: 0, derived_arithmetic: 0, derived_approximate: 0, assumed_zero: 0, missing: 0 };
/** @type {string[]} */
const stillMissing = [];
for (let i = 0; i < ALL_FIELDS.length; i++) {
  const k = ALL_FIELDS[i];
  const p = validated[k].provenance;
  countByProvenance[p] = (countByProvenance[p] || 0) + 1;
  if (validated[k].value === null) stillMissing.push(k);
}

// Dedupe needs_review_fields defensively (should already be unique via setField idempotency).
/** @type {Record<string, boolean>} */
const seenFields = {};
/** @type {string[]} */
const uniqueReviewFields = [];
for (let i = 0; i < reviewFlags.length; i++) {
  const f = reviewFlags[i].field;
  if (!seenFields[f]) {
    seenFields[f] = true;
    uniqueReviewFields.push(f);
  }
}

const summary = {
  total_fields: ALL_FIELDS.length,
  by_provenance: countByProvenance,
  still_missing: stillMissing,
  needs_review_count: uniqueReviewFields.length,
  needs_review_fields: uniqueReviewFields,
  needs_review_detail: reviewFlags,
  validation_issues: issues,
  all_fields_resolved: stillMissing.length === 0,
  ready_for_downstream: stillMissing.length === 0 && uniqueReviewFields.length === 0
};

return { validated: validated, summary: summary };
