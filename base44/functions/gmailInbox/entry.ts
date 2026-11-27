import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';
import { b64urlDecode, getHeader, extractBody } from '../../shared/gmailBody.ts';

// Gmail inbox (read) — uses the gmail connector. Send stays in sendGmail.
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

function bad(j, status) {
  const e = j?.error || {};
  return Response.json({ error: e.message || `Gmail error (${status})` }, { status: status || 400 });
}



export default async function gmailInbox(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const conn = await resolveConnection(base44, 'gmail');
    if (!conn) return Response.json({ error: 'Gmail not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const accessToken = conn.accessToken;

    const auth = { Authorization: `Bearer ${accessToken}` };
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // --- List inbox (recent messages with metadata) ---
    if (action === 'list') {
      const labelIds = body.labelIds || ['INBOX'];
      const q = body.query || '';
      const max = Math.min(Number(body.maxResults) || 15, 20);
      const params = new URLSearchParams({ maxResults: String(max) });
      if (q) params.set('q', q);
      (labelIds || []).forEach(l => params.append('labelIds', l));
      const r = await fetch(`${GMAIL}/messages?${params}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      const ids = (j.messages || []).map(m => m.id).slice(0, max);
      const metaHeaders = ['Subject', 'From', 'To', 'Date', 'Cc'];
      const messages = await Promise.all(ids.map(async (id) => {
        const mh = metaHeaders.map(h => `metadataHeaders=${encodeURIComponent(h)}`).join('&');
        const mr = await fetch(`${GMAIL}/messages/${id}?format=metadata&${mh}`, { headers: auth });
        if (!mr.ok) return { id, error: 'failed' };
        const mj = await mr.json();
        return {
          id,
          threadId: mj.threadId,
          subject: getHeader(mj.payload, 'Subject') || '(no subject)',
          from: getHeader(mj.payload, 'From'),
          to: getHeader(mj.payload, 'To'),
          date: getHeader(mj.payload, 'Date'),
          snippet: mj.snippet || '',
          unread: (mj.labelIds || []).includes('UNREAD'),
        };
      }));
      return Response.json({ messages: messages.filter(m => !m.error) });
    }

    // --- Get full message body ---
    if (action === 'get') {
      const id = body.messageId;
      if (!id) return Response.json({ error: 'messageId required' }, { status: 400 });
      const r = await fetch(`${GMAIL}/messages/${id}?format=full`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      const { text, html } = extractBody(j.payload);
      return Response.json({
        message: {
          id: j.id,
          threadId: j.threadId,
          subject: getHeader(j.payload, 'Subject') || '(no subject)',
          from: getHeader(j.payload, 'From'),
          to: getHeader(j.payload, 'To'),
          date: getHeader(j.payload, 'Date'),
          text,
          html,
          snippet: j.snippet || '',
          unread: (j.labelIds || []).includes('UNREAD'),
        }
      });
    }

    // --- List messages to/from a specific contact email ---
    if (action === 'contact') {
      const email = (body.email || '').trim().toLowerCase();
      if (!email) return Response.json({ error: 'email required' }, { status: 400 });
      const q = `from:${email} OR to:${email} OR cc:${email}`;
      const max = Math.min(Number(body.maxResults) || 20, 30);
      const params = new URLSearchParams({ maxResults: String(max), q });
      const r = await fetch(`${GMAIL}/messages?${params}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      const ids = (j.messages || []).map(m => m.id).slice(0, max);
      const metaHeaders = ['Subject', 'From', 'To', 'Date', 'Cc'];
      const messages = await Promise.all(ids.map(async (id) => {
        const mh = metaHeaders.map(h => `metadataHeaders=${encodeURIComponent(h)}`).join('&');
        const mr = await fetch(`${GMAIL}/messages/${id}?format=metadata&${mh}`, { headers: auth });
        if (!mr.ok) return { id, error: 'failed' };
        const mj = await mr.json();
        return {
          id, threadId: mj.threadId,
          subject: getHeader(mj.payload, 'Subject') || '(no subject)',
          from: getHeader(mj.payload, 'From'),
          to: getHeader(mj.payload, 'To'),
          date: getHeader(mj.payload, 'Date'),
          snippet: mj.snippet || '',
          unread: (mj.labelIds || []).includes('UNREAD'),
          direction: (getHeader(mj.payload, 'From') || '').toLowerCase().includes(email) ? 'received' : 'sent',
        };
      }));
      return Response.json({ messages: messages.filter(m => !m.error) });
    }

    // --- Profile (connected account email) ---
    if (action === 'profile') {
      const r = await fetch(`${GMAIL}/profile`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ profile: j });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('gmailInbox error:', err);
    return Response.json({ error: err.message || 'Gmail request failed' }, { status: 500 });
  }
}