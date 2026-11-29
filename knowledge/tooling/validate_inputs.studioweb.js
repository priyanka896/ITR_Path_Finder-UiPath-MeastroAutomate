// @ts-nocheck
// ============================================================================
// ITR Pathfinder — validate_inputs (first gate, runs before extract_form16)
// ============================================================================
// Rejects runs whose Manual trigger inputs can't produce a deliverable:
//   - recipient_email missing or malformed (Gmail node 102003 "Bad Request /
//     Recipient address required" otherwise)
//   - form16_pdf missing (extract_form16 Agent faults with input_value=None
//     otherwise, after wasting LLM tokens)
//
// Returns:
//   { ok: true,  recipient_email, email_rejection: null }
//   { ok: false, recipient_email, email_rejection: { code, message } }
//
// Wire it right after the Manual trigger. Follow with a Decision node
// `check_inputs_valid` on `$vars.validate_inputs.output.ok`:
//   true  -> extract_form16 (existing happy path)
//   false -> end_invalid_inputs (new End node, sets eval_terminal="invalid_inputs"
//            and surfaces email_rejection.message for the user)
// ============================================================================

const recipient = ($vars.manualTrigger1 && $vars.manualTrigger1.output && $vars.manualTrigger1.output.recipient_email) || '';
const pdf = ($vars.manualTrigger1 && $vars.manualTrigger1.output && $vars.manualTrigger1.output.form16_pdf) || null;

// RFC-5322-lite: one @, something before, dotted domain after.
// Not strict — the goal is to catch "", "   ", "me", "me@", "@gmail.com",
// not to re-implement a parser.
function looksLikeEmail(s) {
  if (!s || typeof s !== 'string') return false;
  const trimmed = s.trim();
  if (trimmed.length < 5 || trimmed.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed);
}

const problems = [];

if (!recipient || !String(recipient).trim()) {
  problems.push({
    code: 'recipient_email_missing',
    field: 'recipient_email',
    message: 'Recipient email is required. Enter the email address where the ITR recommendation should be delivered.'
  });
} else if (!looksLikeEmail(recipient)) {
  problems.push({
    code: 'recipient_email_malformed',
    field: 'recipient_email',
    message: 'Recipient email "' + String(recipient).trim() + '" is not a valid address. Expected format: name@example.com.'
  });
}

if (!pdf) {
  problems.push({
    code: 'form16_pdf_missing',
    field: 'form16_pdf',
    message: 'Form 16 PDF is required. Upload the Form 16 (Part A + Part B) issued by your employer for FY 2025-26.'
  });
}

if (problems.length === 0) {
  return {
    ok: true,
    recipient_email: String(recipient).trim(),
    email_rejection: null,
    checked_at: new Date().toISOString()
  };
}

// Build a single user-facing sentence for the end-node surface
const firstMsg = problems[0].message;
const extraCount = problems.length - 1;
const headline = extraCount > 0
  ? firstMsg + ' (' + extraCount + ' other input problem' + (extraCount > 1 ? 's' : '') + ' also detected.)'
  : firstMsg;

return {
  ok: false,
  recipient_email: recipient ? String(recipient).trim() : null,
  email_rejection: {
    code: problems[0].code,
    message: headline,
    problems: problems
  },
  checked_at: new Date().toISOString()
};
