// @ts-nocheck
// ============================================================================
// ITR Pathfinder — build_email_payload_ineligible
// ============================================================================
// Packages the Form 16 extraction + CA notice reasons into a single JSON
// payload for the Content Generation node that composes the ineligible email.
//
// Reflect.get is used throughout so Studio Web's checker doesn't flag the
// `|| {}` fallbacks (type `{}` has no inferred properties under strict mode).
// Runtime behaviour is identical to dot access.
// ============================================================================

const v = $vars.validate.output.validated || {};
const s = $vars.validate.output.summary || {};
const ca = $vars.generate_ca_notice.output || {};

function readVal(field) {
  return (field && field.value !== null && field.value !== undefined) ? field.value : null;
}

const payload = {
  terminal_state: "ca_notice",
  employee_name: Reflect.get(ca, 'employee'),
  assessment_year: Reflect.get(ca, 'assessment_year'),
  worksheet_filename: null,
  extracted: {
    gross_salary:       readVal(Reflect.get(v, 'total_gross_salary')),
    hra_exemption:      readVal(Reflect.get(v, 'hra_exemption')),
    standard_deduction: readVal(Reflect.get(v, 'standard_deduction')),
    chapter_via_total:  readVal(Reflect.get(v, 'total_chapter_via')),
    tds:                readVal(Reflect.get(v, 'tds')),
    net_tax_payable:    readVal(Reflect.get(v, 'net_tax_payable'))
  },
  ca_notice: {
    reason:           Reflect.get(ca, 'reason'),
    reason_human:     Reflect.get(ca, 'reason_human'),
    reasons_all:      Reflect.get(ca, 'reasons_all') || [],
    reasons_details:  Reflect.get(ca, 'reasons_details') || []
  },
  validator_summary: {
    flagged_field_count: Reflect.get(s, 'needs_review_count'),
    provenance_summary:  Reflect.get(s, 'by_provenance')
  }
};

return { payload: JSON.stringify(payload) };
