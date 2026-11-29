// @ts-nocheck
// ============================================================================
// ITR Pathfinder — generate_ca_notice (AY 2026-27)
// ============================================================================
// Terminal on the "not ITR-1 eligible" branch. Produces a user-facing notice
// with SPECIFIC reasons — reads both the income gate and the ITR-1 eligibility
// questionnaire flags from ask_supplements. Multiple reasons can trigger
// together (e.g. high income + capital gains).
//
// Returns: { reason, reasons_all[], reason_human, reasons_details[], income,
//            action_required, notice_markdown, employee, assessment_year }
// ============================================================================

const v = $vars.validate.output.validated;
// IMPORTANT: ask_supplements only runs on the ITR-1-signals path. When income
// is >= 50L, check_eligibility routes directly here and $vars.ask_supplements
// is undefined — guard against the .output throw before any email can fire.
// Reflect.get is used for the questionnaire reads so Studio Web's checker
// doesn't flag property access on the empty-object fallback.
const supp = ($vars.ask_supplements && $vars.ask_supplements.output) || {};

function maskIdentifier(s) {
  if (!s || typeof s !== 'string') return s;
  if (s.length <= 4) return s;
  return 'X'.repeat(s.length - 4) + s.slice(-4);
}

function fmtINR(n) {
  if (n === null || n === undefined) return '-';
  if (n === 0) return '0';
  const neg = n < 0;
  const abs = Math.abs(Math.round(n));
  const str = String(abs);
  if (str.length <= 3) return (neg ? '-' : '') + str;
  const last3 = str.slice(-3);
  const rest = str.slice(0, -3);
  const groups = [];
  let r = rest;
  while (r.length > 2) { groups.unshift(r.slice(-2)); r = r.slice(0, -2); }
  if (r.length > 0) groups.unshift(r);
  return (neg ? '-' : '') + groups.join(',') + ',' + last3;
}

const employeeName = (v.employee_name && v.employee_name.value) || 'Unknown';
const gti = (v.gross_total_income && v.gross_total_income.value) || 0;
const assessmentYear = (v.assessment_year && v.assessment_year.value) || 'UNKNOWN';

// Collect ALL applicable reasons (user may trigger more than one)
const reasons = [];

if (gti >= 5000000) {
  reasons.push({
    code: 'income_above_50L',
    label: 'Gross total income above ITR-1 cap',
    required_form: 'ITR-2',
    detail: 'Your gross total income (Rs ' + fmtINR(gti) + ') is at or above the Rs 50,00,000 threshold. ITR-1 is restricted to income up to Rs 50,00,000; above this, ITR-2 is required and Schedule AL (Assets and Liabilities) disclosure becomes mandatory.'
  });
}

if (Reflect.get(supp, 'has_capital_gains') === true) {
  reasons.push({
    code: 'capital_gains',
    label: 'Capital gains from securities or property',
    required_form: 'ITR-2',
    detail: 'You indicated that you sold shares, mutual funds, or property during FY 2025-26. Capital gains (short-term or long-term) cannot be reported in ITR-1 — ITR-2 is required to disclose each transaction and claim applicable exemptions under sections 54, 54F, 112A etc.'
  });
}

if (Reflect.get(supp, 'has_business_income') === true) {
  reasons.push({
    code: 'business_or_profession_income',
    label: 'Business, freelance, or professional income',
    required_form: 'ITR-3 (or ITR-4 under presumptive taxation)',
    detail: 'You indicated freelance, consulting, or business income in addition to salary. ITR-1 is strictly for salary-only earners. ITR-3 is required for actual business income reporting; ITR-4 may apply if you opt for presumptive taxation under section 44AD/44ADA.'
  });
}

if (Reflect.get(supp, 'has_multiple_properties') === true) {
  reasons.push({
    code: 'multiple_house_properties',
    label: 'More than one house property',
    required_form: 'ITR-2',
    detail: 'You indicated ownership of more than one house property. ITR-1 is restricted to one house property (self-occupied OR let-out). ITR-2 is required to report multiple properties with their individual rental income and interest deductions.'
  });
}

if (Reflect.get(supp, 'has_foreign_assets') === true) {
  reasons.push({
    code: 'foreign_assets_or_income',
    label: 'Foreign assets or foreign income',
    required_form: 'ITR-2',
    detail: 'You indicated foreign asset holdings or foreign-source income. ITR-1 does not include Schedule FA (Foreign Assets) disclosure, which is mandatory for taxpayers with any foreign asset exposure. ITR-2 is required.'
  });
}

if (Reflect.get(supp, 'is_director_or_unlisted') === true) {
  reasons.push({
    code: 'director_or_unlisted_shares',
    label: 'Director in a company or holder of unlisted equity shares',
    required_form: 'ITR-2',
    detail: 'You indicated being a company director at any time during FY 2025-26, or holding unlisted equity shares. Both disqualify ITR-1 — ITR-2 is required for Schedule AL disclosure and director-related reporting.'
  });
}

// Fallback if no specific reason triggered (defensive — shouldn't happen if
// the eligibility Decision correctly routes only when a flag is true)
if (reasons.length === 0) {
  reasons.push({
    code: 'unknown',
    label: 'Case does not match the simple ITR-1 profile',
    required_form: 'ITR-2 or consult a CA',
    detail: 'Your situation requires a different return form. A chartered accountant can assess the specifics and file the correct form for you.'
  });
}

// Build markdown notice
const lines = [];
lines.push('# ITR-1 Not Applicable — Consult a Tax Professional');
lines.push('');
lines.push('**Employee:** ' + employeeName);
lines.push('**Employee PAN:** ' + maskIdentifier(v.employee_pan && v.employee_pan.value));
lines.push('**Assessment Year:** ' + assessmentYear);
lines.push('**Generated:** ' + new Date().toISOString());
lines.push('');
lines.push('## Why ITR-1 doesn\'t apply to your situation');
lines.push('');

if (reasons.length === 1) {
  lines.push(reasons[0].detail);
  lines.push('');
  lines.push('**Required form:** ' + reasons[0].required_form);
} else {
  lines.push('Your situation triggers more than one condition that puts it outside ITR-1 scope:');
  lines.push('');
  for (let i = 0; i < reasons.length; i++) {
    const r = reasons[i];
    lines.push('### ' + (i + 1) + '. ' + r.label);
    lines.push('');
    lines.push(r.detail);
    lines.push('');
    lines.push('**Required form:** ' + r.required_form);
    lines.push('');
  }
}

lines.push('');
lines.push('## What to do next');
lines.push('');
lines.push('1. **Consult a Chartered Accountant.** Their fee is small compared to the risk of filing the wrong form or missing a deduction.');
lines.push('2. **Gather additional documents** your CA will likely need:');
lines.push('   - Form 16 (which you already uploaded)');
lines.push('   - Form 26AS and AIS from incometax.gov.in');
lines.push('   - Bank interest certificates and savings account statements');
lines.push('   - Broker statements for any shares, mutual funds, or property sold in FY 2025-26');
lines.push('   - Property registration and loan statements if you own more than one house');
lines.push('   - Foreign bank statements, foreign asset declarations if applicable');
lines.push('   - Business income records / professional invoices if applicable');
lines.push('   - PAN and Aadhaar details');
lines.push('3. **Do not self-file ITR-1** based on this flow\'s output — the recommendation is explicitly that ITR-1 does not apply.');
lines.push('');
lines.push('## What ITR Pathfinder read from your Form 16 (for your CA\'s reference)');
lines.push('');
lines.push('| Field | Value |');
lines.push('|---|---|');
lines.push('| Gross salary | Rs ' + fmtINR(v.total_gross_salary && v.total_gross_salary.value) + ' |');
lines.push('| Gross total income | Rs ' + fmtINR(gti) + ' |');
lines.push('| Chapter VI-A deductions | Rs ' + fmtINR(v.total_chapter_via && v.total_chapter_via.value) + ' |');
lines.push('| Total taxable income | Rs ' + fmtINR(v.total_taxable_income && v.total_taxable_income.value) + ' |');
lines.push('| Net tax payable (per Form 16) | Rs ' + fmtINR(v.net_tax_payable && v.net_tax_payable.value) + ' |');
lines.push('| TDS deducted | Rs ' + fmtINR(v.tds && v.tds.value) + ' |');
lines.push('');
lines.push('## Disclaimer');
lines.push('');
lines.push('This notice is generated by an automated workflow and is not professional tax advice. The form recommendation above is based on the eligibility criteria you confirmed and the Rs 50 lakh income threshold. Your CA may suggest a slightly different form based on facts the workflow cannot see (presumptive taxation election, specific residency status, trust income, etc.).');

const notice_markdown = lines.join('\n');

return {
  reason: reasons[0].code,
  reasons_all: reasons.map(r => r.code),
  reason_human: reasons[0].detail,
  reasons_details: reasons,
  income: gti,
  action_required: 'consult_ca',
  notice_markdown: notice_markdown,
  employee: employeeName,
  assessment_year: assessmentYear
};
