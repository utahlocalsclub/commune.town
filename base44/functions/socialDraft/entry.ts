import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import {
  applyClassification,
  approveWithNonce,
  claimAndPublish,
  contentKeysFrom,
  issueConfirm,
  userCanAccessDraft,
  wantsAutoPost,
} from '../../shared/socialDraftGate.ts';

function asArr(value) {
  return Array.isArray(value) ? value : (value?.items || []);
}

async function loadDraft(base44, id) {
  if (!id) return null;
  return await base44.asServiceRole.entities.PendingMessage.get(id).catch(() => null);
}

async function saveContent(base44, draft, body) {
  const patch = contentKeysFrom(body);
  if (!Object.keys(patch).length) return draft;
  return await base44.asServiceRole.entities.PendingMessage.update(draft.id, patch);
}

// Auto-post is only for a draft the classifier has cleared. Medical drafts
// stay pending even when autonomy level is 3 or the workflow is set to auto.
async function maybeAutoPost(base44, draft, user) {
  if (!draft || draft.channel !== 'social' || draft.status !== 'pending') return { skipped: 'not_pending' };
  if (draft.scheduled_for && new Date(draft.scheduled_for).getTime() > Date.now()) return { skipped: 'scheduled' };
  const applied = await applyClassification(base44, draft, { useLlm: true });
  const auto = await wantsAutoPost(base44, applied.draft, applied.classification);
  if (!auto.yes || !applied.decision?.ok || applied.decision.via !== 'auto') {
    return { skipped: auto.via || 'held', draft: applied.draft };
  }
  const posted = await claimAndPublish(base44, applied.draft, user || null);
  return { ...posted, via: auto.via, draft: posted.draft || applied.draft };
}

export default async function socialDraft(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'classify';

    if (action === 'release_due') {
      if (user && user.role !== 'admin') {
        return Response.json({ error: 'Only the scheduler can release due social drafts' }, { status: 403 });
      }
      const now = new Date().toISOString();
      const pending = asArr(await base44.asServiceRole.entities.PendingMessage
        .filter({ channel: 'social', status: 'pending' }, 'scheduled_for', 100)
        .catch(() => []));
      const sending = asArr(await base44.asServiceRole.entities.PendingMessage
        .filter({ channel: 'social', status: 'sending' }, '-updated_date', 20)
        .catch(() => []));
      let reset = 0;
      for (const row of sending) {
        const claimed = new Date(row.publish_claimed_at || row.updated_date || 0).getTime();
        if (Date.now() - claimed > 2 * 60 * 1000) {
          await base44.asServiceRole.entities.PendingMessage.update(row.id, { status: 'pending', publish_claimed_at: '' }).catch(() => {});
          reset++;
        }
      }
      const due = pending.filter((row) => row.scheduled_for && row.scheduled_for <= now).slice(0, 20);
      const results = [];
      for (const row of due) {
        const applied = await applyClassification(base44, row, { useLlm: true });
        // Due items post only when the gate says so. A medical draft still
        // needs method "in_app_confirm". Level 3 and review scores do not count.
        if (!applied.decision?.ok) {
          results.push({ id: row.id, held: true });
          continue;
        }
        const posted = await claimAndPublish(base44, applied.draft, null);
        results.push({ id: row.id, ok: posted.ok, error: posted.error || '' });
      }
      return Response.json({ ok: true, reset, released: results });
    }

    const draft = await loadDraft(base44, body.id);
    if (!draft || draft.channel !== 'social') {
      return Response.json({ error: 'Social draft not found' }, { status: 404 });
    }
    if (user && !(await userCanAccessDraft(base44, user, draft))) {
      return Response.json({ error: 'Social draft not found' }, { status: 404 });
    }
    if (!user && action !== 'sync') {
      return Response.json({ error: 'Sign in to review this draft' }, { status: 401 });
    }

    let current = draft;
    if (action === 'save' || action === 'send' || action === 'issue_confirm' || action === 'approve') {
      current = await saveContent(base44, current, body);
    }

    if (action === 'issue_confirm') {
      const result = await issueConfirm(base44, req, user, current, body);
      return Response.json(result.body, { status: result.status });
    }

    if (action === 'approve') {
      const result = await approveWithNonce(base44, req, user, current, body);
      return Response.json(result.body, { status: result.status });
    }

    if (action === 'sync') {
      const auto = await maybeAutoPost(base44, current, user);
      return Response.json({ ok: true, draft: auto.draft || current, auto });
    }

    if (action === 'send') {
      const posted = await claimAndPublish(base44, current, user);
      const status = posted.ok ? 200 : (posted.needs_human_review ? 403 : 400);
      return Response.json({
        ok: !!posted.ok,
        error: posted.error || '',
        needs_human_review: !!posted.needs_human_review,
        id: posted.id || null,
        draft: posted.draft || current,
      }, { status });
    }

    const applied = await applyClassification(base44, current, { useLlm: action === 'save' });
    return Response.json({ ok: true, draft: applied.draft, decision: applied.decision });
  } catch (err) {
    console.error('socialDraft error:', err?.message || err);
    return Response.json({ error: 'Social draft check failed. Nothing was published.', needs_human_review: true }, { status: 403 });
  }
}
