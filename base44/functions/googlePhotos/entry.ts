import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Google Photos — Picker API (session-based flow) + image proxy.
// Picker baseUrls require an Authorization header, so images MUST be proxied
// through this function — they cannot be loaded directly in <img src>.
const PICKER = 'https://photospicker.googleapis.com/v1';

function bad(msg, status) { return Response.json({ error: msg }, { status: status || 400 }); }

export default async function googlePhotos(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return bad('Unauthorized', 401);

    const conn = await resolveConnection(base44, 'google_photos');
    if (!conn) return bad('Google Photos not connected — connect your account in Settings → Connected Accounts', 400);

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const auth = { Authorization: `Bearer ${conn.accessToken}` };

    // Create a picker session — opens Google's hosted photo picker UI.
    if (action === 'createSession') {
      const r = await fetch(`${PICKER}/sessions`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: '{}' });
      const j = await r.json();
      if (!r.ok) { console.error('createSession failed', j); return bad(j.error?.message || 'Failed to create session', r.status); }
      return Response.json({ session: j });
    }

    // Poll a session until mediaItemsSet is true.
    if (action === 'pollSession') {
      if (!body.sessionId) return bad('sessionId required');
      const r = await fetch(`${PICKER}/sessions/${body.sessionId}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j.error?.message || 'Failed to poll session', r.status);
      return Response.json({ session: j });
    }

    // Get media items from a completed session.
    if (action === 'getMediaItems') {
      if (!body.sessionId) return bad('sessionId required');
      const r = await fetch(`${PICKER}/mediaItems?sessionId=${body.sessionId}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j.error?.message || 'Failed to get media items', r.status);
      return Response.json({ mediaItems: j.mediaItems || [] });
    }

    // Proxy an image — baseUrl requires auth header, so <img src> can't use it directly.
    // Returns a base64 data URL the frontend can use in <img src>.
    if (action === 'proxyImage') {
      if (!body.baseUrl) return bad('baseUrl required');
      const sizeParam = body.size || 'w1200-h1200';
      const url = `${body.baseUrl}=${sizeParam}`;
      const r = await fetch(url, { headers: auth });
      if (!r.ok) {
        const txt = await r.text().catch(() => '');
        console.error('proxyImage failed', r.status, txt);
        return bad(`Failed to fetch image (${r.status})`, r.status);
      }
      const buffer = await r.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      // Encode in chunks — spread operator overflows the call stack on large images.
      let binary = '';
      const CHUNK = 8192;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
      }
      const base64 = btoa(binary);
      const mimeType = r.headers.get('content-type') || 'image/jpeg';
      return Response.json({ dataUrl: `data:${mimeType};base64,${base64}` });
    }

    return bad('Unknown action');
  } catch (err) {
    console.error('googlePhotos error:', err);
    return bad(err.message || 'Google Photos request failed', 500);
  }
}