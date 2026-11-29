// @ts-nocheck
// ============================================================================
// ITR Pathfinder — log_email_failure_review
// ============================================================================
// Dedicated failure logger for the review branch (send_email_review).
// Kept separate from the shared log_email_failure so the canvas stays clean:
// each Gmail node routes its error edge to a logger sitting right beside it.
//
// Preserves the reviewer's decision + extracted Form 16 data so the outcome
// isn't lost when delivery fails after retries.
// ============================================================================

function readError(nodeVar) {
  if (!nodeVar) return null;
  return nodeVar.error || nodeVar.exception || nodeVar.failure || null;
}

const err = readError($vars.send_email_review) || {};

/** @type {any} */
const payload = ($vars.build_review_email_payload && $vars.build_review_email_payload.output) || {};
const recipient = ($vars.validate_inputs && $vars.validate_inputs.output && $vars.validate_inputs.output.recipient_email) || 'unknown';

const decision = String(payload.decision || 'unknown');

// Pick an action_required that matches what the review-sent End node would have
// emitted on success — keeps the eval schema consistent across success / fail.
const actionRequired = decision === 'reject' ? 'reupload_form16'
                     : decision === 'approve_with_corrections' ? 'approve_with_corrections'
                     : decision === 'approve' ? 'approve'
                     : '';

return {
  delivery_status: 'failed',
  failed_node: 'send_email_review',
  source_path: 'review',
  recipient_email: recipient,
  decision: decision,
  decision_human: payload.decision_human || '',
  failure_reason: (err && (err.message || err.reason)) || 'Review email send failed after retries',
  failure_code: (err && (err.code || err.errorCode || err.status)) || 'unknown',
  reviewer_comments: payload.reviewer_comments || '',
  action_required: actionRequired,
  better_regime: '',
  rupee_delta: 0,
  failed_at: new Date().toISOString()
};
