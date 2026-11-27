import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { resolveConnection } from '../../shared/resolveConnection.ts';
import { guardOutgoingPost, guardOutgoingReply } from '../../shared/socialDraftGate.ts';

// LinkedIn — post content (personal or company page), manage comments,
// and view analytics. Uses the v2 API.
const LI = 'https://api.linkedin.com/v2';

function bad(msg, status) { return Response.json({ error: msg }, { status: status || 400 }); }

// Get the current user's URN (urn:li:person:xxxx) for posting.
async function getPersonUrn(auth) {
  const r = await fetch(`${LI}/userinfo`, { headers: auth });
  if (!r.ok) return null;
  const j = await r.json();
  return j.sub ? `urn:li:person:${j.sub}` : null;
}

export default async function linkedinSocial(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return bad('Unauthorized', 401);

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // Posting and replying to comments are write actions — team members need
    // Read & Write on the shared account; viewing needs Read.
    const conn = await resolveConnection(base44, 'linkedin', { requireWrite: ['post', 'reply'].includes(action), logAction: action === 'post' ? 'posted on LinkedIn' : action === 'reply' ? 'replied on LinkedIn' : undefined });
    if (!conn) return bad('LinkedIn not connected — connect your account in Settings → Connected Accounts', 400);
    const auth = { Authorization: `Bearer ${conn.accessToken}`, 'Content-Type': 'application/json' };

    // Get current user profile
    if (action === 'profile') {
      const [r1, r2] = await Promise.all([
        fetch(`${LI}/me`, { headers: auth }),
        fetch(`${LI}/userinfo`, { headers: auth }),
      ]);
      const j1 = await r1.json().catch(() => ({}));
      const j2 = await r2.json().catch(() => ({}));
      if (!r1.ok) return bad(j1.message || 'Failed to get profile', r1.status);
      return Response.json({ profile: { ...j1, ...j2, personUrn: j2.sub ? `urn:li:person:${j2.sub}` : null } });
    }

    // List organizations (company pages the user can manage)
    if (action === 'organizations') {
      const r = await fetch(`${LI}/organizationalEntityAcls?q=roleAssignee&role=MEMBER`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j.message || 'Failed to list organizations', r.status);
      const orgUrns = [...new Set((j.elements || []).map(e => e.organizationalTarget))];
      const orgs = [];
      for (const urn of orgUrns) {
        const orgId = urn.split(':').pop();
        const or = await fetch(`${LI}/organizations/${orgId}`, { headers: auth });
        if (or.ok) { const oj = await or.json(); orgs.push({ ...oj, urn }); }
      }
      return Response.json({ organizations: orgs });
    }

    // Post text content (personal or company page)
    if (action === 'post') {
      if (!body.text) return bad('text required');
      const guard = await guardOutgoingPost(base44, user, {
        platform: 'linkedin',
        text: body.text,
        pendingMessageId: body.pending_message_id || null,
      });
      if (!guard.allow) return Response.json(guard.body, { status: guard.status });
      body.text = guard.text || body.text;
      let authorUrn = body.authorUrn;
      if (!authorUrn) {
        authorUrn = await getPersonUrn(auth);
        if (!authorUrn) return bad('Could not determine author — connect your LinkedIn account first');
      }
      const postBody = {
        author: authorUrn,
        lifecycleState: 'PUBLISHED',
        specificContent: {
          'com.linkedin.ugc.ShareContent': {
            shareCommentary: { text: body.text },
            shareMediaCategory: body.mediaUrl ? 'ARTICLE' : 'NONE',
          },
        },
        visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': body.visibility || 'PUBLIC' },
      };
      const r = await fetch(`${LI}/ugcPosts`, { method: 'POST', headers: auth, body: JSON.stringify(postBody) });
      const j = await r.json();
      if (!r.ok) { console.error('linkedin post failed', j); return bad(j.message || 'Failed to post', r.status); }
      return Response.json({ post: j });
    }

    // List recent posts
    if (action === 'posts') {
      let authorUrn = body.authorUrn;
      if (!authorUrn) {
        authorUrn = await getPersonUrn(auth);
        if (!authorUrn) return bad('Could not determine author');
      }
      const r = await fetch(`${LI}/ugcPosts?q=authors&authors=List(${encodeURIComponent(authorUrn)})&count=50`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j.message || 'Failed to list posts', r.status);
      return Response.json({ posts: j.elements || [] });
    }

    // Get social metrics (likes, comments, impressions) for a post
    if (action === 'analytics') {
      if (!body.postUrn) return bad('postUrn required');
      const r = await fetch(`${LI}/socialActions/${encodeURIComponent(body.postUrn)}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j.message || 'Failed to get analytics', r.status);
      return Response.json({ analytics: j });
    }

    // Get comments on a post
    if (action === 'comments') {
      if (!body.postUrn) return bad('postUrn required');
      const r = await fetch(`${LI}/comments?q=actor&actor=${encodeURIComponent(body.postUrn)}&count=50`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j.message || 'Failed to get comments', r.status);
      return Response.json({ comments: j.elements || [] });
    }

    // Reply to a comment
    if (action === 'reply') {
      if (!body.commentUrn || !body.message) return bad('commentUrn and message required');
      const replyGuard = await guardOutgoingReply(body.message);
      if (!replyGuard.allow) return Response.json(replyGuard.body, { status: replyGuard.status });
      let authorUrn = body.authorUrn || await getPersonUrn(auth);
      if (!authorUrn) return bad('Could not determine author');
      const replyBody = { actor: authorUrn, object: body.commentUrn, message: { text: body.message } };
      const r = await fetch(`${LI}/comments`, { method: 'POST', headers: auth, body: JSON.stringify(replyBody) });
      const j = await r.json();
      if (!r.ok) return bad(j.message || 'Failed to reply', r.status);
      return Response.json({ comment: j });
    }

    return bad('Unknown action');
  } catch (err) {
    console.error('linkedinSocial error:', err);
    return bad(err.message || 'LinkedIn request failed', 500);
  }
}