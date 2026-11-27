import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { resolveConnection } from '../../shared/resolveConnection.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    // Creating/updating/deleting events is a write action — team members need
    // Read & Write on the shared account; listing events needs Read.
    const conn = await resolveConnection(base44, 'googlecalendar', { requireWrite: body.action !== 'list', logAction: body.action !== 'list' ? 'updated the team calendar' : undefined });
    if (!conn) return Response.json({ error: 'Google Calendar not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const accessToken = conn.accessToken;
    const headers = { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
    const timeZone = body.timeZone || 'UTC';

    if (body.action === 'list') {
      const timeMin = body.timeMin || new Date().toISOString();
      const timeMax = body.timeMax || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&maxResults=250&singleEvents=true&orderBy=startTime`;
      const res = await fetch(url, { headers });
      if (!res.ok) {
        const err = await res.text();
        return Response.json({ error: err }, { status: res.status });
      }
      const data = await res.json();
      return Response.json({ events: data.items || [] });
    }

    if (body.action === 'create') {
      const { summary, description, start, end, location, attendees, colorId, addMeet } = body;
      const eventBody = {
        summary: summary || 'Meeting',
        description: description || '',
        location: location || '',
        start: { dateTime: start, timeZone },
        end: { dateTime: end, timeZone },
        attendees: (attendees || []).map(email => ({ email })),
        reminders: { useDefault: true },
        ...(colorId ? { colorId } : {}),
        ...(addMeet ? { conferenceData: { createRequest: { requestId: `saleshq-${Date.now()}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } } } : {}),
      };
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events${addMeet ? '?conferenceDataVersion=1' : ''}`;
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(eventBody)
      });
      if (!res.ok) {
        const err = await res.text();
        console.error('Google Calendar create failed:', err);
        return Response.json({ error: err }, { status: res.status });
      }
      const event = await res.json();
      // Surface the Meet link if one was created.
      const meetLink = event.hangoutLink || (event.conferenceData?.entryPoints || []).find(ep => ep.entryPointType === 'video')?.uri || null;
      return Response.json({ event, meetLink });
    }

    if (body.action === 'update') {
      const { eventId, summary, description, start, end, location, colorId } = body;
      const eventBody = {};
      if (summary !== undefined) eventBody.summary = summary;
      if (location !== undefined) eventBody.location = location;
      if (start) eventBody.start = { dateTime: start, timeZone };
      if (end) eventBody.end = { dateTime: end, timeZone };
      if (colorId !== undefined) eventBody.colorId = colorId;
      // Notes (description) are NEVER overwritten — only appended to, so existing
      // Google Calendar notes are preserved. Fetch current description first.
      if (description !== undefined && description !== null) {
        let existingDesc = '';
        try {
          const existing = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, { headers });
          if (existing.ok) {
            const e = await existing.json();
            existingDesc = (e.description || '').trim();
          }
        } catch (e) { console.error('GC fetch existing failed:', e); }
        eventBody.description = existingDesc ? `${existingDesc}\n${description}` : description;
      }

      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(eventBody)
      });
      if (!res.ok) {
        const err = await res.text();
        console.error('Google Calendar update failed:', err);
        return Response.json({ error: err }, { status: res.status });
      }
      const event = await res.json();
      return Response.json({ event });
    }

    if (body.action === 'delete') {
      const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(body.eventId)}`, {
        method: 'DELETE',
        headers
      });
      if (!res.ok && res.status !== 204) {
        const err = await res.text();
        console.error('Google Calendar delete failed:', err);
        return Response.json({ error: err }, { status: res.status });
      }
      return Response.json({ success: true });
    }

    // Google Tasks API — Tasks show in Google Calendar sidebar, not as events
    if (body.action === 'create_task') {
      const { title, notes, due } = body;
      const taskBody = {
        title: title || 'Task',
        notes: notes || '',
        ...(due ? { due } : {}),
      };
      const res = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
        method: 'POST',
        headers,
        body: JSON.stringify(taskBody)
      });
      if (!res.ok) {
        const err = await res.text();
        console.error('Google Tasks create failed:', err);
        return Response.json({ error: err }, { status: res.status });
      }
      const task = await res.json();
      return Response.json({ event: task, isTask: true });
    }

    if (body.action === 'complete_task') {
      const { eventId, notes } = body;
      const patchBody = { status: 'completed' };
      // If a completion note is provided, append it to the existing task notes
      // (preserving whatever was already there) so the note lands on the Google Task.
      if (notes) {
        let existingNotes = '';
        try {
          const existing = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(eventId)}`, { headers });
          if (existing.ok) { const t = await existing.json(); existingNotes = (t.notes || '').trim(); }
        } catch (e) { console.error('GC task fetch existing failed:', e); }
        patchBody.notes = existingNotes ? `${existingNotes}\n${notes}` : notes;
      }
      const res = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(eventId)}`, {
        method: 'PATCH',
        headers,
        body: JSON.stringify(patchBody)
      });
      if (!res.ok) {
        const err = await res.text();
        console.error('Google Tasks complete failed:', err);
        return Response.json({ error: err }, { status: res.status });
      }
      const task = await res.json();
      return Response.json({ task });
    }

    if (body.action === 'delete_task') {
      const res = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/@default/tasks/${encodeURIComponent(body.eventId)}`, {
        method: 'DELETE',
        headers
      });
      if (!res.ok && res.status !== 204) {
        const err = await res.text();
        console.error('Google Tasks delete failed:', err);
        return Response.json({ error: err }, { status: res.status });
      }
      return Response.json({ success: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('googleCalendar function error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});