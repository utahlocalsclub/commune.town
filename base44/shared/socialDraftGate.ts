// Server-side medical gate for PendingMessage channel "social".
// Classification and approval fields are written here with the service role.
// Clients cannot write those fields (field rules). A review score is ignored.

import {
  classifySocialContent,
  contentFingerprint,
  mergeLlmSignal,
  publishDecision,
  textFromParts,
} from './medicalContentClassify.js';
import { allowsAuto, classifyCaller, confirmStillValid, CONFIRM_TTL_MS } from './medicalApproval.js';
import { resolveActingConnection } from './resolveConnection.ts';
import { connectorForPlatform, publishSocialPost } from './socialPublish.ts';

const CONTENT_KEYS = ['body', 'subject', 'hashtags', 'media_text', 'media_alt', 'page_id', 'image_url', 'scheduled_for', 'platform', 'auto_post', 'link', 'author_urn'];

function asArr(value) {
  return Array.isArray(value) ? value : (value?.items || []);
}

export function partsFromDraft(draft) {
  return {
    body: draft?.body || '',
    subject: draft?.subject || '',
    hashtags: draft?.hashtags || '',
    media_text: draft?.media_text || '',
    media_alt: draft?.media_alt || '',
    link: draft?.link || '',
    attachments: draft?.attachments || [],
  };
}

function sameAccount(auto, draft) {
  if (!auto) return false;
  const owner = draft.owner_user_id || draft.created_by_id;
  if (draft.team_id && auto.team_id && draft.team_id === auto.team_id) return true;
  if (owner && auto.created_by_id === owner) return true;
  return false;
}

async function llmAdd(base44, text, deterministic) {
  if (!text || !String(text).trim() || deterministic.medical_flag) return deterministic;
  try {
    const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
      prompt: `You screen one social caption. Set medical true only if it mentions a treatment, drug, symptom, diagnosis, dose, prescription, clinician, telehealth visit, disease, or a claim about body function. Sleep, exercise, nutrition habits, and industry news without those are not medical. If unsure, set medical true.\n\nCaption:\n${String(text).slice(0, 4000)}\n\nJSON: { "medical": boolean, "reasons": string[] } with at most 4 short reasons.`,
      response_json_schema: {
        type: 'object',
        properties: {
          medical: { type: 'boolean' },
          reasons: { type: 'array', items: { type: 'string' } },
        },
      },
    });
    const parsed = res && typeof res === 'object' ? res : null;
    return mergeLlmSignal(deterministic, parsed);
  } catch (err) {
    return mergeLlmSignal(deterministic, { error: true });
  }
}

async function loadApprovals(base44, draftId) {
  const rows = await base44.asServiceRole.entities.SocialDraftApproval
    .filter({ draft_id: draftId }, '-created_date', 10)
    .catch(() => []);
  return asArr(rows);
}

export async function userCanAccessDraft(base44, user, draft) {
  if (!user?.id || !draft) return false;
  const owner = draft.owner_user_id || draft.created_by_id;
  if (owner && owner === user.id) return true;
  if (draft.created_by_id === user.id) return true;
  if (!draft.team_id) return false;
  if (user.team_id && user.team_id !== draft.team_id) return false;
  try {
    const team = await base44.asServiceRole.entities.Team.get(draft.team_id);
    if (!team) return false;
    return team.team_lead_id === user.id || (team.member_ids || []).includes(user.id);
  } catch (err) {
    return false;
  }
}

export function inAppCaller(req, user, body) {
  return classifyCaller({ headers: req.headers, user, body });
}

export async function applyClassification(base44, draft, { useLlm = false } = {}) {
  if (!draft || draft.channel !== 'social') return { draft, skipped: 'not_social' };
  const parts = partsFromDraft(draft);
  let classification = classifySocialContent(parts);
  if (useLlm) classification = await llmAdd(base44, textFromParts(parts), classification);
  const contentChanged = draft.content_hash !== classification.content_hash;
  if (!contentChanged && draft.medical_flag === true) {
    classification = mergeLlmSignal(classification, { medical: true, reasons: draft.medical_reasons || [] });
    classification.content_hash = contentFingerprint(parts);
    classification.classified_at = classification.classified_at || new Date().toISOString();
  }
  let approvals = await loadApprovals(base44, draft.id);
  if (contentChanged) {
    for (const row of approvals) {
      if (row.content_hash !== classification.content_hash && row.id) {
        await base44.asServiceRole.entities.SocialDraftApproval.delete(row.id).catch(() => {});
      }
    }
    approvals = approvals.filter((row) => row.content_hash === classification.content_hash);
  }
  const approval = approvals.find((row) => row.method === 'in_app_confirm' && row.approver_user_id && row.content_hash === classification.content_hash && !row.revoked) || null;
  const decision = publishDecision({ classification, approval, contentHash: classification.content_hash });
  const patch = {
    medical_flag: !!classification.medical_flag,
    medical_reasons: classification.medical_reasons || [],
    review_required: !!classification.review_required,
    classified_at: classification.classified_at,
    classifier_version: classification.classifier_version,
    content_hash: classification.content_hash,
    human_approved_by_id: approval ? approval.approver_user_id : '',
    human_approved_at: approval ? approval.approved_at : null,
    approved_content_hash: approval ? approval.content_hash : '',
  };
  const changed = CONTENT_WATCH.some((key) => JSON.stringify(draft[key] ?? null) !== JSON.stringify(patch[key] ?? null));
  let next = { ...draft, ...patch };
  if (changed && draft.id) {
    next = await base44.asServiceRole.entities.PendingMessage.update(draft.id, patch);
  }
  return { draft: next, classification, decision, approval, contentChanged };
}

const CONTENT_WATCH = ['medical_flag', 'medical_reasons', 'review_required', 'classified_at', 'classifier_version', 'content_hash', 'human_approved_by_id', 'human_approved_at', 'approved_content_hash'];

export async function wantsAutoPost(base44, draft, classification) {
  const context = {
    channel: 'social',
    medical: !!classification?.medical_flag,
    medical_flag: !!classification?.medical_flag,
    review_required: !!classification?.review_required,
    classifier_version: classification?.classifier_version || '',
  };
  if (classification?.medical_flag || classification?.review_required || !classification?.classifier_version) {
    return { yes: false, via: 'medical' };
  }
  const owner = draft.owner_user_id || draft.created_by_id;
  let profile = null;
  if (owner) {
    const list = await base44.asServiceRole.entities.AutonomyProfile
      .filter({ created_by_id: owner }, '-updated_date', 1)
      .catch(() => []);
    profile = asArr(list)[0] || null;
  }
  if (draft.auto_post === true && allowsAuto({ ...(profile || {}), task_autonomy: { ...(profile?.task_autonomy || {}), social: 'auto' } }, 'social', context)) {
    return { yes: true, via: 'auto_post' };
  }
  if (draft.automation_id) {
    const auto = await base44.asServiceRole.entities.Automation.get(draft.automation_id).catch(() => null);
    if (auto?.auto_send && sameAccount(auto, draft) && allowsAuto(profile, 'social', context)) {
      return { yes: true, via: 'automation' };
    }
  }
  if (allowsAuto(profile, 'social', context)) return { yes: true, via: 'autonomy' };
  return { yes: false, via: 'review' };
}

async function teamScheduledToken(base44, teamId, type) {
  const list = await base44.asServiceRole.entities.TeamConnection
    .filter({ team_id: teamId, service: type, active: true }, '-created_date', 1)
    .catch(() => []);
  const tc = asArr(list)[0];
  if (!tc) return null;
  try {
    const shared = await base44.asServiceRole.connectors.getConnection(type);
    if (shared?.accessToken) return { accessToken: shared.accessToken, source: 'team' };
  } catch (err) { /* no shared team consent */ }
  return null;
}

async function connectionFor(base44, draft, user) {
  const type = connectorForPlatform(draft.platform);
  if (!type) return { conn: null, error: 'Set platform to facebook, instagram, or linkedin' };
  if (user?.id) {
    const conn = await resolveActingConnection(base44, type, user.id, { requireWrite: true, logAction: 'published a social draft' });
    if (conn && conn.source !== 'shared') return { conn, error: '' };
    return { conn: null, error: 'No social connection for this login. Nothing was posted on another account.' };
  }
  if (draft.team_id) {
    const conn = await teamScheduledToken(base44, draft.team_id, type);
    if (conn) return { conn, error: '' };
    return { conn: null, error: 'This team has no connection for that platform. Nothing was posted.' };
  }
  const owner = draft.owner_user_id || draft.created_by_id;
  const conn = await resolveActingConnection(base44, type, owner, { requireWrite: true, logAction: 'published a social draft' });
  if (conn) return { conn, error: '' };
  return { conn: null, error: 'Scheduled post skipped: this login has no connector of its own. Send it from Today while signed in.' };
}

export async function claimAndPublish(base44, draft, user) {
  if (!draft?.id) return { ok: false, error: 'Draft not found' };
  if (draft.status === 'sent') return { ok: false, error: 'Already sent' };
  const applied = await applyClassification(base44, draft, { useLlm: false });
  if (!applied.decision?.ok) {
    return {
      ok: false,
      needs_human_review: true,
      error: 'This draft mentions a medical topic and needs a human confirm on Today before it can post.',
      draft: applied.draft,
    };
  }
  draft = applied.draft;
  const token = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  await base44.asServiceRole.entities.PendingMessage.update(draft.id, { status: 'sending', publish_claimed_at: token });
  const again = await base44.asServiceRole.entities.PendingMessage.get(draft.id);
  if (!again || again.publish_claimed_at !== token) return { ok: false, error: 'Another send is already in progress' };
  const { conn, error } = await connectionFor(base44, again, user);
  if (!conn) {
    await base44.asServiceRole.entities.PendingMessage.update(draft.id, { status: 'pending', error_message: error, publish_claimed_at: '' });
    return { ok: false, error };
  }
  const posted = await publishSocialPost(again.platform, conn.accessToken, again);
  if (!posted.ok) {
    await base44.asServiceRole.entities.PendingMessage.update(draft.id, { status: 'pending', error_message: posted.error || 'Publish failed', publish_claimed_at: '' });
    return { ok: false, error: posted.error || 'Publish failed' };
  }
  const saved = await base44.asServiceRole.entities.PendingMessage.update(draft.id, {
    status: 'sent',
    sent_date: new Date().toISOString(),
    error_message: '',
    publish_claimed_at: '',
  });
  return { ok: true, id: posted.id, draft: saved };
}

export async function issueConfirm(base44, req, user, draft, body) {
  const caller = inAppCaller(req, user, body || {});
  if (!caller.ok) return { status: 403, body: { error: 'Medical approval has to happen in the app, not from an assistant, automation, or MCP session.', caller: caller.kind } };
  const uiSession = String((body || {}).ui_session || '');
  if (uiSession.length < 16 || uiSession.length > 80) {
    return { status: 400, body: { error: 'Open Today in the app and approve from there.' } };
  }
  const applied = await applyClassification(base44, draft, { useLlm: false });
  if (applied.decision?.ok) {
    return { status: 200, body: { needed: false, draft: applied.draft } };
  }
  const nonce = crypto.randomUUID();
  const expires = new Date(Date.now() + CONFIRM_TTL_MS).toISOString();
  await base44.asServiceRole.entities.SocialDraftConfirm.create({
    user_id: user.id,
    draft_id: draft.id,
    content_hash: applied.classification.content_hash,
    ui_session: uiSession,
    nonce,
    expires_at: expires,
    used_at: null,
    team_id: draft.team_id || '',
  });
  return { status: 200, body: { needed: true, nonce, expires_at: expires, reasons: applied.classification.medical_reasons || [], draft: applied.draft } };
}

export async function approveWithNonce(base44, req, user, draft, body) {
  const caller = inAppCaller(req, user, body);
  if (!caller.ok) {
    return { status: 403, body: { error: 'A connected assistant, automation, or service cannot approve medical posts. Approve it on Today.', caller: caller.kind } };
  }
  const uiSession = String(body.ui_session || '');
  const nonce = String(body.confirm_nonce || '');
  if (!nonce || uiSession.length < 16) {
    return { status: 400, body: { error: 'Confirm the approval in the app. The confirm step expired or is missing.' } };
  }
  const applied = await applyClassification(base44, draft, { useLlm: true });
  if (applied.decision?.ok && applied.decision.via === 'auto') {
    return { status: 200, body: { approved: false, already_clear: true, draft: applied.draft } };
  }
  const rows = asArr(await base44.asServiceRole.entities.SocialDraftConfirm
    .filter({ draft_id: draft.id, nonce }, '-created_date', 5)
    .catch(() => []));
  const row = rows.find((item) => item.nonce === nonce);
  const valid = confirmStillValid(row, {
    userId: user.id,
    draftId: draft.id,
    contentHash: applied.classification.content_hash,
    uiSession,
  });
  if (!valid) {
    return { status: 403, body: { error: 'Confirm step is missing, expired, or the caption changed. Ask for a new confirm in Today.', draft: applied.draft } };
  }
  const approvedAt = new Date().toISOString();
  await base44.asServiceRole.entities.SocialDraftConfirm.update(row.id, { used_at: approvedAt });
  await base44.asServiceRole.entities.SocialDraftApproval.create({
    draft_id: draft.id,
    owner_user_id: draft.owner_user_id || draft.created_by_id || user.id,
    team_id: draft.team_id || '',
    approver_user_id: user.id,
    approver_email: user.email,
    content_hash: applied.classification.content_hash,
    approved_at: approvedAt,
    method: 'in_app_confirm',
    revoked: false,
  });
  const saved = await base44.asServiceRole.entities.PendingMessage.update(draft.id, {
    human_approved_by_id: user.id,
    human_approved_at: approvedAt,
    approved_content_hash: applied.classification.content_hash,
  });
  return { status: 200, body: { approved: true, draft: saved } };
}

export function contentKeysFrom(body) {
  const patch = {};
  for (const key of CONTENT_KEYS) {
    if (Object.prototype.hasOwnProperty.call(body || {}, key)) patch[key] = body[key];
  }
  return patch;
}

export async function guardOutgoingPost(base44, user, { platform, text, extra, pendingMessageId, pageId, imageUrl }) {
  try {
    if (pendingMessageId) {
      const draft = await base44.asServiceRole.entities.PendingMessage.get(pendingMessageId).catch(() => null);
      if (!draft || draft.channel !== 'social') {
        return { allow: false, status: 404, body: { error: 'Social draft not found' } };
      }
      if (user && !(await userCanAccessDraft(base44, user, draft))) {
        return { allow: false, status: 404, body: { error: 'Social draft not found' } };
      }
      if (draft.team_id && user && (user.active_workspace !== 'team' || user.active_team_id !== draft.team_id)) {
        return { allow: false, status: 403, body: { error: 'Switch to that team workspace before posting this draft.' } };
      }
      const applied = await applyClassification(base44, draft, { useLlm: true });
      if (!applied.decision?.ok) {
        return {
          allow: false,
          status: 403,
          body: {
            error: 'This draft mentions a medical topic and needs a human confirm on Today before it can post.',
            needs_human_review: true,
            medical_reasons: applied.decision?.reasons || [],
            pending_message_id: draft.id,
          },
        };
      }
      return { allow: true, text: applied.draft.body || '', draft: applied.draft };
    }
    const classification = classifySocialContent({ message: text || '', extra: extra || '' });
    if (classification.medical_flag || classification.review_required || !classification.classifier_version) {
      if (!user?.id) {
        return { allow: false, status: 403, body: { error: 'Medical content was not published.', needs_human_review: true, medical_reasons: classification.medical_reasons } };
      }
      const created = await base44.asServiceRole.entities.PendingMessage.create({
        channel: 'social',
        status: 'pending',
        platform: platform || 'facebook',
        body: String(text || ''),
        subject: String(text || '').slice(0, 140),
        page_id: pageId || '',
        image_url: imageUrl || '',
        owner_user_id: user.id,
        team_id: user.active_workspace === 'team' ? (user.active_team_id || '') : '',
        source: 'composer',
        auto_post: false,
        medical_flag: true,
        medical_reasons: classification.medical_reasons || ['classification_missing'],
        review_required: true,
        classified_at: classification.classified_at,
        classifier_version: classification.classifier_version,
        content_hash: classification.content_hash,
        human_approved_by_id: '',
        approved_content_hash: '',
      });
      return {
        allow: false,
        status: 403,
        body: {
          error: 'This post mentions a medical topic, so it was held for a human confirm on Today. It was not published.',
          needs_human_review: true,
          medical_reasons: classification.medical_reasons || [],
          pending_message_id: created?.id || null,
        },
      };
    }
    return { allow: true, text: String(text || '') };
  } catch (err) {
    return { allow: false, status: 403, body: { error: 'The medical check failed, so this was not published.', needs_human_review: true } };
  }
}

export async function guardOutgoingReply(text) {
  try {
    const classification = classifySocialContent(text || '');
    if (classification.medical_flag || classification.review_required) {
      return {
        allow: false,
        status: 403,
        body: {
          error: 'This reply mentions a medical topic and was not sent. A human has to confirm medical content on Today first.',
          needs_human_review: true,
          medical_reasons: classification.medical_reasons || [],
        },
      };
    }
    return { allow: true };
  } catch (err) {
    return { allow: false, status: 403, body: { error: 'The medical check failed, so this reply was not sent.', needs_human_review: true } };
  }
}
