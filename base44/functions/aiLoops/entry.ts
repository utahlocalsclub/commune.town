import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { runLoop, applyActions, nextRunAt } from '../../shared/aiLoopEngine.ts';

// User actions on their own loops: run now, approve/reject a proposal, rate an auto-run.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { action, loopId, runId, decision, feedback } = await req.json().catch(() => ({}));
    const svc = base44.asServiceRole;
    const now = new Date().toISOString();

    if (action === 'schedule') {
      // Recompute next run after the user saves the loop.
      const loop = await base44.entities.AILoop.get(loopId).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!loop) return Response.json({ error: 'Loop not found' }, { status: 404 });
      await svc.entities.AILoop.update(loop.id, { next_run_at: nextRunAt(loop) });
      return Response.json({ ok: true });
    }

    if (action === 'run') {
      const loop = await base44.entities.AILoop.get(loopId).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!loop) return Response.json({ error: 'Loop not found' }, { status: 404 });
      const run = await runLoop(svc, loop, 'manual');
      return Response.json({ run });
    }

    if (action === 'decide') {
      const run = await base44.entities.AILoopRun.get(runId).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
      if (!run || (run.user_id !== user.id && user.role !== 'admin')) return Response.json({ error: 'Run not found' }, { status: 404 });
      const loop = await svc.entities.AILoop.get(run.loop_id).catch(() => null);
      const note = String(feedback || '').slice(0, 500);
      const learn = (source, text) => loop && svc.entities.AILoop.update(loop.id, {
        learnings: [...(loop.learnings || []), { source, text, ts: now }].slice(-40),
        ...(source === 'approved' ? { approved_count: (loop.approved_count || 0) + 1 } : {}),
        ...(source === 'rejected' ? { rejected_count: (loop.rejected_count || 0) + 1 } : {}),
      });

      if (decision === 'approve' || decision === 'reject') {
        if (run.status !== 'pending_approval') return Response.json({ error: 'Already decided' }, { status: 400 });
        if (decision === 'approve') {
          const ids = await applyActions(svc, run, run.user_id);
          await svc.entities.AILoopRun.update(run.id, { status: 'approved', applied_task_ids: ids, feedback: note, decided_at: now });
          await learn('approved', `User approved: "${run.summary?.slice(0, 160)}"${note ? ` — note: ${note}` : ''}`);
        } else {
          await svc.entities.AILoopRun.update(run.id, { status: 'rejected', feedback: note, decided_at: now });
          await learn('rejected', `User rejected: "${run.summary?.slice(0, 160)}"${note ? ` — reason: ${note}` : ''}`);
        }
        return Response.json({ ok: true });
      }
      if (decision === 'good' || decision === 'bad') {
        await svc.entities.AILoopRun.update(run.id, { rating: decision, feedback: note });
        await learn('rated', `User rated an automatic run ${decision}: "${run.summary?.slice(0, 160)}"${note ? ` — ${note}` : ''}`);
        return Response.json({ ok: true });
      }
      return Response.json({ error: 'Unknown decision' }, { status: 400 });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('aiLoops error:', error?.message || error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}