import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { processEnrollment, applyReplyOutcome, checkReply } from '../../shared/nurtureEngine.ts';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';

// Queue processor. The "Process Nurture Queue" workflow ticks every 5 minutes;
// this function releases every enrollment whose next_step_at has arrived, then
// sweeps recent sends for replies so a sequence stops (and shows "Replied") as
// soon as the contact answers, instead of waiting for the next scheduled touch.
//
// SELECTION MATTERS: the queue must be read EARLIEST-DUE FIRST and filtered to
// what is actually due. Reading the newest rows (descending sort, no date
// filter) meant a batch of 150 skipped its oldest members entirely and pulled
// only rows whose time had not come — so nothing was ever sent.
const PER_RUN_MAX = 50;
const FETCH_LIMIT = 200;
const REPLY_SWEEP_MAX = 15;
const REPLY_RECHECK_MS = 15 * 60000;

export default async function processNurtureQueue(req) {
  try {
    const base44 = createClientFromRequest(req);

    // The scheduled workflow calls this as its creator (an admin); the app's
    // "Run now" button calls it as the signed-in user. Only a signed-in
    // non-admin is refused — a scheduled run has no user context at all.
    const caller = await base44.auth.me().catch(() => null);
    if (caller && caller.role !== 'admin') {
      return Response.json({ error: 'Only an admin can run the workflow queue' }, { status: 403 });
    }

    const body = await req.json().catch(() => ({}));
    const force = body?.force === true;
    const now = new Date();

    // Cadence: the workflow ticks every 5 minutes; the app's queue setting can
    // slow that down. The fastest requested setting wins, so one user's slower
    // cadence never holds back another's queue. "Run now" ignores it.
    const settingsRes = await base44.asServiceRole.entities.QueueSettings
      .list('-updated_date', 20)
      .catch(() => []);
    const settingsRows = Array.isArray(settingsRes) ? settingsRes : settingsRes?.items || [];
    const configured = settingsRows
      .map((r) => Number(r.process_every_minutes))
      .filter((n) => Number.isFinite(n) && n >= 5);
    const intervalMinutes = Math.max(5, Math.min(configured.length ? Math.min(...configured) : 5, 240));

    const lastRunMs = settingsRows[0]?.last_run_at ? new Date(settingsRows[0].last_run_at).getTime() : 0;
    const minutesSince = lastRunMs ? (now.getTime() - lastRunMs) / 60000 : Infinity;
    if (!force && minutesSince < intervalMinutes) {
      return Response.json({
        success: true,
        skipped: 'not_due',
        checks_every_minutes: intervalMinutes,
        next_check_in_minutes: Math.max(0, Math.round(intervalMinutes - minutesSince)),
      });
    }

    // ---- 1. Release everything that is due, oldest first ----
    const dueRes = await base44.asServiceRole.entities.WorkflowEnrollment
      .filter({ status: 'active', next_step_at: { $lte: now.toISOString() } }, 'next_step_at', FETCH_LIMIT)
      .catch((e) => {
        console.error('processNurtureQueue due-query failed:', e?.message || e);
        return [];
      });
    const dueAll = Array.isArray(dueRes) ? dueRes : dueRes?.items || [];

    // Only enrollments whose owner has their own Gmail (or is the app owner,
    // whose shared mailbox is theirs). Others stay queued and are not sent
    // from someone else's account.
    const due = [];
    let skippedNoConnection = 0;
    for (const e of dueAll) {
      const conn = await resolveActingConnection(base44, 'gmail', e.user_id);
      if (!conn) { skippedNoConnection++; continue; }
      due.push(e);
      if (due.length >= PER_RUN_MAX) break;
    }

    let processed = 0, sent = 0, stopped = 0, failed = 0, skipped = 0;
    for (const e of due) {
      try {
        const r = await processEnrollment(base44, e);
        if (r?.status === 'skipped') { skipped++; continue; }
        processed++;
        if (r.status === 'stopped' || r.status === 'completed') stopped++;
        else if (r.status === 'failed') failed++;
        else sent++;
      } catch (err) {
        console.error('processEnrollment error:', err?.message || err);
        failed++;
      }
    }

    // ---- 2. Sweep recent sends for replies ----
    // Bounded per run: only enrollments we emailed, not yet marked replied, and
    // not checked in the last 15 minutes. Oldest check first so every contact in
    // a large list is covered in rotation.
    let repliesFound = 0;
    try {
      const activeRes = await base44.asServiceRole.entities.WorkflowEnrollment
        .filter({ status: 'active' }, '-last_sent_at', 80)
        .catch(() => []);
      const activeRows = Array.isArray(activeRes) ? activeRes : activeRes?.items || [];
      const cutoff = now.getTime() - REPLY_RECHECK_MS;
      const candidates = activeRows
        .filter((e) => e.last_sent_at && !e.last_reply_at)
        .filter((e) => !e.last_reply_check_at || new Date(e.last_reply_check_at).getTime() < cutoff)
        .sort((a, b) => new Date(a.last_reply_check_at || a.last_sent_at).getTime() - new Date(b.last_reply_check_at || b.last_sent_at).getTime());

      let replyChecks = 0;
      for (const enrollment of candidates) {
        if (replyChecks >= REPLY_SWEEP_MAX) break;
        try {
          const conn = await resolveActingConnection(base44, 'gmail', enrollment.user_id);
          if (!conn) continue;
          replyChecks++;
          const contact = await base44.asServiceRole.entities.Contact
            .get(enrollment.contact_id)
            .catch(() => null);
          if (!contact?.email) continue;
          const replied = await checkReply(base44, enrollment, contact);
          if (replied) {
            const automation = enrollment.automation_id
              ? await base44.asServiceRole.entities.Automation.get(enrollment.automation_id).catch(() => null)
              : null;
            await applyReplyOutcome(base44, enrollment, contact, automation);
            repliesFound++;
          } else {
            await base44.asServiceRole.entities.WorkflowEnrollment
              .update(enrollment.id, { last_reply_check_at: new Date().toISOString() })
              .catch(() => {});
          }
        } catch (err) {
          console.error('reply sweep error:', enrollment.id, err?.message || err);
        }
      }
    } catch (err) {
      console.error('reply sweep failed:', err?.message || err);
    }

    // ---- 3. Record the run so the cadence throttle (and the UI) knows ----
    const summary = `${processed} released · ${sent} sent · ${repliesFound} repl${repliesFound === 1 ? 'y' : 'ies'}`;
    try {
      if (settingsRows[0]?.id) {
        await base44.asServiceRole.entities.QueueSettings.update(settingsRows[0].id, {
          last_run_at: new Date().toISOString(),
          last_run_summary: summary,
        });
      } else {
        await base44.asServiceRole.entities.QueueSettings.create({
          process_every_minutes: intervalMinutes,
          last_run_at: new Date().toISOString(),
          last_run_summary: summary,
        });
      }
    } catch (e) {
      console.error('QueueSettings write failed:', e?.message || e);
    }

    console.log(`processNurtureQueue: due=${due.length} processed=${processed} sent=${sent} stopped=${stopped} failed=${failed} skipped=${skipped} skippedNoConnection=${skippedNoConnection} replies=${repliesFound}`);
    return Response.json({
      success: true,
      checks_every_minutes: intervalMinutes,
      due: due.length,
      processed, sent, stopped, failed, skipped,
      skipped_no_connection: skippedNoConnection,
      replies: repliesFound,
    });
  } catch (error) {
    console.error('processNurtureQueue error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}