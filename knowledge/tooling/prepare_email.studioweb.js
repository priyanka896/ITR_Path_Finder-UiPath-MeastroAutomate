// @ts-nocheck
// ============================================================================
// ITR Pathfinder — prepare_email Script node
// ============================================================================
// Runs after compose_email_content_eligible (UiPath GenAI Content Generation
// activity) and before send_email (Gmail Send Email connector).
//
// Responsibilities:
//  1. Parse the LLM output (JSON string with subject + body)
//  2. Strip the worksheet's "Audit metadata" and "Provenance key" sections
//     (internal plumbing, not reader-friendly for the taxpayer)
//  3. Convert the remaining markdown to inline-styled HTML (headers, tables,
//     bold, blockquotes, rules) so Gmail renders it richly
//  4. Compose final HTML body: branded header + LLM intro + worksheet detail
//  5. Pass through recipient email and subject for Gmail node
// ============================================================================

const raw = $vars.compose_email_content_eligible.output.text;

let parsed;
try {
  parsed = JSON.parse(raw);
} catch (e) {
  parsed = { subject: "ITR-1 Preparation — AY 2026-27", body: raw };
}

// Clean worksheet: strip audit metadata + provenance key (too technical for user)
let worksheetMd = $vars.generate_worksheet.output.markdown || "";

const auditIdx = worksheetMd.indexOf('**Audit metadata**');
if (auditIdx > 0) {
  const before = worksheetMd.lastIndexOf('---', auditIdx);
  worksheetMd = worksheetMd.substring(0, before > 0 ? before : auditIdx).trim();
}

const provIdx = worksheetMd.indexOf('## Provenance key');
const disclaimerIdx = worksheetMd.indexOf('## Disclaimer');
if (provIdx > 0 && disclaimerIdx > provIdx) {
  worksheetMd = worksheetMd.substring(0, provIdx).trim() + '\n\n' + worksheetMd.substring(disclaimerIdx);
}

// ---------------------------------------------------------------------------
// Minimal Markdown → HTML converter
// Supports: # / ## / ### headers, GitHub-style tables, **bold**, `code`,
// > blockquotes, --- horizontal rules. Inline-styled for Gmail reliability
// (Gmail strips <style> blocks and class attributes; inline styles survive).
// ---------------------------------------------------------------------------

function applyInline(text) {
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/`(.+?)`/g, '<code style="background:#eee;padding:2px 4px;border-radius:3px;font-size:13px;">$1</code>');
  return text;
}

function mdToHtml(md) {
  const lines = md.split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Table detection: a | row followed by a |---|---| separator
    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].trim().match(/^\|[\s\-:|]+\|$/)) {
      const header = line.split('|').slice(1, -1).map(c => c.trim());
      const rows = [];
      i += 2; // skip header + separator
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(lines[i].split('|').slice(1, -1).map(c => c.trim()));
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
      out.push('<h1 style="color:#1f2937;border-bottom:2px solid #3b82f6;padding-bottom:8px;margin-top:24px;">' + applyInline(line.substring(2)) + '</h1>');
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

// ---------------------------------------------------------------------------
// Compose final HTML
// ---------------------------------------------------------------------------

const introHtml = mdToHtml(parsed.body);
const worksheetHtml = mdToHtml(worksheetMd);

const fullHtml = '<!DOCTYPE html><html><head><meta charset="UTF-8"></head>' +
  '<body style="font-family:-apple-system,Segoe UI,Arial,sans-serif;max-width:720px;margin:20px auto;padding:20px;color:#1f2937;line-height:1.6;background:#fff;">' +
  '<div style="background:#eff6ff;border:1px solid #3b82f6;padding:16px;border-radius:6px;margin-bottom:24px;">' +
  '<div style="font-size:12px;color:#3b82f6;font-weight:600;text-transform:uppercase;letter-spacing:0.5px;">ITR Pathfinder · Automated Tax Preparation</div>' +
  '</div>' +
  introHtml +
  '<hr style="border:none;border-top:1px solid #e5e7eb;margin:28px 0;">' +
  '<h2 style="color:#1f2937;">Detailed Worksheet (for your records)</h2>' +
  worksheetHtml +
  '<div style="margin-top:32px;padding-top:16px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280;">' +
  'Generated by ITR Pathfinder — automated via UiPath Maestro Automate.' +
  '</div>' +
  '</body></html>';

const recipient = $vars.manualTrigger1.output.recipient_email || "";

return {
  subject: parsed.subject,
  body: fullHtml,
  recipient: recipient
};
