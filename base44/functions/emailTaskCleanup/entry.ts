import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { resolveConnection } from '../../shared/resolveConnection.ts';
import { isNewsletterLike, isAutomatedNotification } from '../../shared/emailClassify.ts';

// Email-task cleanup — clears the stale "reply to email" task backlog:
//
//   1. Any open email task whose sender the user has ALREADY replied to in
//      Gmail (any message in SENT to that address) is completed.
//   2. Any open email task from a junk/automated sender (newsletter,
//      calendar invite, meeting notification, never-show rule) is DISMISSED
//      — cleared without counting as completed or overdue.
//
// Runs nightly right after dailyEmailSweep (the "Daily Email Sweep"
// workflow's second step) and can be invoked any time for a manual sweep.
// Uses the shared Gmail connection, so it processes this app's mailbox.
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

const EMAIL_KEYWORDS = ['reply to email', 'respond to meeting', 'review important email', 'review email', 'reply to', 'respond to'];
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export default async function emailTaskCleanup(req) {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;

    const conn = await resolveConnection(base44, 'gmail');
    if (!conn) return Response.json({ error: 'Gmail not connected' }, { status: 400 });
    const auth = { Authorization: `Bearer ${conn.accessToken}` };

    let userEmail = '';
    try {
      const pr = await fetch(`${GMAIL}/profile`, { headers: auth });
      if (pr.ok) userEmail = ((await pr.json()).emailAddress || '').toLowerCase();
    } catch {}
    if (!userEmail) return Response.json({ error: 'Could not read Gmail profile' }, { status: 500 });

    // 1. Open email tasks (all the open statuses in use).
    const tasks = [];
    for (const st of ['pending', 'in_progress', 'open']) {
      let page = await svc.entities.TodoItem.filter({ status: st }, '-created_date', 200).catch(() => []);
      tasks.push(...(Array.isArray(page) ? page : (page?.items || [])));
    }
    const emailTasks = tasks.filter(t => {
      const text = ((t.title || '') + ' ' + (t.description || '')).toLowerCase();
      return EMAIL_KEYWORDS.some(k => text.includes(k));
    });
    if (!emailTasks.length) {
      return Response.json({ success: true, scanned: 0, dismissed: 0, completed: 0 });
    }

    // 2. The user's never-show rules.
    const emailRules = await svc.entities.EmailRule.list('-created_date', 500).catch(() => []);
    const neverShow = new Set((emailRules || [])
      .filter(r => r.rule_type === 'never_show' && r.active)
      .map(r => (r.email_address || '').toLowerCase()));

    // 3. Classify each task by its sender.
    const dismissIds = [];
    const bySender = new Map(); // sender email -> [task ids]
    for (const t of emailTasks) {
      const text = (t.title || '') + ' ' + (t.description || '');
      const emails = [...new Set((text.match(EMAIL_RE) || []).map(e => e.toLowerCase()))]
        .filter(e => e !== userEmail);
      if (!emails.length) continue;
      const sender = emails[0];
      if (neverShow.has(sender) || isNewsletterLike(sender, t.title || '', '', []) || isAutomatedNotification(sender, t.title || '')) {
        dismissIds.push(t.id);
        continue;
      }
      if (!bySender.has(sender)) bySender.set(sender, []);
      bySender.get(sender).push(t.id);
    }

    // 4. Reply detection — one SENT search per unique sender (capped).
    const completeIds = [];
    const senders = [...bySender.keys()].slice(0, 200);
    for (const sender of senders) {
      try {
        const rr = await fetch(`${GMAIL}/messages?maxResults=1&q=${encodeURIComponent(`in:sent to:${sender}`)}`, { headers: auth });
        if (rr.ok && (((await rr.json()).messages) || []).length > 0) {
          completeIds.push(...bySender.get(sender));
        }
      } catch (e) { console.error('cleanup reply check failed:', sender, e.message); }
    }

    // 5. Apply — bulk, best-effort.
    if (dismissIds.length) {
      try {
        await svc.entities.TodoItem.bulkUpdate(dismissIds.map(id => ({ id, status: 'dismissed' })));
      } catch (e) { console.error('cleanup dismiss failed:', e.message); }
    }
    if (completeIds.length) {
      try {
        await svc.entities.TodoItem.bulkUpdate(completeIds.map(id => ({ id, status: 'completed' })));
      } catch (e) { console.error('cleanup complete failed:', e.message); }
    }

    const results = {
      success: true,
      scanned: emailTasks.length,
      dismissed: dismissIds.length,
      completed: completeIds.length,
      sendersChecked: senders.length,
      stillOpen: emailTasks.length - dismissIds.length - completeIds.length,
    };
    console.log('emailTaskCleanup done:', JSON.stringify(results));
    return Response.json(results);
  } catch (err) {
    console.error('emailTaskCleanup error:', err);
    return Response.json({ error: err.message || 'Cleanup failed' }, { status: 500 });
  }
}