import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';

// Public deck-booking endpoint (no login — deck viewers are anonymous leads).
// "slots": returns the owner's Google Calendar busy intervals for the next 8
// days so the viewer can offer real free time slots.
// "book": books a 30-minute call on the owner's Google Calendar (with a
// Google Meet link + the lead as attendee), records a CalendarEvent, links the
// CRM contact by email, and notifies the deck owner by email.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { action, deck_id } = body;

    if (!deck_id) return Response.json({ error: 'Missing deck' }, { status: 400 });
    let deck = null;
    try {
      const decks = await base44.asServiceRole.entities.Deck.filter({ id: deck_id });
      deck = (decks || [])[0] || null;
    } catch (e) {
      console.error('Deck lookup failed:', e.message);
    }
    if (!deck) return Response.json({ error: 'Deck not found' }, { status: 404 });

    // Only the deck owner's calendar. A deck owned by someone else must not
    // offer or book times on the app owner's shared calendar.
    const calendar = await resolveActingConnection(base44, 'googlecalendar', deck.created_by_id);
    const accessToken = calendar?.accessToken;
    if (!accessToken) return Response.json({ error: 'Booking calendar is not available right now' }, { status: 503 });

    if (action === 'slots') {
      const timeMin = new Date().toISOString();
      const timeMax = new Date(Date.now() + 8 * 24 * 3600 * 1000).toISOString();
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&maxResults=250&singleEvents=true&orderBy=startTime`;
      const res = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
      if (!res.ok) return Response.json({ error: 'Calendar unavailable' }, { status: 502 });
      const data = await res.json();
      const busy = (data.items || [])
        .filter(e => e.start && e.start.dateTime)
        .map(e => ({ start: e.start.dateTime, end: (e.end && e.end.dateTime) || e.start.dateTime }));
      return Response.json({ busy });
    }

    if (action === 'book') {
      const { slot, name, email, phone, notes } = body;
      const start = new Date(slot || '');
      if (!slot || isNaN(start.getTime())) return Response.json({ error: 'Invalid time slot' }, { status: 400 });
      if (start.getTime() < Date.now() || start.getTime() > Date.now() + 14 * 24 * 3600 * 1000) {
        return Response.json({ error: 'Time slot out of range' }, { status: 400 });
      }
      const leadEmail = String(email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(leadEmail)) return Response.json({ error: 'A valid email is required' }, { status: 400 });
      const leadName = String(name || '').trim() || 'Lead';
      const timeZone = body.timeZone || 'America/New_York';
      const end = new Date(start.getTime() + 30 * 60000);

      // Create the Google Calendar event with a Meet link + the lead as attendee
      const eventBody = {
        summary: `Call — ${leadName} (${deck.title})`,
        description: `Booked from deck "${deck.title}".${phone ? `\nPhone: ${phone}` : ''}${notes ? `\nNotes: ${notes}` : ''}`,
        start: { dateTime: start.toISOString(), timeZone },
        end: { dateTime: end.toISOString(), timeZone },
        attendees: [{ email: leadEmail }],
        reminders: { useDefault: true },
        conferenceData: { createRequest: { requestId: `deckbook-${Date.now()}`, conferenceSolutionKey: { type: 'hangoutsMeet' } } },
      };
      const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1', {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(eventBody),
      });
      if (!res.ok) {
        const err = await res.text();
        console.error('Deck booking GC create failed:', res.status, err);
        return Response.json({ error: 'Could not save the booking — pick another slot' }, { status: 502 });
      }
      const event = await res.json();
      const meetLink = event.hangoutLink || (event.conferenceData?.entryPoints || []).find(ep => ep.entryPointType === 'video')?.uri || null;

      // Local date/time parts in the requested timezone
      const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
      const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hour12: false });
      const date = dateFmt.format(start);
      const time = timeFmt.format(start);

      // Link the CRM contact by email (if one exists)
      let contact = null;
      try {
        const matches = await base44.asServiceRole.entities.Contact.filter({ email: leadEmail, created_by_id: deck.created_by_id });
        contact = (matches || [])[0] || null;
      } catch (e) {}

      try {
        await base44.asServiceRole.entities.CalendarEvent.create({
          title: `Call — ${leadName}`,
          type: 'Call',
          date,
          time,
          duration_minutes: 30,
          status: 'scheduled',
          contact_id: contact ? contact.id : null,
          contact_name: contact ? contact.name : leadName,
          description: `Booked from deck "${deck.title}"${phone ? ` · ${phone}` : ''}${notes ? ` · ${notes}` : ''}`,
          google_event_id: event.id,
          priority: 'medium',
        });
      } catch (e) { console.error('CalendarEvent create failed:', e.message); }

      // Advance the contact's pipeline + log to their activity feed
      if (contact) {
        try {
          if (['New', 'Called'].includes(contact.pipeline_phase)) {
            await base44.asServiceRole.entities.Contact.update(contact.id, { pipeline_phase: 'Interested' });
          }
          const c2 = await base44.asServiceRole.entities.Contact.get(contact.id);
          const log = [...(c2.activity_log || []), { type: 'meeting', timestamp: new Date().toISOString(), note: `Call booked from deck "${deck.title}" for ${date} ${time}` }];
          await base44.asServiceRole.entities.Contact.update(contact.id, { activity_log: log, last_activity: new Date().toISOString() });
        } catch (e) { console.error('Contact pipeline update failed:', e.message); }
      }

      // Notify the deck owner
      if (deck.created_by) {
        try {
          const when = new Date(start).toLocaleString('en-US', { timeZone, weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: deck.created_by,
            subject: `📅 New call booked — ${deck.title}`,
            body: `${leadName} (${leadEmail}${phone ? ', ' + phone : ''}) booked a call for ${when} from your deck "${deck.title}".${meetLink ? `\n\nMeet link: ${meetLink}` : ''}`,
          });
        } catch (e) { console.error('Owner notify failed:', e.message); }
      }

      return Response.json({ success: true, meetLink, when: start.toISOString(), date, time, linkedContact: !!contact });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('deckBooking error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}