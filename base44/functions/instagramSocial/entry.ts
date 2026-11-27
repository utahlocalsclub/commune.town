import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';
import { guardOutgoingPost, guardOutgoingReply } from '../../shared/socialDraftGate.ts';

// Instagram Graph API — uses graph.instagram.com (NOT graph.facebook.com).
// The Instagram access token only works with Instagram endpoints, and must be
// passed as the `access_token` query param (not an Authorization header).
const IG = 'https://graph.instagram.com/v21.0';

function bad(j, status) {
  const e = j?.error || {};
  return Response.json({ error: e.message || `Instagram error (${status})` }, { status: status || 400 });
}

export default async function instagramSocial(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // Publishing posts and replying to comments are write actions — team
    // members need Read & Write on the shared account; viewing needs Read.
    const conn = await resolveConnection(base44, 'instagram', { requireWrite: ['publish', 'reply'].includes(action), logAction: action === 'publish' ? 'published an Instagram post' : action === 'reply' ? 'replied on Instagram' : undefined });
    if (!conn) return Response.json({ error: 'Instagram not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const token = conn.accessToken;
    const qs = (params) => new URLSearchParams({ ...params, access_token: token }).toString();

    // Profile / account info
    if (action === 'profile') {
      const r = await fetch(`${IG}/me?${qs({ fields: 'id,username,account_type,media_count,followers_count,follows_count,biography,profile_picture_url' })}`);
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ profile: j });
    }

    // Recent media
    if (action === 'media') {
      const r = await fetch(`${IG}/me/media?${qs({ fields: 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count,comments_count', limit: '25' })}`);
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ media: j.data || [] });
    }

    // Publish a single-image post (two-step: create container, then publish).
    if (action === 'publish') {
      if (!body.image_url) return Response.json({ error: 'image_url required (must be a public URL)' }, { status: 400 });
      const guard = await guardOutgoingPost(base44, user, {
        platform: 'instagram',
        text: body.caption || '',
        pendingMessageId: body.pending_message_id || null,
        imageUrl: body.image_url,
      });
      if (!guard.allow) return Response.json(guard.body, { status: guard.status });
      const r1 = await fetch(`${IG}/me/media?${qs({ image_url: body.image_url, caption: guard.text || '' })}`, { method: 'POST' });
      const j1 = await r1.json();
      if (!r1.ok) return bad(j1, r1.status);
      const r2 = await fetch(`${IG}/me/media_publish?${qs({ creation_id: j1.id })}`, { method: 'POST' });
      const j2 = await r2.json();
      if (!r2.ok) return bad(j2, r2.status);
      return Response.json({ id: j2.id });
    }

    // Comments on a media
    if (action === 'comments') {
      if (!body.mediaId) return Response.json({ error: 'mediaId required' }, { status: 400 });
      const r = await fetch(`${IG}/${body.mediaId}/comments?${qs({ fields: 'id,from,text,timestamp,like_count', limit: '50' })}`);
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ comments: j.data || [] });
    }

    // Reply to a comment (on a media)
    if (action === 'reply') {
      if (!body.mediaId || !body.message) return Response.json({ error: 'mediaId and message required' }, { status: 400 });
      const replyGuard = await guardOutgoingReply(body.message);
      if (!replyGuard.allow) return Response.json(replyGuard.body, { status: replyGuard.status });
      const r = await fetch(`${IG}/${body.mediaId}/replies?${qs({ message: body.message })}`, { method: 'POST' });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ id: j.id });
    }

    // Conversations (best-effort — requires instagram_business_manage_messages)
    if (action === 'conversations') {
      const r = await fetch(`${IG}/me/conversations?${qs({ platform: 'instagram', fields: 'id,participants,snippet' })}`);
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ conversations: j.data || [] });
    }

    // Messages in a conversation
    if (action === 'messages') {
      if (!body.conversationId) return Response.json({ error: 'conversationId required' }, { status: 400 });
      const r = await fetch(`${IG}/${body.conversationId}?${qs({ fields: 'messages{message,from,created_time}' })}`);
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ messages: (j.messages && j.messages.data) || [] });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('instagramSocial error:', err);
    return Response.json({ error: err.message || 'Instagram request failed' }, { status: 500 });
  }
}