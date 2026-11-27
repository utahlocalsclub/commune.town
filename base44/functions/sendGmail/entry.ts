import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';
import { checkDailyLimit, incrementDailyUsage } from '../../shared/usageLimits.ts';

function base64UrlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function encodeSubject(subject) {
  if (!subject) return '';
  if (/^[\x20-\x7E]*$/.test(subject)) return subject;
  return `=?UTF-8?B?${base64UrlEncode(subject)}?=`;
}

// Normalize Quill HTML so email clients don't render double-spaced paragraphs.
// Email clients apply a default ~1em top+bottom margin to <p>; we inline a tight
// margin and collapse empty paragraphs to a single <br>.
function normalizeForEmail(html) {
  if (!html) return html;
  let out = html;
  // Collapse empty Quill paragraphs (including <br>-only) to a single break
  out = out.replace(/<p>(\s|<br\s*\/?>)*<\/p>/gi, '<br>');
  // Inline tight margins on <p> that have no style attribute
  out = out.replace(/<p(?![^>]*\bstyle=)/gi, '<p style="margin:0 0 8px 0;padding:0;line-height:1.5;"');
  // For <p> that already have a style, ensure a margin is present
  out = out.replace(/<p([^>]*?\bstyle="([^"]*)")/gi, (m, pre, style) => {
    if (/margin\s*:/i.test(style)) return m;
    const before = pre.slice(0, pre.toLowerCase().indexOf(' style="'));
    return `<p${before} style="${style};margin:0 0 8px 0;padding:0;line-height:1.5;"`;
  });
  return out;
}

function htmlToPlain(html) {
  if (!html) return '';
  return html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<\/p>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function replacePlaceholders(text, data) {
  if (!text) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    if (data && data[key] !== undefined && data[key] !== null && data[key] !== '') return String(data[key]);
    return match;
  });
}

// Build a MIME message. When attachments are present, uses multipart/mixed
// with an inner multipart/alternative for text+html; otherwise plain multipart/alternative.
async function buildMimeMessage(to, cc, bcc, subject, html, attachments, fromName) {
  const normalized = normalizeForEmail(html || '');
  const textVersion = htmlToPlain(normalized);

  const topHeaders = [
    `To: ${to}`,
    cc ? `Cc: ${cc}` : null,
    bcc ? `Bcc: ${bcc}` : null,
    `Subject: ${encodeSubject(subject)}`,
    `MIME-Version: 1.0`,
  ].filter(Boolean);

  if (!attachments || attachments.length === 0) {
    const boundary = "alt_" + Math.random().toString(36).slice(2);
    const body = [
      ``,
      `--${boundary}`,
      `Content-Type: text/plain; charset=UTF-8`,
      `Content-Transfer-Encoding: 8bit`,
      ``,
      textVersion || '',
      ``,
      `--${boundary}`,
      `Content-Type: text/html; charset=UTF-8`,
      `Content-Transfer-Encoding: 8bit`,
      ``,
      normalized || '<p></p>',
      ``,
      `--${boundary}--`,
    ].join('\r\n');
    return topHeaders.concat([`Content-Type: multipart/alternative; boundary="${boundary}"`]).join('\r\n') + '\r\n' + body;
  }

  // multipart/mixed with attachments
  const mixedBoundary = "mix_" + Math.random().toString(36).slice(2);
  const altBoundary = "alt_" + Math.random().toString(36).slice(2);

  const altPart = [
    `--${mixedBoundary}`,
    `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
    ``,
    `--${altBoundary}`,
    `Content-Type: text/plain; charset=UTF-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    textVersion || '',
    ``,
    `--${altBoundary}`,
    `Content-Type: text/html; charset=UTF-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    normalized || '<p></p>',
    ``,
    `--${altBoundary}--`,
  ].join('\r\n');

  const attachmentParts = [];
  for (const att of attachments) {
    if (!att || !att.url) continue;
    let bytes;
    try {
      const res = await fetch(att.url);
      bytes = new Uint8Array(await res.arrayBuffer());
    } catch (e) {
      console.error('Attachment fetch failed:', att.url, e.message);
      continue;
    }
    const b64 = bytesToBase64(bytes);
    const filename = (att.name || 'attachment').replace(/[\r\n"]/g, '');
    const ctype = att.type || 'application/octet-stream';
    attachmentParts.push([
      `--${mixedBoundary}`,
      `Content-Type: ${ctype}; name="${filename}"`,
      `Content-Transfer-Encoding: base64`,
      `Content-Disposition: attachment; filename="${filename}"`,
      ``,
      b64,
      ``,
    ].join('\r\n'));
  }

  const body = [``, altPart, ...attachmentParts, `--${mixedBoundary}--`].join('\r\n');
  return topHeaders.concat([`Content-Type: multipart/mixed; boundary="${mixedBoundary}"`]).join('\r\n') + '\r\n' + body;
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();

    const { to, cc, bcc, subject, body: emailBody, html, isTest, testUserEmail, placeholders, templateId, attachments: payloadAttachments, trackingId } = body;

    let recipient = to;
    if (isTest && testUserEmail) recipient = testUserEmail;
    if (!recipient) return Response.json({ error: 'No recipient specified' }, { status: 400 });

    let finalSubject = subject || '';
    let finalHtml = html || emailBody || '';
    let finalAttachments = Array.isArray(payloadAttachments) ? payloadAttachments : [];

    if (placeholders) {
      finalSubject = replacePlaceholders(finalSubject, placeholders);
      finalHtml = replacePlaceholders(finalHtml, placeholders);
    }

    let template = null;
    if (templateId) {
      template = await base44.asServiceRole.entities.EmailTemplate.get(templateId);
      if (template) {
        finalSubject = replacePlaceholders(template.subject || finalSubject, placeholders || {});
        finalHtml = replacePlaceholders(template.body || finalHtml, placeholders || {});
        if (Array.isArray(template.attachments) && template.attachments.length) {
          // Merge template attachments (dedupe by url)
          const urls = new Set(finalAttachments.map(a => a.url));
          for (const a of template.attachments) {
            if (a && a.url && !urls.has(a.url)) finalAttachments.push(a);
          }
        }
      }
    }

    // Never mail an address that already bounced as not real.
    if (!isTest) {
      const addrs = [...new Set((String(recipient).match(/[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) || []).map(e => e.toLowerCase()))];
      for (const a of addrs) {
        let bounceOwner = body.user_id || null;
        if (!bounceOwner) { try { bounceOwner = (await base44.auth.me())?.id || null; } catch { /* scheduled */ } }
        const hit = bounceOwner
          ? await base44.asServiceRole.entities.Contact.filter({ bounced_emails: a, created_by_id: bounceOwner }, '-updated_date', 1).catch(() => [])
          : [];
        if ((hit || []).length) {
          return Response.json({ error: `${a} bounced before (not a real address). Find a correct email for ${hit[0].name || 'this contact'} first.`, bounced: true }, { status: 422 });
        }
      }
    }

    if (!finalSubject && !finalHtml) {
      return Response.json({ error: 'Email has no subject or body' }, { status: 400 });
    }

    // Read receipt: a workflow email carries a 1×1 pixel that stamps the open
    // on its enrollment, so the workflow can show "Opened". Test sends and
    // plain UI emails never carry it.
    if (trackingId && !isTest && finalHtml) {
      const appUrl = (req.headers.get('x-base44-app-url') || 'https://your-app.base44.app').replace(/\/+$/, '');
      finalHtml = `${finalHtml}<img src="${appUrl}/functions/trackEmailOpen?e=${encodeURIComponent(trackingId)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;" />`;
    }

    // Daily email cap — 100 emails per user per day (test sends don't count).
    // Service-role callers (automations) pass user_id; UI sends resolve the session.
    let user = null;
    try { user = await base44.auth.me(); } catch (e) { /* service-role context */ }
    const limitUser = body.user_id || user?.id || null;
    if (limitUser && !isTest) {
      const chk = await checkDailyLimit(base44.asServiceRole, limitUser, 'emails');
      if (!chk.ok) {
        return Response.json({
          error: `Daily email limit reached — ${chk.limit} emails per day, resets at midnight. Try again tomorrow.`,
          limit: chk.limit, used: chk.used,
        }, { status: 429 });
      }
    }

    // Sending email is a write action — team members need Read & Write on the
    // shared account; a Read grant alone can't send.
    const conn = await resolveActingConnection(base44, 'gmail', body.user_id || user?.id || null, { requireWrite: true, logAction: 'sent an email' });
    if (!conn) return Response.json({ error: 'Gmail not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const accessToken = conn.accessToken;

    const mimeMessage = await buildMimeMessage(recipient, cc, bcc, finalSubject, finalHtml, finalAttachments);
    const raw = base64UrlEncode(mimeMessage);

    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('Gmail API error:', response.status, errorText);
      return Response.json({ error: `Gmail API error: ${response.status}`, details: errorText }, { status: response.status });
    }

    const result = await response.json();

    if (templateId && template && !isTest) {
      try {
        await base44.asServiceRole.entities.EmailTemplate.update(templateId, {
          use_count: (template.use_count || 0) + 1,
        });
      } catch (e) { /* non-critical */ }
    }

    if (limitUser && !isTest) {
      await incrementDailyUsage(base44.asServiceRole, limitUser, 'emails');
    }

    // Audit trail — every real email send (manual, automation, or AI) is on
    // the record; test sends are skipped.
    if (!isTest) {
      try {
        await base44.asServiceRole.entities.AuditLog.create({
          user_id: user?.id || body.user_id || null,
          user_email: user?.email || 'automation',
          user_name: user?.full_name || 'Automation',
          action: 'email_sent',
          entity_type: 'Email',
          entity_id: null,
          entity_name: recipient,
          details: `Email sent to ${recipient} — "${finalSubject || '(no subject)'}"`,
        });
      } catch (e) { console.error('Audit log failed:', e); }
    }

    return Response.json({
      success: true,
      messageId: result.id,
      recipient,
      isTest: !!isTest,
      attachments: finalAttachments.length,
    });
  } catch (error) {
    console.error('sendGmail error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}