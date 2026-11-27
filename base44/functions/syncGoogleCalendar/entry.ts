import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';
import { actingAccountId, onlyOwned } from '../../shared/accountScope.ts';

// Pulls Google Calendar events + Google Tasks and reconciles them against the
// website's CalendarEvent / TodoItem records that have a google_event_id.
// When a linked event was edited on Google (title, date, time, location,
// status) the change is applied to the website entity so reporting stays
// consistent across both platforms. Events/tasks deleted on Google are marked
// cancelled/completed on the website (never hard-deleted, to preserve history).
// Runs as the service role so it works in a scheduled workflow with no user.
Deno.serve(async (req) => {
  try {
    const body = await req.json().catch(() => ({}));
    const base44 = createClientFromRequest(req);
    const ownerId = await actingAccountId(base44);
    const conn = await resolveActingConnection(base44, 'googlecalendar', ownerId);
    if (!conn) return Response.json({ error: 'Google Calendar not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const accessToken = conn.accessToken;
    const headers = { 'Authorization': `Bearer ${accessToken}`, 'Content-Type': 'application/json' };

    const now = Date.now();
    const timeMin = new Date(now - 90 * 86400000).toISOString();
    const timeMax = new Date(now + 180 * 86400000).toISOString();

    // 1. List Google Calendar events (past 90d, next 180d).
    let gcEvents = [];
    try {
      const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?timeMin=${encodeURIComponent(timeMin)}&timeMax=${encodeURIComponent(timeMax)}&maxResults=250&singleEvents=true&orderBy=startTime&showDeleted=true`;
      const res = await fetch(url, { headers });
      if (res.ok) { const d = await res.json(); gcEvents = d.items || []; }
      else { console.error('GC list failed:', await res.text()); }
    } catch (e) { console.error('GC list error:', e); }

    // 2. List Google Tasks (all, including completed).
    let gcTasks = [];
    try {
      const res = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?showCompleted=true&maxResults=100&showDeleted=true', { headers });
      if (res.ok) { const d = await res.json(); gcTasks = d.items || []; }
      else { console.error('GT list failed:', await res.text()); }
    } catch (e) { console.error('GT list error:', e); }

    // 3. Load website entities that are linked to a Google event/task.
    const calEvents = onlyOwned(await base44.asServiceRole.entities.CalendarEvent.filter({ created_by_id: ownerId }, '-updated_date', 500), ownerId);
    const todos = onlyOwned(await base44.asServiceRole.entities.TodoItem.filter({ created_by_id: ownerId }, '-updated_date', 500), ownerId);

    const calByGid = new Map();
    (calEvents || []).forEach(e => { if (e.google_event_id) calByGid.set(e.google_event_id, e); });
    const todoByGid = new Map();
    (todos || []).forEach(t => { if (t.google_event_id) todoByGid.set(t.google_event_id, t); });

    const gcEventMap = new Map(gcEvents.map(e => [e.id, e]));
    const gcTaskMap = new Map(gcTasks.map(t => [t.id, t]));

    let updated = 0, cancelled = 0, completed = 0;
    const marker = `Synced from Google Calendar on ${new Date().toLocaleString('en-US')}`;

    const toLocalDate = (iso) => {
      const d = new Date(iso);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const toLocalTime = (iso) => {
      const d = new Date(iso);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    };
    // Import typing — only REAL meetings come in as meetings. "Follow-up
    // call", "call back", "remind me", and task-like Google titles are typed
    // Call / Reminder / Task so the calendar never shows tasks as meetings.
    const classifyImportedType = (summary) => {
      const s = (summary || '').toLowerCase();
      if (/demo/.test(s)) return 'Demo';
      if (/call|follow[- ]?up|ring back|phone/.test(s)) return 'Call';
      if (/task|to[- ]?do|vm sequence/.test(s)) return 'Task';
      if (/remind/.test(s)) return 'Reminder';
      if (/appoint|appt/.test(s)) return 'Appointment';
      return 'Meeting';
    };

    // 4. Reconcile existing CalendarEvents linked to a Google event.
    for (const [gid, ev] of calByGid) {
      const g = gcEventMap.get(gid);
      if (!g) continue; // not in window — skip
      const changes = {};
      // Deleted/cancelled on Google → mark cancelled on the website.
      if (g.status === 'cancelled') {
        if (ev.status !== 'cancelled') { changes.status = 'cancelled'; changes.outcome_notes = marker; cancelled++; }
      } else {
        if (g.summary && g.summary !== ev.title) changes.title = g.summary;
        if ((g.location || '') !== (ev.location || '')) changes.location = g.location || '';
        const startISO = g.start?.dateTime;
        const endISO = g.end?.dateTime;
        if (startISO) {
          const dateStr = toLocalDate(startISO);
          const timeStr = toLocalTime(startISO);
          if (dateStr !== ev.date) changes.date = dateStr;
          if (timeStr !== (ev.time || '')) changes.time = timeStr;
          if (endISO) {
            const dur = Math.round((new Date(endISO) - new Date(startISO)) / 60000);
            if (dur && dur !== ev.duration_minutes) changes.duration_minutes = dur;
          }
        }
        // Status: a Google event restored to confirmed re-opens a cancelled website event.
        if (g.status === 'confirmed' && ev.status === 'cancelled') changes.status = 'scheduled';
        if (Object.keys(changes).length) { changes.outcome_notes = marker; updated++; }
      }
      if (Object.keys(changes).length) {
        try { await base44.asServiceRole.entities.CalendarEvent.update(ev.id, changes); }
        catch (e) { console.error('CalendarEvent sync update failed:', e); }
      }
    }

    // 5. Reconcile existing TodoItems linked to a Google Task.
    for (const [gid, todo] of todoByGid) {
      const g = gcTaskMap.get(gid);
      if (!g) continue;
      const changes = {};
      if (g.title && g.title !== todo.title) changes.title = g.title;
      if (g.notes && g.notes !== todo.description) changes.description = g.notes;
      if (g.due) {
        const dueISO = new Date(g.due).toISOString();
        if (dueISO !== todo.due_date) changes.due_date = dueISO;
      }
      if (g.status === 'completed' && todo.status !== 'completed') {
        changes.status = 'completed'; changes.outcome_notes = marker; completed++;
      } else if (g.status === 'needsAction' && todo.status === 'completed') {
        changes.status = 'pending';
      }
      if (Object.keys(changes).length) {
        if (!changes.outcome_notes) changes.outcome_notes = marker;
        try { await base44.asServiceRole.entities.TodoItem.update(todo.id, changes); updated++; }
        catch (e) { console.error('TodoItem sync update failed:', e); }
      }
    }

    // 6. IMPORT — events/tasks created directly in Google that don't exist on
    // the site yet. Without this, anything the user creates in the Google
    // Calendar app never appears on the site (the reconcile above only updates
    // already-linked records). Only FUTURE items are imported so past history
    // doesn't flood the overdue lists. When a user is present, imports are
    // created through their own scope so RLS stamps them as theirs; in a
    // scheduled run (no user) the service role is used, which admins see.
    let me = null;
    try { me = await base44.auth.me(); } catch (e) { /* scheduled run */ }
    const asUser = me ? base44.entities : base44.asServiceRole.entities;
    const teamId = me && me.active_workspace === 'team' && me.active_team_id ? me.active_team_id : null;

    // Dedupe set: the records of whoever is syncing (own records in user mode,
    // all records in scheduled mode).
    const ownCalIds = new Set();
    const ownTodoIds = new Set();
    const ownActIds = new Set();
    let ownEvents = [];
    let ownTodos = [];
    try {
      ownEvents = (await asUser.CalendarEvent.list('-updated_date', 500)) || [];
      ownEvents.forEach(e => { if (e.google_event_id) ownCalIds.add(e.google_event_id); });
      ownTodos = (await asUser.TodoItem.list('-updated_date', 500)) || [];
      ownTodos.forEach(t => { if (t.google_event_id) ownTodoIds.add(t.google_event_id); });
      // Activities can also link to Google events (site → Google push), so
      // their ids count as "already exist on the site" for import dedupe.
      const ownActs0 = await asUser.Activity.filter({ google_event_id: { $exists: true } }, '-updated_date', 500);
      (ownActs0 || []).forEach(a => { if (a.google_event_id) ownActIds.add(a.google_event_id); });
    } catch (e) { console.error('Sync own-records load failed:', e); }

    const todayStr = toLocalDate(new Date().toISOString());
    const recentStr = toLocalDate(new Date(Date.now() - 14 * 86400000).toISOString());
    let importedEvents = 0, importedTasks = 0;

    for (const g of gcEvents) {
      if (g.status === 'cancelled') continue;
      if (ownCalIds.has(g.id) || ownActIds.has(g.id) || ownTodoIds.has(g.id)) continue;
      const startISO = g.start?.dateTime || null;
      const startDate = startISO ? toLocalDate(startISO) : (g.start?.date || null);
      if (!startDate || startDate < recentStr) continue;
      // Meetings in the recent past already happened — import them as completed
      // so they show on the calendar without flooding the overdue lists.
      const isPast = startDate < todayStr;
      try {
        await asUser.CalendarEvent.create({
          title: g.summary || '(no title)',
          type: classifyImportedType(g.summary),
          date: startDate,
          time: startISO ? toLocalTime(startISO) : '',
          duration_minutes: g.end?.dateTime && startISO
            ? Math.max(5, Math.round((new Date(g.end.dateTime) - new Date(startISO)) / 60000))
            : 60,
          description: g.description || '',
          location: g.location || '',
          status: isPast ? 'completed' : 'scheduled',
          google_event_id: g.id,
          ...(teamId ? { team_id: teamId } : {}),
        });
        importedEvents++;
      } catch (e) { console.error('Event import failed:', e); }
    }

    for (const g of gcTasks) {
      if (g.status === 'completed' || !g.due) continue;
      if (ownTodoIds.has(g.id)) continue;
      if (toLocalDate(g.due) < todayStr) continue;
      try {
        await asUser.TodoItem.create({
          title: g.title || 'Task',
          description: g.notes || '',
          due_date: g.due,
          status: 'pending',
          google_event_id: g.id,
          ...(teamId ? { team_id: teamId } : {}),
        });
        importedTasks++;
      } catch (e) { console.error('Task import failed:', e); }
    }

    // 7. PUSH — upcoming items created on the SITE that don't exist on Google
    // yet (meetings, tasks and callbacks made from contact cards, call
    // sessions or automations). Each becomes a Google Calendar event linked
    // back via google_event_id so future syncs keep it updated. Deduped by
    // contact+date (same preference as the calendar page: CalendarEvent >
    // Activity > TodoItem) and limited to future dates so past history isn't
    // duplicated onto Google.
    const timeZone = body.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    let pushed = 0;
    const PUSH_LIMIT = 200;
    const pushedKeys = new Set();
    const addDays = (dateStr, n) => {
      const d = new Date(dateStr + 'T00:00:00');
      d.setDate(d.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    // Dedupe vs Google: before pushing, check whether an event with the SAME
    // title already exists on Google Calendar for that date (loaded in step
    // 1). If it does, link the site record to it instead of creating ANOTHER
    // one — this is what produced the duplicate "Call Back" /
    // "Follow-Up Call" events on Google Calendar.
    const findOnGoogle = (summary, dateStr) => (gcEvents || []).find(g => {
      if (g.status === 'cancelled') return false;
      const d = g.start?.dateTime ? toLocalDate(g.start.dateTime) : (g.start?.date || '');
      return d === dateStr && String(summary || '').trim().toLowerCase() === String(g.summary || '').trim().toLowerCase();
    });

    const gcPush = async (payload) => {
      try {
        const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', { method: 'POST', headers, body: JSON.stringify(payload) });
        if (!res.ok) { console.error('GC push failed:', await res.text()); return null; }
        return await res.json();
      } catch (e) { console.error('GC push error:', e); return null; }
    };

    for (const ev of (ownEvents || [])) {
      if (pushed >= PUSH_LIMIT) break;
      if (ev.google_event_id || ev.status !== 'scheduled' || !ev.date) continue;
      if (ev.date < todayStr || ev.date > addDays(todayStr, 180)) continue;
      const key = `${ev.contact_id || ''}_${ev.date}`;
      if (pushedKeys.has(key)) continue;
      pushedKeys.add(key);
      const alreadyOnGoogle = findOnGoogle(ev.title, ev.date);
      if (alreadyOnGoogle) {
        try { await asUser.CalendarEvent.update(ev.id, { google_event_id: alreadyOnGoogle.id }); } catch (e) { console.error('CalendarEvent re-link failed:', e); }
        continue;
      }
      const [h, m] = (ev.time || '09:00').split(':').map(Number);
      const endMins = h * 60 + m + (ev.duration_minutes || 60);
      const payload = ev.time
        ? {
            summary: ev.title || 'Meeting', description: ev.description || '', location: ev.location || '',
            start: { dateTime: `${ev.date}T${ev.time}:00`, timeZone },
            end: { dateTime: `${ev.date}T${String(Math.floor(endMins / 60) % 24).padStart(2, '0')}:${String(endMins % 60).padStart(2, '0')}:00`, timeZone },
          }
        : { summary: ev.title || 'Meeting', description: ev.description || '', start: { date: ev.date }, end: { date: addDays(ev.date, 1) } };
      const g = await gcPush(payload);
      if (g?.id) {
        try { await asUser.CalendarEvent.update(ev.id, { google_event_id: g.id }); pushed++; }
        catch (e) { console.error('CalendarEvent push-link failed:', e); }
      }
    }

    let ownActs = [];
    try { ownActs = await asUser.Activity.filter({ status: 'planned' }, '-updated_date', 500); } catch (e) { console.error('Sync activity load failed:', e); }
    for (const a of (ownActs || [])) {
      if (pushed >= PUSH_LIMIT) break;
      if (a.google_event_id || !a.due_date) continue;
      const dueDate = toLocalDate(a.due_date);
      if (dueDate < todayStr || dueDate > addDays(todayStr, 180)) continue;
      const key = `${a.contact_id || ''}_${dueDate}`;
      if (pushedKeys.has(key)) continue;
      pushedKeys.add(key);
      const aSummary = a.subject || a.description || `${a.type} activity`;
      const alreadyA = findOnGoogle(aSummary, dueDate);
      if (alreadyA) {
        try { await asUser.Activity.update(a.id, { google_event_id: alreadyA.id }); } catch (e) { console.error('Activity re-link failed:', e); }
        continue;
      }
      const g = await gcPush({ summary: aSummary, description: a.description || '', start: { date: dueDate }, end: { date: addDays(dueDate, 1) } });
      if (g?.id) {
        try { await asUser.Activity.update(a.id, { google_event_id: g.id }); pushed++; }
        catch (e) { console.error('Activity push-link failed:', e); }
      }
    }

    for (const t of (ownTodos || [])) {
      if (pushed >= PUSH_LIMIT) break;
      if (t.google_event_id || !t.due_date) continue;
      if (!['pending', 'in_progress', 'open'].includes(t.status)) continue;
      const dueDate = toLocalDate(t.due_date);
      if (dueDate < todayStr || dueDate > addDays(todayStr, 180)) continue;
      const key = `${t.contact_id || ''}_${dueDate}`;
      if (pushedKeys.has(key)) continue;
      pushedKeys.add(key);
      const alreadyT = findOnGoogle(t.title || 'Task', dueDate);
      if (alreadyT) {
        try { await asUser.TodoItem.update(t.id, { google_event_id: alreadyT.id }); } catch (e) { console.error('TodoItem re-link failed:', e); }
        continue;
      }
      const g = await gcPush({ summary: t.title || 'Task', description: t.description || '', start: { date: dueDate }, end: { date: addDays(dueDate, 1) } });
      if (g?.id) {
        try { await asUser.TodoItem.update(t.id, { google_event_id: g.id }); pushed++; }
        catch (e) { console.error('TodoItem push-link failed:', e); }
      }
    }

    return Response.json({ success: true, updated, cancelled, completed, importedEvents, importedTasks, pushed, gcEvents: gcEvents.length, gcTasks: gcTasks.length });
  } catch (error) {
    console.error('syncGoogleCalendar error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
});