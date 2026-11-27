import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';
import { guardOutgoingPost } from '../../shared/socialDraftGate.ts';

const FB = 'https://graph.facebook.com/v25.0';

// Facebook access/session errors (code 190 and friends) mean the token expired
// or was revoked — the user must reconnect Facebook to get a fresh one.
const isTokenError = (msg, code) => code === 190 || /session|invalid|expired|has expired|reauth/i.test(msg || '');

function fbErr(j, status) {
  const e = j?.error || {};
  return Response.json({ error: e.message || `Facebook error (${status})`, needsReconnect: isTokenError(e.message, e.code) }, { status: status || 400 });
}

// List the managed Pages (with a Page access token for each).
async function getPages(accessToken) {
  const r = await fetch(`${FB}/me/accounts?fields=id,name,access_token,picture{url}&limit=100`, {
    headers: { Authorization: `Bearer ${accessToken}` }
  });
  const j = await r.json();
  if (!r.ok) throw Object.assign(new Error(j.error?.message || 'Failed to list Pages'), { fb: fbErr(j, r.status) });
  return j.data || [];
}

// Resolve the Page access token for a given pageId from the user's managed Pages.
async function getPageToken(accessToken, pageId) {
  const pages = await getPages(accessToken);
  const p = pages.find(x => x.id === pageId);
  if (!p) throw new Error('Page not found — reconnect Facebook or pick another page');
  return p.access_token;
}

export default async function facebookSocial(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // Publishing posts is a write action — team members need Read & Write on
    // the shared account; viewing pages/posts/messages needs Read.
    const conn = await resolveConnection(base44, 'facebook_pages', { requireWrite: action === 'publish', logAction: action === 'publish' ? 'published a Facebook post' : undefined });
    if (!conn) return Response.json({ error: 'Facebook not connected — connect your account in Settings → Connected Accounts', needsReconnect: true }, { status: 400 });
    const accessToken = conn.accessToken;

    if (action === 'pages') {
      try { return Response.json({ pages: await getPages(accessToken) }); }
      catch (e) { return e.fb || Response.json({ error: e.message, needsReconnect: isTokenError(e.message) }, { status: 500 }); }
    }

    const pageId = body.pageId;
    if (!pageId) return Response.json({ error: 'pageId required' }, { status: 400 });

    let pageToken;
    try { pageToken = await getPageToken(accessToken, pageId); }
    catch (e) { return e.fb || Response.json({ error: e.message, needsReconnect: isTokenError(e.message) }, { status: 500 }); }

    if (action === 'posts') {
      const r = await fetch(`${FB}/${pageId}/posts?fields=id,message,created_time,permalink_url,full_picture,likes.summary(true).limit(0),comments.summary(true).limit(0)&limit=25`, { headers: { Authorization: `Bearer ${pageToken}` } });
      const j = await r.json();
      if (!r.ok) return fbErr(j, r.status);
      return Response.json({ posts: j.data || [] });
    }

    if (action === 'conversations') {
      const r = await fetch(`${FB}/${pageId}/conversations?fields=id,snippet,updated_time,participants{id,name,email,picture{url}}&limit=50`, { headers: { Authorization: `Bearer ${pageToken}` } });
      const j = await r.json();
      if (!r.ok) return fbErr(j, r.status);
      return Response.json({ conversations: j.data || [] });
    }

    if (action === 'messages') {
      const convId = body.conversationId;
      if (!convId) return Response.json({ error: 'conversationId required' }, { status: 400 });
      const r = await fetch(`${FB}/${convId}?fields=messages{message,from,created_time}&limit=50`, { headers: { Authorization: `Bearer ${pageToken}` } });
      const j = await r.json();
      if (!r.ok) return fbErr(j, r.status);
      return Response.json({ messages: (j.messages && j.messages.data) || [] });
    }

    if (action === 'publish') {
      const guard = await guardOutgoingPost(base44, user, {
        platform: 'facebook',
        text: body.message || '',
        extra: body.link || '',
        pendingMessageId: body.pending_message_id || null,
        pageId: pageId,
      });
      if (!guard.allow) return Response.json(guard.body, { status: guard.status });
      const payload = { message: guard.text };
      if (!body.pending_message_id && body.link) payload.link = body.link;
      const r = await fetch(`${FB}/${pageId}/feed`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${pageToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const j = await r.json();
      if (!r.ok) return fbErr(j, r.status);
      return Response.json({ id: j.id, post_id: j.id });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('facebookSocial error:', err);
    return Response.json({ error: err.message || 'Facebook request failed', needsReconnect: isTokenError(err.message) }, { status: 500 });
  }
}