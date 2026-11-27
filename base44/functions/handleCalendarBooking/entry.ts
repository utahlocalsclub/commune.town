import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { isAppOwner, resolveActingConnection } from '../../shared/resolveConnection.ts';

// Scheduled processor: runs every 15 minutes (via the "Calendar Booking to
// Pipeline" workflow). Lists Google Calendar events updated in the last ~20
// minutes; for any event with an attendee that matches a CRM contact, it creates
// a "meeting" Activity (idempotent on google_event_id) and advances the contact
// to the "Interested" pipeline phase (only from an early stage, so later stages
// are never downgraded). Reads only the acting user's calendar and only matches
// contacts that user created. A scheduled run acts for the app owner.
export default async function handleCalendarBooking(req) {
  try {
    const base44 = createClientFromRequest(req);

    // Whose calendar this run is allowed to read. A signed-in non-owner uses
    // only their own connector. A scheduled run (no user) or the app owner
    // uses the owner's calendar, and contacts are matched to that same user.
    const caller = await base44.auth.me().catch(() => null);
    let ownerId = null;
    if (caller && !isAppOwner(caller)) {
      ownerId = caller.id;
    } else if (caller && isAppOwner(caller)) {
      ownerId = caller.id;
    } else {
      const owners = await base44.asServiceRole.entities.User.filter({ email: 'owner@example.com' }).catch(() => []);
      const owner = (Array.isArray(owners) ? owners : (owners?.items || []))[0];
      ownerId = owner?.id || null;
    }
    if (!ownerId) return Response.json({ skipped: true, reason: 'No calendar owner for this run' });
    const calendar = await resolveActingConnection(base44, 'googlecalendar', ownerId);
    const accessToken = calendar?.accessToken;
    if (!accessToken) return Response.json({ skipped: true, reason: 'Google Calendar not connected for this user' });

    // updatedMin returns events whose metadata changed since this time. We then
    // further gate on the event's own `created` timestamp so only genuinely NEW
    // bookings are processed — edits to old events and pre-existing recurring
    // instances are ignored (their `created` is older than the window).
    const since = new Date(Date.now() - 22 * 60000).toISOString();
    const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?updatedMin=${encodeURIComponent(since)}&singleEvents=true&maxResults=50&showDeleted=false`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (!r.ok) {
      const err = await r.text();
      console.error('Google Calendar list failed:', r.status, err);
      return Response.json({ error: `Google Calendar error: ${r.status}` }, { status: 500 });
    }
    const events = (await r.json()).items || [];
    const createdCutoff = Date.now() - 25 * 60000;

    let created = 0;
    for (const ev of events) {
      if (!ev.created || new Date(ev.created).getTime() < createdCutoff) continue;
      const attendees = (ev.attendees || [])
        .map((a) => (a.self ? '' : (a.email || '').toLowerCase()))
        .filter(Boolean);
      if (!attendees.length) continue;

      for (const email of attendees) {
        let contact;
        try {
          const matches = await base44.asServiceRole.entities.Contact.filter({ email, created_by_id: ownerId });
          contact = (matches || [])[0];
        } catch (e) { continue; }
        if (!contact) continue;

        // Idempotent: skip if we already logged this event as an activity.
        let existing = [];
        try {
          existing = await base44.asServiceRole.entities.Activity.filter({ google_event_id: ev.id });
        } catch (e) {}
        if (existing && existing.length) continue;

        const start = ev.start?.dateTime || ev.start?.date;
        try {
          await base44.asServiceRole.entities.Activity.create({
            type: 'meeting',
            subject: ev.summary || 'Meeting',
            contact_id: contact.id,
            contact_name: contact.name,
            google_event_id: ev.id,
            status: 'planned',
            team_id: contact.team_id || null,
            owner: contact.assigned_to || null,
            due_date: start ? new Date(start).toISOString() : undefined,
            description: `Auto-created from Google Calendar: ${ev.summary || 'Meeting'}`,
          });
        } catch (e) { console.error('Activity create failed:', e.message); continue; }

        // Advance to "Interested" only from an early stage (never downgrade).
        if (['New', 'Called'].includes(contact.pipeline_phase)) {
          try {
            await base44.asServiceRole.entities.Contact.update(contact.id, { pipeline_phase: 'Interested' });
          } catch (e) {}
        }

        // Log to the contact's activity feed.
        try {
          const c2 = await base44.asServiceRole.entities.Contact.get(contact.id);
          const al = [...(c2.activity_log || []), { type: 'meeting', timestamp: new Date().toISOString(), note: `Meeting booked via Google Calendar: ${ev.summary || 'Meeting'}` }];
          await base44.asServiceRole.entities.Contact.update(contact.id, { activity_log: al, last_activity: new Date().toISOString() });
        } catch (e) {}
        created++;
      }
    }

    return Response.json({ success: true, events: events.length, created });
  } catch (error) {
    console.error('handleCalendarBooking error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}