import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

const CLIENT_ID = Deno.env.get('GBP_CLIENT_ID');
const CLIENT_SECRET = Deno.env.get('GBP_CLIENT_SECRET');
const SCOPE = 'https://www.googleapis.com/auth/business.manage';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const API = 'https://mybusinessbusinessinformation.googleapis.com/v1';
const PROVIDER = 'google_business_profile';

function appUrl(req) {
  const fromHeader = req.headers.get('X-Base44-App-Url');
  if (fromHeader) return fromHeader.replace(/\/$/, '');
  const fromEnv = Deno.env.get('GBP_APP_URL');
  if (fromEnv) return fromEnv.replace(/\/$/, '');
  const host = req.headers.get('host');
  if (host) return `https://${host}`;
  return '';
}
function redirectUri(req) {
  return `${appUrl(req).replace(/\/$/, '')}/gbp-callback`;
}

// Returns a valid access token for the current user, refreshing if needed.
async function getValidToken(base44, user) {
  const recs = await base44.asServiceRole.entities.IntegrationToken.filter({ provider: PROVIDER, user_id: user.id });
  if (!recs || !recs.length) return null;
  const t = recs[0];
  if (t.access_token && (!t.expires_at || t.expires_at > Date.now() + 60000)) return t.access_token;
  if (!t.refresh_token) return null;
  try {
    const r = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, refresh_token: t.refresh_token, grant_type: 'refresh_token' }),
    });
    const j = await r.json();
    if (!r.ok) { console.error('GBP refresh failed:', j); return null; }
    const expires_at = Date.now() + (j.expires_in || 3600) * 1000;
    await base44.asServiceRole.entities.IntegrationToken.update(t.id, { access_token: j.access_token, expires_at });
    return j.access_token;
  } catch (e) { console.error('GBP refresh error:', e); return null; }
}

const STAR = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

export default async function googleBusinessProfile(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === 'redirect_uri') {
      return Response.json({ redirect_uri: redirectUri(req) });
    }

    if (action === 'auth_url') {
      if (!CLIENT_ID) return Response.json({ error: 'GBP_CLIENT_ID secret not set — add it in app secrets.' }, { status: 500 });
      const url = `${AUTH_URL}?client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(redirectUri(req))}&response_type=code&scope=${encodeURIComponent(SCOPE)}&access_type=offline&prompt=consent`;
      return Response.json({ url });
    }

    if (action === 'exchange') {
      const { code } = body;
      if (!code) return Response.json({ error: 'code required' }, { status: 400 });
      if (!CLIENT_ID || !CLIENT_SECRET) return Response.json({ error: 'GBP secrets not set' }, { status: 500 });
      const r = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ code, client_id: CLIENT_ID, client_secret: CLIENT_SECRET, redirect_uri: redirectUri(req), grant_type: 'authorization_code' }),
      });
      const j = await r.json();
      if (!r.ok) { console.error('GBP exchange failed:', j); return Response.json({ error: j.error_description || j.error || 'Exchange failed' }, { status: 400 }); }
      const expires_at = Date.now() + (j.expires_in || 3600) * 1000;
      const existing = await base44.asServiceRole.entities.IntegrationToken.filter({ provider: PROVIDER, user_id: user.id });
      const payload = { provider: PROVIDER, user_id: user.id, user_email: user.email, access_token: j.access_token, refresh_token: j.refresh_token, expires_at, scopes: [SCOPE] };
      if (existing && existing.length) await base44.asServiceRole.entities.IntegrationToken.update(existing[0].id, payload);
      else await base44.asServiceRole.entities.IntegrationToken.create(payload);
      return Response.json({ success: true });
    }

    if (action === 'disconnect') {
      const recs = await base44.asServiceRole.entities.IntegrationToken.filter({ provider: PROVIDER, user_id: user.id });
      if (recs && recs.length) await base44.asServiceRole.entities.IntegrationToken.delete(recs[0].id);
      return Response.json({ success: true });
    }

    // Everything below needs a valid token.
    const token = await getValidToken(base44, user);
    if (!token) return Response.json({ error: 'Google Business Profile not connected', needsConnect: true }, { status: 400 });
    const auth = { Authorization: `Bearer ${token}` };

    if (action === 'status') {
      const r = await fetch(`${API}/accounts`, { headers: auth });
      if (!r.ok) { const j = await r.json(); console.error('GBP accounts failed:', j); return Response.json({ connected: true, accounts: [] }); }
      const j = await r.json();
      return Response.json({ connected: true, accounts: j.accounts || [] });
    }

    if (action === 'locations') {
      const { account_id } = body;
      if (!account_id) return Response.json({ error: 'account_id required' }, { status: 400 });
      const r = await fetch(`${API}/${account_id}/locations?readMask=name,title,phoneNumbers,storefrontAddress,websiteUri&pageSize=100`, { headers: auth });
      const j = await r.json();
      if (!r.ok) { console.error('GBP locations failed:', j); return Response.json({ error: j.error?.message || 'Locations failed' }, { status: 400 }); }
      return Response.json({ locations: j.locations || [] });
    }

    if (action === 'reviews') {
      const { location_name } = body;
      if (!location_name) return Response.json({ error: 'location_name required' }, { status: 400 });
      const r = await fetch(`${API}/${location_name}/reviews?pageSize=50`, { headers: auth });
      const j = await r.json();
      if (!r.ok) { console.error('GBP reviews failed:', j); return Response.json({ error: j.error?.message || 'Reviews failed' }, { status: 400 }); }
      return Response.json({ reviews: j.reviews || [] });
    }

    if (action === 'sync') {
      const { account_id, location_name, location_title, team_id } = body;
      if (!location_name) return Response.json({ error: 'location_name required' }, { status: 400 });
      const r = await fetch(`${API}/${location_name}/reviews?pageSize=100`, { headers: auth });
      const j = await r.json();
      if (!r.ok) { console.error('GBP sync reviews failed:', j); return Response.json({ error: j.error?.message || 'Sync failed' }, { status: 400 }); }
      const reviews = j.reviews || [];

      // Ensure a BusinessListing for this location.
      let listing = null;
      const existing = await base44.asServiceRole.entities.BusinessListing.filter({ external_id: location_name, created_by_id: user.id });
      if (existing && existing.length) {
        listing = existing[0];
      } else {
        listing = await base44.asServiceRole.entities.BusinessListing.create({
          name: location_title || location_name.split('/').pop(),
          platform: 'google',
          business_name: location_title || '',
          external_id: location_name,
          connected: true,
          status: 'active',
          team_id: team_id || null,
        });
      }

      let created = 0, updated = 0;
      for (const rv of reviews) {
        const rating = STAR[rv.starRating] || 0;
        const existingReview = await base44.asServiceRole.entities.Review.filter({ external_id: rv.name, created_by_id: user.id });
        const data = {
          listing_id: listing.id,
          listing_name: listing.name,
          platform: 'google',
          author_name: rv.reviewer?.displayName || '',
          author_avatar: rv.reviewer?.profilePhotoUrl || '',
          rating,
          text: rv.comment || '',
          date: rv.createTime || null,
          external_id: rv.name,
          source: 'synced',
          status: rv.reviewReply ? 'responded' : 'new',
          responded: !!rv.reviewReply,
          response_text: rv.reviewReply?.comment || '',
          responded_at: rv.reviewReply?.updateTime || null,
          team_id: team_id || null,
        };
        if (existingReview && existingReview.length) {
          await base44.asServiceRole.entities.Review.update(existingReview[0].id, data);
          updated++;
        } else {
          await base44.asServiceRole.entities.Review.create(data);
          created++;
        }
      }
      return Response.json({ success: true, created, updated, total: reviews.length, listing_id: listing.id });
    }

    if (action === 'reply') {
      const { review_name, text } = body;
      if (!review_name || !text) return Response.json({ error: 'review_name and text required' }, { status: 400 });
      const r = await fetch(`${API}/${review_name}/reply`, {
        method: 'PUT',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ comment: text }),
      });
      const j = await r.json();
      if (!r.ok) { console.error('GBP reply failed:', j); return Response.json({ error: j.error?.message || 'Reply failed' }, { status: 400 }); }
      // Update local Review record.
      const local = await base44.asServiceRole.entities.Review.filter({ external_id: review_name, created_by_id: user.id });
      if (local && local.length) {
        await base44.asServiceRole.entities.Review.update(local[0].id, { response_text: text, responded: true, responded_at: new Date().toISOString(), status: 'responded' });
      }
      return Response.json({ success: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('googleBusinessProfile error:', err);
    return Response.json({ error: err.message || 'Google Business Profile request failed' }, { status: 500 });
  }
}