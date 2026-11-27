import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';
import { onlyOwned } from '../../shared/accountScope.ts';

// Cleans up email activities and tasks that the user has already replied to,
// deduplicates redundant email activities, and applies EmailRule settings
// (never_show / always_show_until_replied). Runs across Activities, TodoItems,
// and any linked CalendarEvents so the cleanup is uniform site-wide.

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

function extractEmail(text) {
  if (!text) return '';
  const m = text.match(/<([^>]+)>/);
  if (m) return m[1].trim().toLowerCase();
  const m2 = text.match(/[\w.+-]+@[\w.-]+\.\w+/);
  if (m2) return m2[0].toLowerCase();
  return '';
}

export default async function cleanupEmailActivities(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // 1. Fetch Gmail sent items to know which emails have been replied to
    const sentTo = new Map(); // email_address -> [timestamps]
    try {
      const conn = await resolveActingConnection(base44, 'gmail', user.id);
      if (conn?.accessToken) {
        const auth = { Authorization: `Bearer ${conn.accessToken}` };
        const since = Math.floor((Date.now() - 30 * 86400000) / 1000);
        const listRes = await fetch(`${GMAIL}/messages?maxResults=100&q=in:sent+newer:${since}`, { headers: auth });
        if (listRes.ok) {
          const listJson = await listRes.json();
          for (const msg of (listJson.messages || []).slice(0, 100)) {
            try {
              const mr = await fetch(`${GMAIL}/messages/${msg.id}?format=metadata&metadataHeaders=To&metadataHeaders=Date`, { headers: auth });
              if (mr.ok) {
                const mj = await mr.json();
                const toHeader = (mj.payload?.headers || []).find(h => h.name.toLowerCase() === 'to')?.value || '';
                const dateHeader = (mj.payload?.headers || []).find(h => h.name.toLowerCase() === 'date')?.value || '';
                const toEmail = extractEmail(toHeader);
                if (toEmail) {
                  if (!sentTo.has(toEmail)) sentTo.set(toEmail, []);
                  sentTo.get(toEmail).push(dateHeader ? new Date(dateHeader).getTime() : Date.now());
                }
              }
            } catch (e) { /* skip individual message */ }
          }
        }
      }
    } catch (e) { console.error('Gmail sent fetch error:', e.message); }

    // 2. Load EmailRules
    const rules = onlyOwned(await base44.asServiceRole.entities.EmailRule.filter({ created_by_id: user.id }, '-created_date', 500).catch(() => []), user.id);
    const neverShow = new Set((rules || []).filter(r => r.rule_type === 'never_show' && r.active).map(r => (r.email_address || '').toLowerCase()));
    const alwaysShow = new Set((rules || []).filter(r => r.rule_type === 'always_show_until_replied' && r.active).map(r => (r.email_address || '').toLowerCase()));

    // 3. Load all email activities + email-type todos
    const [activities, todos] = await Promise.all([
      base44.asServiceRole.entities.Activity.filter({ created_by_id: user.id }, '-created_date', 2000).catch(() => []),
      base44.asServiceRole.entities.TodoItem.filter({ created_by_id: user.id }, '-created_date', 500).catch(() => []),
    ]);

    const emailActivities = (activities || []).filter(a => a.type === 'email');
    const emailTodos = (todos || []).filter(t => {
      const text = ((t.title || '') + ' ' + (t.description || '')).toLowerCase();
      return text.includes('reply to email') || text.includes('respond to meeting') || text.includes('review important email') || text.includes('review email') || text.includes('reply to');
    });

    let deletedActivities = 0, deletedTodos = 0, deduplicated = 0, rulesApplied = 0;

    // Helper: resolve email address for an activity/todo
    async function resolveEmail(item, isActivity) {
      let emailAddr = extractEmail(item.description || '');
      if (!emailAddr && isActivity && item.contact_id) {
        try {
          const c = await base44.asServiceRole.entities.Contact.get(item.contact_id);
          if (c?.email) emailAddr = c.email.toLowerCase();
          else if (c?.email_secondary) emailAddr = c.email_secondary.toLowerCase();
        } catch {}
      }
      if (!emailAddr && !isActivity && item.contact_id) {
        try {
          const c = await base44.asServiceRole.entities.Contact.get(item.contact_id);
          if (c?.email) emailAddr = c.email.toLowerCase();
          else if (c?.email_secondary) emailAddr = c.email_secondary.toLowerCase();
        } catch {}
      }
      return emailAddr;
    }

    // Helper: has the user replied to this email after the item was created?
    function hasReplied(emailAddr, createdAt) {
      const sentDates = sentTo.get(emailAddr) || [];
      const itemTime = createdAt ? new Date(createdAt).getTime() : 0;
      return sentDates.some(d => d > itemTime - 60000); // 1 min tolerance
    }

    // 4. Process email activities — delete if replied or blocked by rule
    for (const a of emailActivities) {
      if (a.status === 'completed' && !a.subject?.includes('Reply to')) continue; // keep completed non-reply activities

      const emailAddr = await resolveEmail(a, true);
      if (!emailAddr) continue;

      // never_show rule — remove all activities from this address
      if (neverShow.has(emailAddr)) {
        try { await base44.asServiceRole.entities.Activity.delete(a.id); deletedActivities++; rulesApplied++; } catch {}
        continue;
      }

      // Delete if user has already replied
      if (hasReplied(emailAddr, a.created_date)) {
        try { await base44.asServiceRole.entities.Activity.delete(a.id); deletedActivities++; } catch {}
        continue;
      }
    }

    // 5. Process email todos — delete if replied or blocked by rule
    for (const t of emailTodos) {
      if (t.status === 'completed') continue;

      const emailAddr = await resolveEmail(t, false);
      if (!emailAddr) continue;

      // never_show rule
      if (neverShow.has(emailAddr)) {
        try { await base44.asServiceRole.entities.TodoItem.delete(t.id); deletedTodos++; rulesApplied++; } catch {}
        continue;
      }

      // always_show_until_replied — keep the todo if NOT yet replied (don't delete)
      if (alwaysShow.has(emailAddr) && !hasReplied(emailAddr, t.created_date)) {
        continue; // keep this todo active
      }

      // Delete if user has already replied
      if (hasReplied(emailAddr, t.created_date)) {
        try { await base44.asServiceRole.entities.TodoItem.delete(t.id); deletedTodos++; } catch {}
      }
    }

    // 6. Deduplicate email activities (same subject + contact_id, keep most recent)
    const seen = new Map();
    const toDedupe = emailActivities.filter(a => a.status !== 'completed');
    for (const a of toDedupe) {
      const key = `${(a.subject || '').toLowerCase().trim()}__${a.contact_id || ''}`;
      if (!seen.has(key)) {
        seen.set(key, a);
      } else {
        const existing = seen.get(key);
        const aDate = a.created_date ? new Date(a.created_date).getTime() : 0;
        const eDate = existing.created_date ? new Date(existing.created_date).getTime() : 0;
        const older = aDate > eDate ? existing : a;
        const newer = aDate > eDate ? a : existing;
        try { await base44.asServiceRole.entities.Activity.delete(older.id); deduplicated++; } catch {}
        seen.set(key, newer);
      }
    }

    // 7. Deduplicate email todos (same title + contact_id, keep most recent)
    const seenTodos = new Map();
    const todosToDedupe = emailTodos.filter(t => t.status !== 'completed');
    for (const t of todosToDedupe) {
      const key = `${(t.title || '').toLowerCase().trim()}__${t.contact_id || ''}`;
      if (!seenTodos.has(key)) {
        seenTodos.set(key, t);
      } else {
        const existing = seenTodos.get(key);
        const tDate = t.created_date ? new Date(t.created_date).getTime() : 0;
        const eDate = existing.created_date ? new Date(existing.created_date).getTime() : 0;
        const older = tDate > eDate ? existing : t;
        const newer = tDate > eDate ? t : existing;
        try { await base44.asServiceRole.entities.TodoItem.delete(older.id); deduplicated++; } catch {}
        seenTodos.set(key, newer);
      }
    }

    const totalCleaned = deletedActivities + deletedTodos + deduplicated;
    return Response.json({
      success: true,
      deletedActivities,
      deletedTodos,
      deduplicated,
      rulesApplied,
      sentEmailsChecked: sentTo.size,
      totalCleaned,
      message: totalCleaned > 0
        ? `Cleaned up ${totalCleaned} item${totalCleaned === 1 ? '' : 's'}: ${deletedActivities} replied email${deletedActivities === 1 ? '' : 's'} removed, ${deletedTodos} completed task${deletedTodos === 1 ? '' : 's'} removed, ${deduplicated} duplicate${deduplicated === 1 ? '' : 's'} merged.`
        : 'Everything is clean — no replied or duplicate email tasks found.',
    });
  } catch (err) {
    console.error('cleanupEmailActivities error:', err);
    return Response.json({ error: err.message || 'Cleanup failed' }, { status: 500 });
  }
}