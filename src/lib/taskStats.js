// Shared task/activity counting utility.
// Ensures the Calendar, Activities, Dashboard, and Today pages all report
// the SAME numbers by using one source of truth for:
//   - which entities count as "tasks" (CalendarEvent + Activity + TodoItem
//     + Contact.followup_date + Opportunity.followup_date)
//   - cross-source deduplication (same contact+date = one item, not 3)
//   - what "overdue" / "due today" / "upcoming" / "completed" mean

export function formatLocalDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function normalizeCalendarEvent(ev, contactMap) {
  const contact = ev.contact_id ? contactMap.get(ev.contact_id) : null;
  return {
    id: `ce-${ev.id}`,
    _rawId: ev.id,
    title: ev.title,
    type: ev.type === "Demo" ? "meeting" : ev.type === "Meeting" ? "meeting" : "task",
    _entity: "CalendarEvent",
    date: ev.date,
    time: ev.time || "",
    status: ev.status,
    contact_id: ev.contact_id,
    contact_name: contact?.name || "",
    company_name: contact?.company || contact?.name || "",
    description: ev.description,
    _raw: ev,
  };
}

function normalizeActivity(act, contactMap) {
  const dateStr = formatLocalDate(act.due_date);
  const contact = act.contact_id ? contactMap.get(act.contact_id) : null;
  return {
    id: `act-${act.id}`,
    _rawId: act.id,
    title: act.subject || act.description || "Activity",
    type: act.type === "meeting" ? "meeting" : act.type === "call" ? "call" : act.type === "email" ? "email" : "task",
    _entity: "Activity",
    date: dateStr,
    time: act.due_date ? `${String(new Date(act.due_date).getHours()).padStart(2, "0")}:${String(new Date(act.due_date).getMinutes()).padStart(2, "0")}` : "",
    status: act.status,
    contact_id: act.contact_id,
    contact_name: act.contact_name || contact?.name || "",
    company_name: contact?.company || contact?.name || act.contact_name || "",
    description: act.description,
    _raw: act,
  };
}

function normalizeTodoItem(todo, contactMap) {
  const dateStr = formatLocalDate(todo.due_date);
  const contact = todo.contact_id ? contactMap.get(todo.contact_id) : null;
  return {
    id: `todo-${todo.id}`,
    _rawId: todo.id,
    title: todo.title,
    type: "task",
    _entity: "TodoItem",
    date: dateStr,
    time: todo.due_date ? `${String(new Date(todo.due_date).getHours()).padStart(2, "0")}:${String(new Date(todo.due_date).getMinutes()).padStart(2, "0")}` : "",
    status: todo.status === "completed" ? "completed" : todo.status === "cancelled" ? "cancelled" : "pending",
    contact_id: todo.contact_id,
    contact_name: todo.contact_name || contact?.name || "",
    company_name: contact?.company || contact?.name || todo.contact_name || "",
    description: todo.description,
    _raw: todo,
  };
}

function normalizeContactFollowup(c) {
  if (!c.followup_date) return null;
  return {
    id: `fu-${c.id}`,
    _rawId: c.id,
    title: `Follow-up: ${c.name}`,
    type: "call",
    _entity: "Contact",
    date: formatLocalDate(c.followup_date),
    time: `${String(new Date(c.followup_date).getHours()).padStart(2, "0")}:${String(new Date(c.followup_date).getMinutes()).padStart(2, "0")}`,
    status: "pending",
    contact_id: c.id,
    contact_name: c.name,
    company_name: c.company || c.name,
    description: c.followup_notes || "",
    _raw: c,
  };
}

// Get the status of an item relative to today.
export function getItemStatus(item, today, contacts) {
  if (item.status === "completed") return "completed";
  if (item.status === "cancelled") return "cancelled";
  // Contact followup: completed if last_activity happened after the followup date
  if (item._entity === "Contact") {
    const c = contacts?.find(x => x.id === item.contact_id);
    if (c?.last_activity && new Date(c.last_activity) > new Date(c.followup_date)) return "completed";
  }
  if (!item.date) return "nodate";
  return item.date < today ? "overdue" : "upcoming";
}

/**
 * Takes raw entity arrays and returns a unified, deduplicated list + counts.
 * All pages should call this to get consistent numbers.
 */
export function computeTaskStats({ events = [], activities = [], todos = [], contacts = [], opportunities = [] }) {
  const today = formatLocalDate(new Date());
  const contactMap = new Map((contacts || []).map(c => [c.id, c]));

  // Cross-source dedup: same contact + date = one item.
  // CalendarEvents are kept first (most specific), then Activities, then
  // TodoItems, then contact/opportunity followups.
  const keyFor = (contactId, date) => `${contactId || ""}_${date || ""}`;
  const seenKeys = new Set();
  (events || []).forEach(e => seenKeys.add(keyFor(e.contact_id, e.date)));

  const dedupedActivities = (activities || []).filter(a => {
    const dateStr = formatLocalDate(a.due_date);
    const k = keyFor(a.contact_id, dateStr);
    if (seenKeys.has(k)) return false;
    seenKeys.add(k);
    return true;
  });

  const dedupedTodos = (todos || []).filter(t => {
    const dateStr = formatLocalDate(t.due_date);
    const k = keyFor(t.contact_id, dateStr);
    if (seenKeys.has(k)) return false;
    seenKeys.add(k);
    return true;
  });

  const dedupedContactFollowups = (contacts || [])
    .map(normalizeContactFollowup)
    .filter(Boolean)
    .filter(f => { const k = keyFor(f.contact_id, f.date); if (seenKeys.has(k)) return false; seenKeys.add(k); return true; });

  const dedupedOppFollowups = (opportunities || [])
    .filter(o => o.followup_date)
    .map(o => {
      const contact = o.contact_id ? contactMap.get(o.contact_id) : null;
      return {
        id: `opp-${o.id}`,
        _rawId: o.id,
        title: `Follow-up: ${o.name}`,
        type: "call",
        _entity: "Opportunity",
        date: formatLocalDate(o.followup_date),
        time: "",
        status: "pending",
        contact_id: o.contact_id,
        contact_name: contact?.name || o.contact_name || "",
        company_name: contact?.company || contact?.name || o.name || "",
        description: o.followup_notes || "",
        _raw: o,
      };
    })
    .filter(f => { const k = keyFor(f.contact_id, f.date); if (seenKeys.has(k)) return false; seenKeys.add(k); return true; });

  // Build unified list
  const allItems = [
    ...(events || []).map(ev => normalizeCalendarEvent(ev, contactMap)),
    ...dedupedActivities.map(act => normalizeActivity(act, contactMap)),
    ...dedupedTodos.map(t => normalizeTodoItem(t, contactMap)),
    ...dedupedContactFollowups,
    ...dedupedOppFollowups,
  ];

  // Compute counts using the SAME status logic everywhere
  const overdue = allItems.filter(i => getItemStatus(i, today, contacts) === "overdue");
  const dueToday = allItems.filter(i => {
    const st = getItemStatus(i, today, contacts);
    return st === "upcoming" && i.date === today;
  });
  const upcoming = allItems.filter(i => getItemStatus(i, today, contacts) === "upcoming" && i.date !== today);
  const completed = allItems.filter(i => getItemStatus(i, today, contacts) === "completed");
  const cancelled = allItems.filter(i => getItemStatus(i, today, contacts) === "cancelled");

  return {
    allItems,
    overdue,
    dueToday,
    upcoming,
    completed,
    cancelled,
    counts: {
      total: allItems.length,
      overdue: overdue.length,
      dueToday: dueToday.length,
      upcoming: upcoming.length,
      completed: completed.length,
      active: overdue.length + dueToday.length + upcoming.length,
    },
  };
}