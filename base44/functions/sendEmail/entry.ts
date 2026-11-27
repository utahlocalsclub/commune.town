import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { checkDailyLimit, incrementDailyUsage } from '../../shared/usageLimits.ts';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { to, subject, body, from_name } = await req.json();
    if (!to || !subject || !body) {
      return Response.json({ error: 'to, subject, and body are required' }, { status: 400 });
    }

    // Daily email cap — 100 per user per day.
    const chk = await checkDailyLimit(base44.asServiceRole, user.id, 'emails');
    if (!chk.ok) {
      return Response.json({
        error: `Daily email limit reached — ${chk.limit} emails per day, resets at midnight. Try again tomorrow.`,
        limit: chk.limit, used: chk.used,
      }, { status: 429 });
    }

    // The signed-in user's own Gmail. Do not send through the shared owner mailbox.
    const conn = await resolveActingConnection(base44, 'gmail', user.id);
    const accessToken = conn?.accessToken;
    if (!accessToken) {
      return Response.json({ error: 'Gmail not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    }

    // Build RFC 2822 MIME message manually
    const senderName = from_name || user.full_name || '';
    const senderEmail = user.email || '';
    const fromHeader = senderName ? `${senderName} <${senderEmail}>` : senderEmail;

    // RFC 2047 encode subject for non-ASCII characters
    const encodedSubject = encodeURIComponent(subject).replace(/%20/g, ' ');
    const subjectHeader = /[^\x20-\x7E]/.test(subject)
      ? `=?UTF-8?B?${btoa(unescape(encodeURIComponent(subject)))}?=`
      : subject;

    const mimeMessage = [
      `From: ${fromHeader}`,
      `To: ${to}`,
      `Subject: ${subjectHeader}`,
      `MIME-Version: 1.0`,
      `Content-Type: text/plain; charset=UTF-8`,
      `Content-Transfer-Encoding: 8bit`,
      ``,
      body,
    ].join('\r\n');

    // Base64url encode for Gmail API
    const rawMessage = btoa(unescape(encodeURIComponent(mimeMessage)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

    // Send via Gmail API
    const gmailRes = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: rawMessage }),
    });

    if (!gmailRes.ok) {
      const errText = await gmailRes.text();
      return Response.json({ error: `Gmail API error: ${errText}` }, { status: 500 });
    }

    const result = await gmailRes.json();
    await incrementDailyUsage(base44.asServiceRole, user.id, 'emails');
    return Response.json({ success: true, to, subject, message_id: result.id });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});