// Scheduled call activities — the "I planned to call this person" records.
// One place that FINDS them (CalendarEvent Call, planned call Activity,
// pending call TodoItem, contact callback date), COMPLETES them the moment a
// call is placed in the system, and MOVES them when the user wants to call
// back later. Nothing here asks the user to tick a box manually.
import { base44 } from "@/api/base44Client";
import { removeContactFromCallLists } from "@/lib/callListExclusions";

const CALL_WORD = /\bcall\b|\bcallback\b|\bcall\s*back\b/i;

export const isCallTitle = (title) => CALL_WORD.test(String(title || ""));

const pad = (n) => String(n).padStart(2, "0");

/**
 * Now + N business days (skips Sat/Sun), at 9:00 AM local — the default
 * "call back later" slot.
 */
export function businessDaysFromNow(days) {
  const d = new Date();
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  d.setHours(9, 0, 0, 0);
  return d;
}

export function tomorrowMorning() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

export function daysFromNow(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(9, 0, 0, 0);
  return d;
}

/** Every scheduled call on this contact, across all four places one can live. */
export async function findScheduledCalls(contactId) {
  if (!contactId) return [];
  const [contact, events, activities, todos] = await Promise.all([
    base44.entities.Contact.get(contactId).catch(() => null),
    base44.entities.CalendarEvent.filter({ contact_id: contactId }).catch(() => []),
    base44.entities.Activity.filter({ contact_id: contactId }).catch(() => []),
    base44.entities.TodoItem.filter({ contact_id: contactId }).catch(() => []),
  ]);
  const items = [];
  if (contact?.followup_date) {
    items.push({ entity: "Contact", id: contactId, title: "Scheduled callback", due: contact.followup_date });
  }
  (events || [])
    .filter(e => e.status === "scheduled" && (e.type === "Call" || isCallTitle(e.title)))
    .forEach(e => items.push({ entity: "CalendarEvent", id: e.id, title: e.title || "Call", due: e.date, google_event_id: e.google_event_id }));
  (activities || [])
    .filter(a => a.status === "planned" && a.type === "call")
    .forEach(a => items.push({ entity: "Activity", id: a.id, title: a.subject || "Call", due: a.due_date }));
  (todos || [])
    .filter(t => (t.status === "pending" || t.status === "in_progress") && isCallTitle(t.title))
    .forEach(t => items.push({ entity: "TodoItem", id: t.id, title: t.title, due: t.due_date, google_event_id: t.google_event_id }));
  return items;
}

/** Marks every scheduled call on this contact done. Returns how many. */
export async function completeScheduledCalls(contactId) {
  if (!contactId) return 0;
  let items = [];
  try { items = await findScheduledCalls(contactId); } catch { return 0; }
  let done = 0;
  for (const it of items) {
    try {
      if (it.entity === "Contact") {
        await base44.entities.Contact.update(contactId, { followup_date: null });
      } else if (it.entity === "CalendarEvent") {
        await base44.entities.CalendarEvent.update(it.id, { status: "completed", outcome: "completed" });
      } else if (it.entity === "Activity") {
        await base44.entities.Activity.update(it.id, { status: "completed" });
      } else {
        await base44.entities.TodoItem.update(it.id, { status: "completed", outcome: "completed" });
      }
      done++;
    } catch (e) {
      console.error("Completing scheduled call failed:", e);
    }
  }
  return done;
}

/**
 * Moves the contact's scheduled call to `date` — rescheduling what already
 * exists instead of stacking a second task on top of it. Creates a follow-up
 * call task when nothing was scheduled.
 */
export async function pushScheduledCalls(contactId, contactName, date, note) {
  if (!contactId) return 0;
  const when = date instanceof Date ? date : new Date(date);
  const iso = when.toISOString();
  let items = [];
  try { items = await findScheduledCalls(contactId); } catch {}
  const description = note || "Call back";
  if (!items.length) {
    await base44.entities.TodoItem.create({
      title: "Follow-Up Call",
      description,
      due_date: iso,
      status: "pending",
      priority: "medium",
      contact_id: contactId,
      contact_name: contactName || "",
    });
    await base44.entities.Contact.update(contactId, { followup_date: iso }).catch(() => {});
    return 1;
  }
  for (const it of items) {
    try {
      if (it.entity === "Contact") {
        await base44.entities.Contact.update(contactId, { followup_date: iso });
      } else if (it.entity === "CalendarEvent") {
        await base44.entities.CalendarEvent.update(it.id, {
          date: `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`,
          time: `${pad(when.getHours())}:${pad(when.getMinutes())}`,
          status: "scheduled",
        });
      } else if (it.entity === "Activity") {
        await base44.entities.Activity.update(it.id, { due_date: iso, status: "planned" });
      } else {
        await base44.entities.TodoItem.update(it.id, { due_date: iso, status: "pending" });
      }
    } catch (e) {
      console.error("Pushing scheduled call failed:", e);
    }
  }
  return items.length;
}

/** Tags the contact and drops them from every call list — same rules as the
 *  in-session "Not Interested" / "Not a Good Fit" outcome buttons. */
export async function markCallOutcome(ws, contact, kind) {
  if (!contact?.id) return;
  const tag = kind === "not_good_fit" ? "Not a Good Fit" : "Not Interested";
  const now = new Date().toISOString();
  await base44.entities.Contact.update(contact.id, {
    tags: [...new Set([...(contact.tags || []), tag])],
    pipeline_phase: "Lost",
    call_list_status: kind === "not_good_fit" ? "not_fit" : "said_no",
    followup_date: null,
    last_activity: now,
  });
  if (ws) await removeContactFromCallLists(ws, contact.id).catch(() => {});
}

// ── Next-steps prompt plumbing ────────────────────────────────────────────
// A call can be placed from any card on any page, so the prompt is opened
// through this small bus and rendered once, high in the tree.
const listeners = new Set();
const promptedAt = new Map();
const PROMPT_TTL_MS = 15 * 60 * 1000;

/** True when this contact already got the next-steps prompt just now, so a
 *  dial + Next Call never asks the same question twice. */
export function wasPrompted(contactId) {
  const at = promptedAt.get(contactId);
  return !!at && (Date.now() - at) < PROMPT_TTL_MS;
}

export function openCallNextSteps(payload) {
  if (payload?.contact?.id) promptedAt.set(payload.contact.id, Date.now());
  listeners.forEach(fn => fn(payload));
}

export function subscribeCallNextSteps(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}