import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Google Meet — creates meeting spaces (generates meet.google.com links)
// and manages conference state via the Meet API.
const MEET = 'https://meet.googleapis.com/v2';

function bad(msg, status) { return Response.json({ error: msg }, { status: status || 400 }); }
function badResp(j, status) { return bad(j?.error?.message || `Google Meet error (${status})`, status || 400); }

export default async function googleMeet(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return bad('Unauthorized', 401);

    const conn = await resolveConnection(base44, 'googlemeet');
    if (!conn) return bad('Google Meet not connected — connect your account in Settings → Connected Accounts', 400);

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const auth = { Authorization: `Bearer ${conn.accessToken}`, 'Content-Type': 'application/json' };

    // Create a meeting space — returns a meet.google.com link
    if (action === 'createSpace') {
      const r = await fetch(`${MEET}/spaces`, { method: 'POST', headers: auth, body: '{}' });
      const j = await r.json();
      if (!r.ok) { console.error('createSpace failed', j); return badResp(j, r.status); }
      return Response.json({ space: j, meetingUri: j.meetingUri, meetingCode: j.meetingCode });
    }

    // Get a meeting space by name
    if (action === 'getSpace') {
      if (!body.spaceName) return bad('spaceName required');
      const r = await fetch(`${MEET}/${body.spaceName}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ space: j });
    }

    // End an active conference
    if (action === 'endMeeting') {
      if (!body.conferenceName) return bad('conferenceName required');
      const r = await fetch(`${MEET}/${body.conferenceName}:end`, { method: 'POST', headers: auth });
      if (!r.ok) { const j = await r.json().catch(() => ({})); return badResp(j, r.status); }
      return Response.json({ success: true });
    }

    // List conference records (past meetings)
    if (action === 'listConferences') {
      const filter = body.filter ? `&filter=${encodeURIComponent(body.filter)}` : '';
      const r = await fetch(`${MEET}/conferenceRecords?pageSize=50${filter}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ conferences: j.conferenceRecords || [], nextPageToken: j.nextPageToken || null });
    }

    return bad('Unknown action');
  } catch (err) {
    console.error('googleMeet error:', err);
    return bad(err.message || 'Google Meet request failed', 500);
  }
}