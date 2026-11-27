import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';
import { actingAccountId, onlyOwned } from '../../shared/accountScope.ts';
import { isNewsletterLike, isAutomatedNotification } from '../../shared/emailClassify.ts';
import { getHeader, emailOf } from '../../shared/gmailHelpers.ts';

// Nightly email sweep (runs at 1 AM). Scans the inbox for emails from the
// last two days and, for every email the user has NOT replied to, creates a
// "Reply to email" task. Never creates a task for an email that already has
// a reply in Gmail SENT, never duplicates an existing open task, and skips
// newsletters/automated senders — auto-adding them to the "never show" email
// rule list so they stay quiet forever. Also completes stale reply-tasks for
// senders the user HAS since replied to.
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

const REPLY_KEYWORDS = ['reply to email', 'reply to', 'respond to', 'review important email', 'review email', 'respond to meeting'];

export default async function dailyEmailSweep(req) {
  try {
    const base44 = createClientFromRequest(req);

    const ownerId = await actingAccountId(base44);
    const conn = await resolveActingConnection(base44, 'gmail', ownerId);
    if (!conn) return Response.json({ skipped: true, reason: 'Gmail not connected for this account' });
    const auth = { Authorization: `Bearer ${conn.accessToken}` };

    // User's own address — so their own sent mail is never treated as incoming.
    let userEmail = '';
    try {
      const pr = await fetch(`${GMAIL}/profile`, { headers: auth });
      if (pr.ok) userEmail = ((await pr.json()).emailAddress || '').toLowerCase();
    } catch {}

    // 1. Inbox messages from the last 2 days (read or unread — the question is
    //    only whether the user has ANSWERED them).
    const q = userEmail ? `in:inbox newer_than:2d -from:${userEmail}` : 'in:inbox newer_than:2d';
    const listRes = await fetch(`${GMAIL}/messages?maxResults=60&q=${encodeURIComponent(q)}`, { headers: auth });
    if (!listRes.ok) {
      const err = await listRes.text();
      console.error('dailyEmailSweep list failed:', listRes.status, err);
      return Response.json({ error: 'Gmail list failed' }, { status: 500 });
    }
    const ids = (((await listRes.json()).messages || [])).map(m => m.id);

    // 2. Load rules, open tasks, and contacts once for the whole sweep.
    const emailRules = onlyOwned(await base44.asServiceRole.entities.EmailRule.list('-created_date', 500).catch(() => []), ownerId);
    const neverShow = new Set((emailRules || []).filter(r => r.rule_type === 'never_show' && r.active).map(r => (r.email_address || '').toLowerCase()));
    const alwaysShow = new Set((emailRules || []).filter(r => r.rule_type === 'always_show_until_replied' && r.active).map(r => (r.email_address || '').toLowerCase()));

    let openTodos = onlyOwned(await base44.asServiceRole.entities.TodoItem.filter({ status: 'pending', created_by_id: ownerId }, '-created_date', 200).catch(() => []), ownerId);
    const completedIds = new Set();

    const contacts = onlyOwned(await base44.asServiceRole.entities.Contact.filter({ created_by_id: ownerId }, '-updated_date', 2000).catch(() => []), ownerId);
    const contactByEmail = {};
    contacts.forEach(c => {
      [c.email, c.email_secondary, ...((c.additional_emails) || [])].forEach(e => {
        if (e) contactByEmail[e.trim().toLowerCase()] = c;
      });
    });

    const results = { scanned: ids.length, replied: 0, skippedRule: 0, newsletterRulesAdded: 0, tasksCreated: 0, staleTasksCompleted: 0 };

    for (const id of ids) {
      try {
        const mh = ['From', 'Subject', 'Date'].map(h => `metadataHeaders=${encodeURIComponent(h)}`).join('&');
        const mr = await fetch(`${GMAIL}/messages/${id}?format=metadata&${mh}`, { headers: auth });
        if (!mr.ok) continue;
        const msg = await mr.json();
        const from = getHeader(msg.payload, 'From');
        const subject = getHeader(msg.payload, 'Subject') || '(no subject)';
        const fromEmail = emailOf(from);
        const fromName = (String(from).split('<')[0] || '').trim().replace(/"/g, '') || fromEmail;
        const labelIds = msg.labelIds || [];
        const dateStr = getHeader(msg.payload, 'Date');
        const msgDate = dateStr ? new Date(dateStr) : new Date();

        if (!fromEmail || fromEmail === userEmail) continue;

        // 3. Newsletter / automated sender → auto-add to the "never notify"
        //    list so future sweeps (and triage) skip them automatically.
        if (isNewsletterLike(fromEmail, subject, '', labelIds) || isAutomatedNotification(fromEmail, subject)) {
          if (!neverShow.has(fromEmail)) {
            neverShow.add(fromEmail);
            try {
              await base44.asServiceRole.entities.EmailRule.create({
                rule_type: 'never_show',
                email_address: fromEmail,
                label: 'Auto: newsletter/automated',
                active: true,
              });
              results.newsletterRulesAdded++;
            } catch (e) { console.error('sweep rule create error:', e.message); }
          }
          continue;
        }

        // 4. User rules: never-show senders are skipped; always-show senders
        //    always get a task (until replied).
        if (neverShow.has(fromEmail)) { results.skippedRule++; continue; }
        const force = alwaysShow.has(fromEmail);

        // 5. Reply detection — search SENT for any message to this sender
        //    after (roughly) when their email arrived. If found, the email is
        //    answered: no task, and any stale reply-task gets completed.
        const after = new Date(msgDate.getTime() - 24 * 3600 * 1000);
        const afterStr = `${after.getUTCFullYear()}/${after.getUTCMonth() + 1}/${after.getUTCDate()}`;
        let replied = false;
        try {
          const rr = await fetch(`${GMAIL}/messages?maxResults=1&q=${encodeURIComponent(`in:sent to:${fromEmail} after:${afterStr}`)}`, { headers: auth });
          if (rr.ok) replied = (((await rr.json()).messages) || []).length > 0;
        } catch {}
        if (replied) {
          results.replied++;
          const stale = openTodos.filter(t => {
            if (completedIds.has(t.id) || t.status !== 'pending') return false;
            const text = ((t.title || '') + ' ' + (t.description || '')).toLowerCase();
            return REPLY_KEYWORDS.some(k => text.includes(k)) && text.includes(fromEmail);
          });
          for (const t of stale) {
            try {
              await base44.asServiceRole.entities.TodoItem.update(t.id, { status: 'completed' });
              completedIds.add(t.id);
              results.staleTasksCompleted++;
            } catch (e) { console.error('sweep stale complete error:', e.message); }
          }
          continue;
        }

        // 6. Dedupe — an open task already covering this sender/subject means
        //    no second task (this is what stops repeat nagging).
        const subjBase = subject.replace(/^re:\s*/i, '').slice(0, 40).toLowerCase();
        const hasOpen = openTodos.some(t => {
          if (completedIds.has(t.id)) return false;
          const text = ((t.title || '') + ' ' + (t.description || '')).toLowerCase();
          return text.includes(fromEmail) || (subjBase.length > 8 && text.includes(subjBase));
        });
        if (hasOpen) continue;

        // 7. Create the "reply to this email" task.
        const contact = contactByEmail[fromEmail] || null;
        try {
          await base44.asServiceRole.entities.TodoItem.create({
            title: `Reply to email: ${subject.slice(0, 60)}`,
            description: `${fromName} <${fromEmail}> emailed you${dateStr ? ` on ${new Date(dateStr).toLocaleDateString('en-US')}` : ''} and no reply has been sent yet.\n\nSubject: ${subject}`,
            status: 'pending',
            due_date: new Date().toISOString(),
            priority: force ? 'high' : 'medium',
            contact_id: contact?.id || null,
            contact_name: contact?.name || fromName,
          });
          results.tasksCreated++;
        } catch (e) { console.error('sweep task create error:', e.message); }
      } catch (e) {
        console.error('sweep message error:', e.message);
      }
    }

    console.log('dailyEmailSweep done:', JSON.stringify(results));
    return Response.json({ success: true, ...results });
  } catch (err) {
    console.error('dailyEmailSweep error:', err);
    return Response.json({ error: err.message || 'Sweep failed' }, { status: 500 });
  }
}