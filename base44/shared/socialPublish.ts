// Posts one already-gated social draft. Callers must run the medical gate first.
// This file only talks to the connected account it was given.

const FB = 'https://graph.facebook.com/v25.0';
const IG = 'https://graph.instagram.com/v21.0';
const LI = 'https://api.linkedin.com/v2';

function textOf(draft) {
  return String(draft?.body || draft?.caption || '').trim();
}

async function facebookPages(token) {
  const r = await fetch(`${FB}/me/accounts?fields=id,name,access_token&limit=100`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { error: j?.error?.message || 'Could not list Facebook Pages' };
  return { pages: j.data || [] };
}

async function publishFacebook(token, draft) {
  const message = textOf(draft);
  if (!message) return { ok: false, error: 'Facebook post has no caption' };
  const listed = await facebookPages(token);
  if (listed.error) return { ok: false, error: listed.error };
  const pages = listed.pages || [];
  const page = draft.page_id ? pages.find((p) => p.id === draft.page_id) : (pages.length === 1 ? pages[0] : null);
  if (!page) {
    return { ok: false, error: pages.length > 1 ? 'Pick a Facebook Page on the draft before it can post' : 'No Facebook Page on this connection' };
  }
  const payload: Record<string, string> = { message };
  if (draft.link) payload.link = String(draft.link);
  const r = await fetch(`${FB}/${page.id}/feed`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${page.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: j?.error?.message || 'Facebook publish failed' };
  return { ok: true, id: j.id || j.post_id || null };
}

async function publishInstagram(token, draft) {
  const image = draft.image_url || (Array.isArray(draft.attachments) && draft.attachments[0]?.url) || '';
  if (!image) return { ok: false, error: 'Instagram needs a public image URL on the draft' };
  const qs = (params) => new URLSearchParams({ ...params, access_token: token }).toString();
  const r1 = await fetch(`${IG}/me/media?${qs({ image_url: image, caption: textOf(draft) })}`, { method: 'POST' });
  const j1 = await r1.json().catch(() => ({}));
  if (!r1.ok || !j1.id) return { ok: false, error: j1?.error?.message || 'Instagram could not create the media' };
  const r2 = await fetch(`${IG}/me/media_publish?${qs({ creation_id: j1.id })}`, { method: 'POST' });
  const j2 = await r2.json().catch(() => ({}));
  if (!r2.ok) return { ok: false, error: j2?.error?.message || 'Instagram publish failed' };
  return { ok: true, id: j2.id || null };
}

async function publishLinkedIn(token, draft) {
  const text = textOf(draft);
  if (!text) return { ok: false, error: 'LinkedIn post has no text' };
  const auth = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  let author = draft.author_urn || '';
  if (!author) {
    const r = await fetch(`${LI}/userinfo`, { headers: auth });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.sub) return { ok: false, error: 'Could not determine the LinkedIn author' };
    author = `urn:li:person:${j.sub}`;
  }
  const postBody = {
    author,
    lifecycleState: 'PUBLISHED',
    specificContent: {
      'com.linkedin.ugc.ShareContent': {
        shareCommentary: { text },
        shareMediaCategory: 'NONE',
      },
    },
    visibility: { 'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC' },
  };
  const r = await fetch(`${LI}/ugcPosts`, { method: 'POST', headers: auth, body: JSON.stringify(postBody) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return { ok: false, error: j?.message || 'LinkedIn publish failed' };
  return { ok: true, id: j.id || null };
}

export async function publishSocialPost(platform, accessToken, draft) {
  const key = String(platform || '').toLowerCase();
  if (!accessToken) return { ok: false, error: 'No access token for this account' };
  if (key === 'instagram') return publishInstagram(accessToken, draft);
  if (key === 'linkedin') return publishLinkedIn(accessToken, draft);
  if (key === 'facebook' || key === 'facebook_pages' || key === 'fb') return publishFacebook(accessToken, draft);
  return { ok: false, error: `Set platform to facebook, instagram, or linkedin (got "${platform || ''}")` };
}

export function connectorForPlatform(platform) {
  const key = String(platform || '').toLowerCase();
  if (key === 'instagram') return 'instagram';
  if (key === 'linkedin') return 'linkedin';
  if (key === 'facebook' || key === 'facebook_pages' || key === 'fb') return 'facebook_pages';
  return null;
}
