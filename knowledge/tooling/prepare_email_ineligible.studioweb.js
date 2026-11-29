// @ts-nocheck
// ============================================================================
// ITR Pathfinder — prepare_email_ineligible (CA notice email path)
// ============================================================================
// Mirrors prepare_email_eligible but reads from compose_email_content_ineligible
// and appends the CA-notice markdown (not the worksheet) below the LLM intro.
//
// Reflect.get is used throughout so Studio Web's checker doesn't flag the
// `|| {}` fallbacks (type `{}` has no inferred properties under strict mode).
// Runtime behaviour is identical to dot access.
// ============================================================================

const raw = ($vars.compose_email_content_ineligible && $vars.compose_email_content_ineligible.output && Reflect.get($vars.compose_email_content_ineligible.output, 'text')) || "";

let parsed;
try {
  parsed = JSON.parse(raw);
} catch (e) {
  parsed = { subject: "ITR-1 Not Applicable — Consult a Tax Professional", body: raw };
}

const noticeMd = ($vars.generate_ca_notice && $vars.generate_ca_notice.output && Reflect.get($vars.generate_ca_notice.output, 'notice_markdown')) || "";

// ---------------------------------------------------------------------------
// Inline Markdown → HTML
// ---------------------------------------------------------------------------
function applyInline(text) {
  // Bold: **text**
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Inline code: `text`  (NOTE: the leading `/` opens a regex, not a template
  // literal. Gemini's output garbled this line — keep the forward slashes.)
  text = text.replace(/`(.+?)`/g, '<code style="background:#eee;padding:2px 4px;border-radius:3px;font-size:13px;">$1</code>');
  return text;
}

function mdToHtml(md) {
  const lines = String(md || '').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Tables: header row + separator row + data rows
    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().match(/^\|[\s\-:|]+\|$/)) {
      const header = line.split('|').slice(1, -1).map(function (c) { return c.trim(); });
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i].split('|').slice(1, -1).map(function (c) { return c.trim(); }));
        i++;
      }
      let t = '<table style="border-collapse:collapse;width:100%;margin:12px 0;font-size:14px;">';
      t += '<thead><tr style="background:#f4f6f8;">';
      for (const h of header) {
        t += '<th style="padding:10px;border:1px solid #d0d7de;text-align:left;">' + applyInline(h) + '</th>';
      }
      t += '</tr></thead><tbody>';
      for (const row of rows) {
        t += '<tr>';
        for (const cell of row) {
          t += '<td style="padding:8px 10px;border:1px solid #d0d7de;">' + applyInline(cell) + '</td>';
        }
        t += '</tr>';
      }
      t += '</tbody></table>';
      out.push(t);
      continue;
    }

    if (line.startsWith('# ')) {
      out.push('<h1 style="color:#1f2937;border-bottom:2px solid #dc2626;padding-bottom:8px;margin-top:24px;">' + applyInline(line.substring(2)) + '</h1>');
    } else if (line.startsWith('## ')) {
      out.push('<h2 style="color:#1f2937;margin-top:24px;">' + applyInline(line.substring(3)) + '</h2>');
    } else if (line.startsWith('### ')) {
      out.push('<h3 style="color:#374151;margin-top:16px;">' + applyInline(line.substring(4)) + '</h3>');
    } else if (line.startsWith('> ')) {
      out.push('<blockquote style="background:#fef3c7;border-left:4px solid #f59e0b;margin:12px 0;padding:10px 14px;font-size:14px;">' + applyInline(line.substring(2)) + '</blockquote>');
    } else if (line.trim() === '---') {
      out.push('<hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0;">');
    } else if (line.trim() === '') {
      out.push('');
    } else {
      out.push('<p style="margin:10px 0;">' + applyInline(line) + '</p>');
    }
    i++;
  }
  return out.join('\n');
}

const introHtml = mdToHtml(parsed.body);
const noticeHtml = mdToHtml(noticeMd);

// Red-accent header strip (vs blue for worksheet) to visually signal ineligibility
const fullHtml = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
  '<body style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:720px;margin:20px auto;padding:20px;color:#1f2937;line-height:1.6;background:#fff;">' +
  '<div style="background:#fef2f2;border:1px solid #dc2626;padding:16px;border-radius:6px;margin-bottom:24px;">' +
  '<div style="font-size:12px;color:#dc2626;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">ITR Pathfinder · ITR-1 Does Not Apply · Consult a CA</div>' +
  '</div>' +
  introHtml +
  '<hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0;">' +
  '<h2 style="color:#1f2937;">Detailed Notice (for your records and your CA)</h2>' +
  noticeHtml +
  '<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">' +
  'Generated by ITR Pathfinder — automated via UiPath Maestro Automate.' +
  '</div>' +
  '</body></html>';

const recipient = ($vars.manualTrigger1 && $vars.manualTrigger1.output && Reflect.get($vars.manualTrigger1.output, 'recipient_email')) || "";

return {
  subject: parsed.subject,
  body: fullHtml,
  recipient: recipient
};
