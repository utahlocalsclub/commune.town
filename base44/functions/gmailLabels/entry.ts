import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';
import { getHeader } from '../../shared/gmailHelpers.ts';

// Gmail label management for the Communication Hub's Labels tab:
// list labels, list a label's emails, search mail, move emails in/out of a
// label, and create new labels.
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

function bad(j, status) {
  const e = j?.error || {};
  return Response.json({ error: e.message || `Gmail error (${status})` }, { status: status || 400 });
}

// Fetch light metadata for a batch of message ids (same shape gmailInbox uses).
async function fetchMeta(ids, auth) {
  const metaHeaders = ['Subject', 'From', 'Date'];
  return Promise.all(ids.map(async (id) => {
    const q = metaHeaders.map(h => `metadataHeaders=${encodeURIComponent(h)}`).join('&');
    const r = await fetch(`${GMAIL}/messages/${id}?format=metadata&${q}`, { headers: auth });
    if (!r.ok) return { id, error: 'failed' };
    const m = await r.json();
    return {
      id,
      subject: getHeader(m.payload, 'Subject') || '(no subject)',
      from: getHeader(m.payload, 'From'),
      date: getHeader(m.payload, 'Date'),
      snippet: m.snippet || '',
    };
  }));
}

export default async function gmailLabels(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const conn = await resolveConnection(base44, 'gmail');
    if (!conn) return Response.json({ error: 'Gmail not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const auth = { Authorization: `Bearer ${conn.accessToken}` };

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // --- List all labels (Gmail returns system + user labels) ---
    if (action === 'list') {
      const r = await fetch(`${GMAIL}/labels`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      const labels = (j.labels || []).map(l => ({
        id: l.id,
        name: l.name,
        type: l.type,
        messagesTotal: l.messagesTotal || 0,
      }));
      return Response.json({ labels });
    }

    // --- List the emails inside one label ---
    if (action === 'messages') {
      const labelId = body.labelId;
      if (!labelId) return Response.json({ error: 'labelId required' }, { status: 400 });
      const max = Math.min(Number(body.maxResults) || 25, 50);
      const params = new URLSearchParams({ maxResults: String(max) });
      params.append('labelIds', labelId);
      const r = await fetch(`${GMAIL}/messages?${params}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      const ids = (j.messages || []).map(m => m.id).slice(0, max);
      const messages = await fetchMeta(ids, auth);
      return Response.json({ messages: messages.filter(m => !m.error) });
    }

    // --- Search mail (for picking emails to file into a label) ---
    if (action === 'search') {
      const q = (body.query || '').trim();
      if (!q) return Response.json({ error: 'query required' }, { status: 400 });
      const max = Math.min(Number(body.maxResults) || 15, 25);
      const params = new URLSearchParams({ maxResults: String(max), q });
      const r = await fetch(`${GMAIL}/messages?${params}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      const ids = (j.messages || []).map(m => m.id).slice(0, max);
      const messages = await fetchMeta(ids, auth);
      return Response.json({ messages: messages.filter(m => !m.error) });
    }

    // --- Move an email in or out of labels ---
    if (action === 'modify') {
      const { messageId, addLabelIds, removeLabelIds } = body;
      if (!messageId || (!(addLabelIds || []).length && !(removeLabelIds || []).length)) {
        return Response.json({ error: 'messageId and at least one label change required' }, { status: 400 });
      }
      const r = await fetch(`${GMAIL}/messages/${messageId}/modify`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ addLabelIds: addLabelIds || [], removeLabelIds: removeLabelIds || [] }),
      });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ ok: true, labelIds: j.labelIds || [] });
    }

    // --- Create a new label ---
    if (action === 'create') {
      const name = (body.name || '').trim();
      if (!name) return Response.json({ error: 'Label name required' }, { status: 400 });
      const r = await fetch(`${GMAIL}/labels`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, labelListVisibility: 'labelShow', messageListVisibility: 'show' }),
      });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ label: { id: j.id, name: j.name, type: j.type, messagesTotal: 0 } });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}