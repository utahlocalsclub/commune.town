import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const data = body.data || {};
    const oldData = body.old_data || {};
    const changed = body.changed_fields || [];

    // Only act when followup_date was set (changed and now has a value)
    if (!changed.includes("followup_date") || !data.followup_date) {
      return Response.json({ skipped: true, reason: "followup_date not set" });
    }

    // Avoid re-booking if the value didn't actually change
    if (oldData.followup_date === data.followup_date) {
      return Response.json({ skipped: true, reason: "followup_date unchanged" });
    }

    // Authorization: require an authenticated caller AND a payload that matches a
    // real contact's stored follow-up date. Prevents unauthenticated or abusive
    // callers from crafting payloads to spam the owner's Google Calendar or mutate
    // contact records. (Workflow calls with no record reference skip above.)
    const user = await base44.auth.me().catch(() => null);
    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    if (!data.id) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const contact = await base44.asServiceRole.entities.Contact.get(data.id).catch(() => null);
    if (!contact || data.followup_date !== contact.followup_date) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // Idempotency: if this exact slot was already auto-booked and logged, don't
    // book it AGAIN — the workflow re-fires on unrelated contact edits, which
    // is what created duplicate "Auto-booked follow-up" feed cards.
    const target = new Date(data.followup_date);
    const parseNoteSlot = (note) => {
      const m = /(\d{1,2})\/(\d{1,2})\/(\d{4}), (\d{1,2}):(\d{2})/.exec(String(note || ""));
      if (!m) return null;
      const ms = new Date(+m[3], +m[1] - 1, +m[2], +m[4], +m[5]).getTime();
      return isNaN(ms) ? null : ms;
    };
    const alreadyLogged = (contact.activity_log || []).some(e => {
      if (e.removed || !String(e.note || "").startsWith("Auto-booked follow-up")) return false;
      const slot = parseNoteSlot(e.note);
      return slot != null && Math.abs(slot - target.getTime()) < 60000;
    });
    if (alreadyLogged) {
      return Response.json({ skipped: true, reason: "follow-up slot already booked and logged" });
    }

    // Book on the contact owner's calendar. Skip when they have not connected
    // one — do not write the event onto the app owner's shared calendar.
    const calendar = await resolveActingConnection(base44, 'googlecalendar', contact.created_by_id);
    if (!calendar?.accessToken) {
      return Response.json({ skipped: true, reason: 'Google Calendar is not connected for this user' });
    }
    const headers = { 'Authorization': `Bearer ${calendar.accessToken}`, 'Content-Type': 'application/json' };
    const timeZone = "America/New_York";

    const start = new Date(data.followup_date);
    const end = new Date(start.getTime() + 30 * 60000);
    const contactName = data.name || contact.name || "Contact";
    const note = data.followup_notes || contact.followup_notes || "";

    const eventBody = {
      summary: `Call Back: ${contactName}`,
      description: `Follow-up call with ${contactName}${data.company ? ` (${data.company})` : ""}.${note ? `\n\nNotes: ${note}` : ""}`,
      start: { dateTime: start.toISOString(), timeZone },
      end: { dateTime: end.toISOString(), timeZone },
      reminders: { useDefault: true }
    };

    const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers,
      body: JSON.stringify(eventBody)
    });

    if (!res.ok) {
      const err = await res.text();
      return Response.json({ error: err }, { status: res.status });
    }

    const event = await res.json();

    // Also create the IN-APP activity record so the follow-up shows up in the
    // contact card's "In Progress" list, the calendar, and reporting — booking
    // only into Google left these follow-ups invisible on the site.
    const createdEvent = await base44.asServiceRole.entities.CalendarEvent.create({
      title: `Call Back: ${contactName}`,
      type: "Call",
      date: start.toISOString().split("T")[0],
      time: start.toTimeString().slice(0, 5),
      duration_minutes: 30,
      description: `Follow-up call with ${contactName}${data.company ? ` (${data.company})` : ""}.${note ? `\n\nNotes: ${note}` : ""}`,
      contact_id: data.id,
      status: "scheduled",
      google_event_id: event.id,
    }).catch(() => null);

    // Log the activity on the contact — linked to the entity so the feed shows
    // ONE card with the real date, not a detached note.
    const now = new Date().toISOString();
    const entry = {
      type: "call_back",
      timestamp: now,
      note: `Auto-booked follow-up in Google Calendar: ${start.toLocaleString()}`,
      due_date: start.toISOString(),
    };
    if (createdEvent?.id) {
      entry.entity_id = createdEvent.id;
      entry.entity_type = "CalendarEvent";
    }
    const log = [...(contact.activity_log || []), entry];
    await base44.asServiceRole.entities.Contact.update(data.id, { activity_log: log, last_activity: now });

    return Response.json({ success: true, eventId: event.id, calendarEventId: createdEvent?.id || null });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});