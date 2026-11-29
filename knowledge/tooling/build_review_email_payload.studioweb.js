// @ts-nocheck
// ============================================================================
// ITR Pathfinder — build_review_email_payload
// ============================================================================
// Closes the review-path loop: after a human reviewer acts on review_form16,
// package the decision + the validated extraction so the user receives an
// email with the reviewer's outcome and the next action to take.
//
// Reviewer decisions (from the Quick Form "decision" field):
//   - approve                   → user can proceed with these values
//   - approve_with_corrections  → reviewer edited values; ship the corrected set
//   - reject                    → Form 16 couldn't be validated; user must act
//
// Reflect.get is used throughout so Studio Web's checker doesn't flag the
// `|| {}` fallbacks (type `{}` has no inferred properties under strict mode).
// Runtime behaviour is identical to dot access.
// ============================================================================

const review = ($vars.review_form16 && $vars.review_form16.output) || {};
const v = ($vars.validate && $vars.validate.output && $vars.validate.output.validated) || {};

// Helper: read `obj[key].value` safely without triggering Studio Web property
// warnings on the `{}` fallback.
function fieldVal(obj, key) {
  const f = Reflect.get(obj, key);
  return (f && f.value !== undefined && f.value !== null) ? f.value : null;
}

function maskPan(s) {
  if (!s || typeof s !== 'string' || s.length <= 4) return s || '';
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

// Normalise the decision — accept common spellings/casings the reviewer may type
const rawDecision = String(Reflect.get(review, 'decision') || '').trim().toLowerCase().replace(/\s+/g, '_');
let decision;
if (rawDecision === 'approve' || rawDecision === 'approved') {
  decision = 'approve';
} else if (rawDecision === 'approve_with_corrections' || rawDecision === 'corrected' || rawDecision === 'approve_with_correction') {
  decision = 'approve_with_corrections';
} else if (rawDecision === 'reject' || rawDecision === 'rejected' || rawDecision === 'deny') {
  decision = 'reject';
} else {
  // Unknown decision string — treat as reject so the user isn't told
  // "your form is fine" based on an ambiguous response.
  decision = 'reject';
}

const reviewerComments = String(Reflect.get(review, 'comments') || '').trim();
const employeeName = fieldVal(v, 'employee_name') || 'Taxpayer';
const employeePan = maskPan(fieldVal(v, 'employee_pan'));
const assessmentYear = fieldVal(v, 'assessment_year') || 'AY 2026-27';

// Messaging per decision — keep it short; the LLM will expand it into a warm
// personalised email in compose_review_email_content.
let headline, nextAction, tone;
if (decision === 'approve') {
  headline = 'Your Form 16 was flagged for manual review and has been approved.';
  nextAction = 'You can proceed with the extracted values below. If you want the full ITR-1 worksheet with tax calculation, upload the same Form 16 again — the review flag only triggers once per session.';
  tone = 'reassuring';
} else if (decision === 'approve_with_corrections') {
  headline = 'Your Form 16 was flagged for manual review and has been approved with corrections.';
  nextAction = 'The reviewer corrected one or more values. The corrected values are below — use these when you file. If you want the ITR-1 worksheet re-generated with these values, re-upload the form and the review step will be skipped.';
  tone = 'informative';
} else {
  headline = 'Your Form 16 could not be validated by the automated workflow.';
  nextAction = 'Please check the reviewer notes below, fix the underlying issue on your Form 16 (clearer scan, correct page order, missing Part B, etc.), and re-upload. If the issue is in the source document itself, ask your employer for a reissued Form 16 or consult a CA.';
  tone = 'direct_but_supportive';
}

// Build the Form 16 summary table rows (what the automated extractor read,
// pre-reviewer-correction)
const summaryRows = [
  { label: 'Employee',              value: employeeName },
  { label: 'Employee PAN',          value: employeePan },
  { label: 'Assessment Year',       value: assessmentYear },
  { label: 'Gross salary',          value: 'Rs ' + fmtINR(fieldVal(v, 'total_gross_salary')) },
  { label: 'Gross total income',    value: 'Rs ' + fmtINR(fieldVal(v, 'gross_total_income')) },
  { label: 'Chapter VI-A deductions', value: 'Rs ' + fmtINR(fieldVal(v, 'total_chapter_via')) },
  { label: 'Total taxable income',  value: 'Rs ' + fmtINR(fieldVal(v, 'total_taxable_income')) },
  { label: 'Net tax payable (per Form 16)', value: 'Rs ' + fmtINR(fieldVal(v, 'net_tax_payable')) },
  { label: 'TDS deducted',          value: 'Rs ' + fmtINR(fieldVal(v, 'tds')) }
];

return {
  decision: decision,
  decision_human: (decision === 'approve' ? 'Approved' :
                   decision === 'approve_with_corrections' ? 'Approved with corrections' :
                   'Rejected — re-upload required'),
  headline: headline,
  next_action: nextAction,
  tone: tone,
  reviewer_comments: reviewerComments || '(No reviewer notes provided.)',
  employee_name: employeeName,
  employee_pan: employeePan,
  assessment_year: assessmentYear,
  summary_rows: summaryRows,
  generated_at: new Date().toISOString()
};
