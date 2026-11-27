import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';
import { onlyOwned } from '../../shared/accountScope.ts';
import { getHeader, emailOf } from '../../shared/gmailHelpers.ts';

// Completes open "reply to email" tasks for contacts the user has ALREADY
// replied to in Gmail — whether the reply was sent from the Communication Hub,
// compose, or native Gmail. Scans recent SENT messages, maps recipients to
// Contacts, and marks their email tasks completed (same rules the hub uses on
// send). Idempotent — safe to run on a schedule or on every "Sent" view.
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

const EMAIL_KEYWORDS = ['reply to email', 'respond to meeting', 'review important email', 'review email', 'reply to', 'respond to'];

export default async function gmailSentCleanup(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const conn = await resolveActingConnection(base44, 'gmail', user.id);
    if (!conn) return Response.json({ error: 'Gmail not connected' }, { status: 400 });
    const auth = { Authorization: `Bearer ${conn.accessToken}` };
    const body = await req.json().catch(() => ({}));
    const max = Math.min(Number(body.maxResults) || 50, 100);

    // 1. Recent SENT messages
    const listRes = await fetch(`${GMAIL}/messages?maxResults=${max}&labelIds=SENT`, { headers: auth });
    const listJson = await listRes.json();
    if (!listRes.ok) return Response.json({ error: listJson.error?.message || 'Gmail list failed' }, { status: listRes.status });
    const ids = (listJson.messages || []).map(m => m.id).slice(0, max);

    // 2. Collect everyone the user has emailed
    const recipientEmails = new Set();
    const metaHeaders = ['To', 'Cc'];
    for (const id of ids) {
      const mh = metaHeaders.map(h => `metadataHeaders=${encodeURIComponent(h)}`).join('&');
      const mr = await fetch(`${GMAIL}/messages/${id}?format=metadata&${mh}`, { headers: auth });
      if (!mr.ok) continue;
      const mj = await mr.json();
      for (const h of ['To', 'Cc']) {
        for (const part of String(getHeader(mj.payload, h) || '').split(',')) {
          const e = emailOf(part);
          if (e) recipientEmails.add(e);
        }
      }
    }
    if (recipientEmails.size === 0) return Response.json({ success: true, sentScanned: ids.length, contactsMatched: 0, tasksCompleted: 0 });

    // 3. Map recipient emails to contacts
    const contacts = onlyOwned(await base44.asServiceRole.entities.Contact.filter({ created_by_id: user.id }, '-updated_date', 2000), user.id);
    const contactIds = new Set();
    for (const c of contacts) {
      const emails = [c.email, c.email_secondary, ...((c.additional_emails) || [])]
        .filter(Boolean).map(e => e.trim().toLowerCase());
      if (emails.some(e => recipientEmails.has(e))) contactIds.add(c.id);
    }

    // 4. Complete their open email tasks (mirror of the hub's markContactTasksReplied)
    let completed = 0;
    for (const cid of contactIds) {
      const todos = await base44.asServiceRole.entities.TodoItem.filter({ contact_id: cid }).catch(() => []);
      const toComplete = (todos || []).filter(t => {
        if (t.status === 'completed') return false;
        const text = ((t.title || '') + ' ' + (t.description || '')).toLowerCase();
        return EMAIL_KEYWORDS.some(k => text.includes(k));
      });
      if (!toComplete.length) continue;
      await base44.asServiceRole.entities.TodoItem.bulkUpdate(toComplete.map(t => ({ id: t.id, status: 'completed' })));
      completed += toComplete.length;
    }

    // 5. Also complete open email tasks that NAME one of these recipients
    //    directly — tasks created for senders that aren't Contacts still get
    //    cleared the moment the user replies.
    try {
      const openTodos = await base44.asServiceRole.entities.TodoItem.filter({ status: 'pending' }, '-created_date', 300);
      const textMatch = (Array.isArray(openTodos) ? openTodos : (openTodos?.items || [])).filter(t => {
        const text = ((t.title || '') + ' ' + (t.description || '')).toLowerCase();
        return EMAIL_KEYWORDS.some(k => text.includes(k)) && [...recipientEmails].some(e => text.includes(e));
      });
      if (textMatch.length) {
        await base44.asServiceRole.entities.TodoItem.bulkUpdate(textMatch.map(t => ({ id: t.id, status: 'completed' })));
        completed += textMatch.length;
      }
    } catch (e) { console.error('gmailSentCleanup text-match error:', e.message); }

    console.log(`gmailSentCleanup: scanned ${ids.length} sent emails, matched ${contactIds.size} contacts, completed ${completed} tasks`);
    return Response.json({ success: true, sentScanned: ids.length, contactsMatched: contactIds.size, tasksCompleted: completed });
  } catch (err) {
    console.error('gmailSentCleanup error:', err);
    return Response.json({ error: err.message || 'Cleanup failed' }, { status: 500 });
  }
}