// @ts-nocheck
// ============================================================================
// ITR Pathfinder — generate_worksheet Script node body
// ============================================================================
// Produces the ITR-1 preparation worksheet as Markdown, in ITR-1 field order,
// with provenance tags on every numeric value, regime comparison, and
// disclaimer. Returns { markdown, filename, employee, better_regime,
// refund_or_payable } for downstream email/bucket-write nodes.
//
// Reads:
//   $vars.validate.output.validated.*   (28 per-field {value, provenance, ...})
//   $vars.validate.output.summary       (overall counts + flags)
//   $vars.compute_tax.output            ({old, new, better, rupee_delta, ...})
//
// Place as a Script node after `compute_tax`.
// ============================================================================

/** @type {any} */
const v = $vars.validate.output.validated;
/** @type {any} */
const s = $vars.validate.output.summary;
/** @type {any} */
const t = $vars.compute_tax.output;

// --- Formatting helpers -----------------------------------------------------
/** Indian comma grouping: 1,23,45,678 (not 12,345,678). */
function fmtINR(n) {
  if (n === null || n === undefined) return '-';
  if (n === 0) return '0';
  const neg = n < 0;
  const abs = Math.abs(Math.round(n));
  const str = String(abs);
  if (str.length <= 3) return (neg ? '-' : '') + str;
  const last3 = str.slice(-3);
  const rest = str.slice(0, -3);
  // Group `rest` in pairs from the right
  const groups = [];
  let r = rest;
  while (r.length > 2) {
    groups.unshift(r.slice(-2));
    r = r.slice(0, -2);
  }
  if (r.length > 0) groups.unshift(r);
  const formatted = groups.join(',') + ',' + last3;
  return (neg ? '-' : '') + formatted;
}

function provTag(field) {
  if (!field) return 'missing';
  return field.provenance || 'missing';
}

// PII masking per R11.4 / R12.5 — show only the last 4 characters of PAN/TAN.
// PAN format: 5L+4N+1L (10 chars) → "XXXXXX" + last 4
// TAN format: 4L+5N+1L (10 chars) → "XXXXXX" + last 4
function maskIdentifier(s) {
  if (!s || typeof s !== 'string') return s;
  if (s.length <= 4) return s;
  return 'X'.repeat(s.length - 4) + s.slice(-4);
}

function maskedStrRow(label, field) {
  const val = field && field.value ? maskIdentifier(field.value) : '-';
  const tag = provTag(field);
  return '| ' + label + ' | ' + val + ' | ' + tag + ' |';
}

function provRow(label, field, formatter = fmtINR) {
  const val = field && field.value !== null && field.value !== undefined ? field.value : null;
  const tag = provTag(field);
  const displayVal = (val === null) ? '-' : (typeof formatter === 'function' ? formatter(val) : val);
  return '| ' + label + ' | ' + displayVal + ' | ' + tag + ' |';
}

function strRow(label, field) {
  const val = field && field.value ? field.value : '-';
  const tag = provTag(field);
  return '| ' + label + ' | ' + val + ' | ' + tag + ' |';
}

// --- Filename (PII-light: employee initials + AY only) ----------------------
function initials(name) {
  if (!name) return 'UNKNOWN';
  const parts = name.trim().split(/\s+/);
  let out = '';
  for (let i = 0; i < parts.length && out.length < 6; i++) {
    out += parts[i].slice(0, 2).toUpperCase();
  }
  return out;
}

const employeeName = (v.employee_name && v.employee_name.value) || 'Unknown';
const assessmentYear = (v.assessment_year && v.assessment_year.value) || 'UNKNOWN';
const filename = 'ITR1_' + initials(employeeName) + '_AY' + assessmentYear.replace('-', '') + '.md';

// --- Build the markdown -----------------------------------------------------
const lines = [];

// Header
lines.push('# ITR-1 Preparation Worksheet');
lines.push('');
lines.push('**Employee:** ' + employeeName);
lines.push('**Assessment Year:** ' + assessmentYear);
lines.push('**Period:** ' + ((v.period && v.period.value) || '-'));
lines.push('**Generated:** ' + new Date().toISOString());
lines.push('');
lines.push('> ⚠ This is a preparation worksheet, **not** a filed return. File and e-verify yourself on incometax.gov.in within 30 days. Figures are sourced from Form 16 only — no AIS cross-check was performed.');
lines.push('');

// Recommendation
lines.push('## Recommendation');
lines.push('');
const betterRegime = (t.better || 'unknown').toUpperCase();
const oldTax = (t.old && t.old.total_tax) || 0;
const newTax = (t.new && t.new.total_tax) || 0;
lines.push('**File under: ' + betterRegime + ' regime**');
lines.push('');
lines.push('- Tax under old regime: Rs ' + fmtINR(oldTax));
lines.push('- Tax under new regime: Rs ' + fmtINR(newTax));
lines.push('- Savings by choosing ' + (t.better || '-') + ' regime: Rs ' + fmtINR(t.rupee_delta || 0));
lines.push('');

// Part A — General Info
lines.push('## Part A — General Information');
lines.push('');
lines.push('| Field | Value | Source |');
lines.push('|---|---|---|');
lines.push(strRow('Employee name', v.employee_name));
lines.push(maskedStrRow('Employee PAN (last 4)', v.employee_pan));
lines.push(strRow('Employer name', v.employer_name));
lines.push(maskedStrRow('Employer PAN (last 4)', v.employer_pan));
lines.push(maskedStrRow('Employer TAN (last 4)', v.employer_tan));
lines.push(strRow('Assessment year', v.assessment_year));
lines.push(strRow('Period', v.period));
lines.push('');
lines.push('> 🔒 PAN and TAN identifiers are masked (last 4 characters only) in this worksheet per data-handling policy. The full values remain in the Form 16 you uploaded.');
lines.push('');

// Part B — Gross Total Income (per the regime the user is being advised to file under)
lines.push('## Part B — Gross Total Income (Old Regime computation)');
lines.push('');
lines.push('| Field | Amount (Rs) | Source |');
lines.push('|---|---|---|');
lines.push(provRow('Gross salary', v.total_gross_salary));
lines.push(provRow('HRA exemption', v.hra_exemption));
lines.push(provRow('Total exempt allowances (incl. HRA)', v.total_exempt_allowances));
lines.push(provRow('Standard deduction', v.standard_deduction));
lines.push(provRow('Professional tax', v.professional_tax));
lines.push(provRow('Income chargeable under salaries', v.income_chargeable_salaries));
lines.push(provRow('Income from house property', v.income_from_house_property));
lines.push(provRow('Income from other sources', v.income_from_other_sources));
lines.push(provRow('Gross total income', v.gross_total_income));
lines.push('');

// Part C — Deductions
lines.push('## Part C — Deductions and Taxable Total Income');
lines.push('');
lines.push('| Section | Amount (Rs) | Source |');
lines.push('|---|---|---|');
lines.push(provRow('80C (life insurance, PPF, ELSS, etc.)', v.deduction_80c));
lines.push(provRow('80D (medical insurance)', v.deduction_80d));
lines.push(provRow('80CCD(1B) (NPS additional)', v.deduction_80ccd1b));
lines.push(provRow('80CCD(2) (employer NPS)', v.deduction_80ccd2));
lines.push(provRow('Total Chapter VI-A deductions', v.total_chapter_via));
lines.push(provRow('**Total taxable income**', v.total_taxable_income));
lines.push('');

// Part D — Tax Computation
lines.push('## Part D — Tax Computation');
lines.push('');
lines.push('| Item | Amount (Rs) | Source |');
lines.push('|---|---|---|');
lines.push(provRow('Tax on total income (per Form 16)', v.tax_on_total_income));
lines.push(provRow('Rebate under section 87A', v.rebate_87a));
lines.push(provRow('Surcharge', v.surcharge));
lines.push(provRow('Health and Education Cess (4%)', v.cess));
lines.push(provRow('**Net tax payable (per Form 16)**', v.net_tax_payable));
lines.push(provRow('TDS deducted', v.tds));

const tdsVal = (v.tds && v.tds.value) || 0;
const netTax = (v.net_tax_payable && v.net_tax_payable.value) || 0;
const refundOrPayable = tdsVal - netTax;
const refundLabel = refundOrPayable > 0 ? '**Refund due**' : (refundOrPayable < 0 ? '**Tax payable now**' : '**Settled (no refund, no payable)**');
lines.push('| ' + refundLabel + ' | Rs ' + fmtINR(Math.abs(refundOrPayable)) + ' | derived_arithmetic |');
lines.push('');

// Regime Comparison
lines.push('## Regime Comparison (computed by ITR Pathfinder, AY ' + assessmentYear + ' rules)');
lines.push('');
lines.push('| Metric | Old Regime (Rs) | New Regime (Rs) |');
lines.push('|---|---|---|');
if (t.old && t.new) {
  lines.push('| Chargeable salary | ' + fmtINR(t.old.chargeable) + ' | ' + fmtINR(t.new.chargeable) + ' |');
  lines.push('| Gross total income | ' + fmtINR(t.old.gti) + ' | ' + fmtINR(t.new.gti) + ' |');
  lines.push('| Taxable income | ' + fmtINR(t.old.taxable_income) + ' | ' + fmtINR(t.new.taxable_income) + ' |');
  lines.push('| Slab tax | ' + fmtINR(t.old.slab_tax) + ' | ' + fmtINR(t.new.slab_tax) + ' |');
  lines.push('| 87A rebate | ' + fmtINR(t.old.rebate_87a) + ' | ' + fmtINR(t.new.rebate_87a) + ' |');
  lines.push('| Surcharge | ' + fmtINR(t.old.surcharge) + ' | ' + fmtINR(t.new.surcharge) + ' |');
  lines.push('| Cess | ' + fmtINR(t.old.cess) + ' | ' + fmtINR(t.new.cess) + ' |');
  lines.push('| **Total tax (rounded Rs 10 per sec 288B)** | **' + fmtINR(t.old.total_tax) + '** | **' + fmtINR(t.new.total_tax) + '** |');
}
lines.push('');
lines.push('> Better option: **' + betterRegime + '** regime (lower by Rs ' + fmtINR(t.rupee_delta || 0) + ').');
lines.push('');

// Flagged fields warning
if (s.needs_review_count > 0) {
  lines.push('## ⚠ Fields flagged for your review');
  lines.push('');
  lines.push('The following fields were approximated or recovered during processing. Please double-check them against your original Form 16 before filing:');
  lines.push('');
  const flagged = s.needs_review_fields || [];
  for (let i = 0; i < flagged.length; i++) {
    lines.push('- `' + flagged[i] + '`');
  }
  lines.push('');
}

// Provenance key
lines.push('## Provenance key');
lines.push('');
lines.push('Every numeric value in this worksheet is tagged with where it came from. Use this to decide which values to re-verify against your Form 16 before filing.');
lines.push('');
lines.push('| Tag | Meaning |');
lines.push('|---|---|');
lines.push('| `extracted` | Read directly from your Form 16 PDF by the automation. |');
lines.push('| `derived_arithmetic` | Computed exactly from other extracted fields (no approximation). |');
lines.push('| `derived_approximate` | Computed with an assumption or from approximate inputs — verify. |');
lines.push('| `assumed_zero` | Field was null on Form 16; interpreted as 0 (category absent). |');
lines.push('| `missing` | Field could not be extracted — human review was required. |');
lines.push('');

// Disclaimer
lines.push('## Disclaimer');
lines.push('');
lines.push('This worksheet is a decision-support artifact prepared by the ITR Pathfinder automation. It is **not** professional tax advice.');
lines.push('');
lines.push('Before filing:');
lines.push('');
lines.push('1. Verify every value against your original Form 16.');
lines.push('2. Reconcile with your AIS on incometax.gov.in (TDS, interest, dividend, securities transactions).');
lines.push('3. Confirm your regime choice (new regime is default from AY 2024-25; old regime opt-in requires Form 10-IEA).');
lines.push('4. File your return on incometax.gov.in and e-verify within 30 days.');
lines.push('5. Retain original Form 16 for at least 6 years.');
lines.push('');

// Audit footer
lines.push('---');
lines.push('');
lines.push('**Audit metadata**');
lines.push('');
lines.push('- Rules version: ' + (t.rules_version || 'unknown'));
lines.push('- Validator provenance summary: ' + (s.by_provenance ? JSON.stringify(s.by_provenance) : '-'));
lines.push('- Fields flagged for review: ' + (s.needs_review_count || 0));
lines.push('- `ready_for_downstream`: ' + (s.ready_for_downstream === true ? 'true' : 'false'));
lines.push('');

const markdown = lines.join('\n');

return {
  filename: filename,
  markdown: markdown,
  employee: employeeName,
  // PII-masked identifiers for audit record / downstream nodes (R11.4, R12.5)
  employee_pan_masked: maskIdentifier(v.employee_pan && v.employee_pan.value),
  employer_pan_masked: maskIdentifier(v.employer_pan && v.employer_pan.value),
  employer_tan_masked: maskIdentifier(v.employer_tan && v.employer_tan.value),
  assessment_year: assessmentYear,
  better_regime: t.better || null,
  rupee_delta: t.rupee_delta || 0,
  refund_or_payable: refundOrPayable,
  refund_or_payable_label: refundLabel.replace(/\*\*/g, ''),
  flagged_field_count: s.needs_review_count || 0,
  needs_review_fields: s.needs_review_fields || []
};
