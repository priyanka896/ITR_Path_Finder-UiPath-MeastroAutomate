// @ts-nocheck
// ============================================================================
// ITR Pathfinder — log_email_failure (shared fallback for both email paths)
// ============================================================================
// Wired to the error-output edges of BOTH Gmail nodes:
//   - send_email             (eligible path — worksheet terminal)
//   - send_email_ineligible  (ineligible path — ca_notice terminal)
// Only one of the two fires per run, so we pick the one that has an error
// payload and infer which content path we were on from the upstream node that
// produced output (generate_worksheet vs generate_ca_notice).
//
// The review-path failure goes to a dedicated logger (log_email_failure_review)
// rather than here, so the canvas stays clean and each Gmail node has its own
// logger sitting beside it.
//
// Reflect.get is used throughout so Studio Web's checker doesn't flag the
// `|| {}` fallbacks (type `{}` has no inferred properties under strict mode).
// Runtime behaviour is identical to dot access.
//
// Returns the failure reason, the original recipient, and the content that
// would have been in the email body — so the user can still get the result
// via the eval terminal / a downstream bucket.
// ============================================================================

// --- 1. Figure out which Gmail node errored ---------------------------------
// Studio Web exposes the failure on the node's own $vars entry when the error
// edge fires. Check each candidate; the one that fired is the one with a
// non-null error payload.
function readError(nodeVar) {
  if (!nodeVar) return null;
  // Different node versions surface failures under different keys; cover the
  // common ones so we never silently return null when the edge fired.
  return nodeVar.error || nodeVar.exception || nodeVar.failure || null;
}

const emailErr = readError($vars.send_email);
const emailIneligErr = readError($vars.send_email_ineligible);

const err = emailErr || emailIneligErr || {};
const failedNode = emailErr ? 'send_email' : (emailIneligErr ? 'send_email_ineligible' : 'unknown');

// --- 2. Figure out which content path we were on ----------------------------
// The eligible path produces generate_worksheet.output.worksheet_markdown.
// The ineligible path produces generate_ca_notice.output.notice_markdown.
// Only one of them will exist in $vars at this point.
const worksheetOut = ($vars.generate_worksheet && $vars.generate_worksheet.output) || {};
const caNoticeOut = ($vars.generate_ca_notice && $vars.generate_ca_notice.output) || {};

const worksheet = Reflect.get(worksheetOut, 'worksheet_markdown') || '';
const caNotice = Reflect.get(caNoticeOut, 'notice_markdown') || '';

let sourcePath, bodyMarkdown, actionRequired, betterRegime, rupeeDelta;

if (worksheet) {
  const computeTaxOut = ($vars.compute_tax && $vars.compute_tax.output) || {};
  sourcePath = 'worksheet';
  bodyMarkdown = worksheet;
  actionRequired = 'file_itr1';
  betterRegime = Reflect.get(computeTaxOut, 'better_regime') || '';
  rupeeDelta = Reflect.get(computeTaxOut, 'rupee_delta') || 0;
} else if (caNotice) {
  sourcePath = 'ca_notice';
  bodyMarkdown = caNotice;
  actionRequired = 'consult_ca';
  betterRegime = '';
  rupeeDelta = 0;
} else {
  sourcePath = 'unknown';
  bodyMarkdown = '';
  actionRequired = '';
  betterRegime = '';
  rupeeDelta = 0;
}

// --- 3. Pull the recipient from validate_inputs (the only place guaranteed
//        to have a scrubbed, trimmed value regardless of path) ---------------
const validateOut = ($vars.validate_inputs && $vars.validate_inputs.output) || {};
const recipient = Reflect.get(validateOut, 'recipient_email') || 'unknown';

// --- 4. Emit a single structured failure record -----------------------------
return {
  delivery_status: 'failed',
  failed_node: failedNode,
  source_path: sourcePath,
  recipient_email: recipient,
  failure_reason: (err && (Reflect.get(err, 'message') || Reflect.get(err, 'reason'))) || 'Email send failed after retries',
  failure_code: (err && (Reflect.get(err, 'code') || Reflect.get(err, 'errorCode') || Reflect.get(err, 'status'))) || 'unknown',
  body_markdown: bodyMarkdown,
  action_required: actionRequired,
  better_regime: betterRegime,
  rupee_delta: rupeeDelta,
  failed_at: new Date().toISOString()
};
