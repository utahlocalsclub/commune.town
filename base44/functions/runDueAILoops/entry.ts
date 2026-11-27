import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { runLoop, nextRunAt } from '../../shared/aiLoopEngine.ts';

// Scheduled: runs every active loop whose time has come (max 5 per tick).
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    const svc = base44.asServiceRole;
    const now = new Date();
    const r = await svc.entities.AILoop.filter({ status: 'active', schedule: { $ne: 'manual' }, next_run_at: { $lte: now.toISOString() } }, 'next_run_at', 5);
    const due = Array.isArray(r) ? r : (r?.items || []);
    // Move each loop's clock forward first so a slow run can't fire twice.
    await Promise.all(due.map(l => svc.entities.AILoop.update(l.id, { next_run_at: nextRunAt(l, now) })));
    const results = await Promise.allSettled(due.map(l => runLoop(svc, l, 'scheduled')));
    const out = results.map((x, i) => ({ loop: due[i].name, ok: x.status === 'fulfilled', error: x.status === 'rejected' ? String(x.reason?.message || x.reason) : undefined }));
    out.filter(o => !o.ok).forEach(o => console.error('loop failed:', o.loop, o.error));
    return Response.json({ ran: out.length, results: out });
  } catch (error) {
    console.error('runDueAILoops error:', error?.message || error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}