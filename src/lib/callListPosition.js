// Where does a call-list run actually stand?
//
// Several places carry a position: the list record, the live CallSession
// (and its log of every person worked), and this device's local progress.
// They drift apart: an old tab, another device, or a filtered list can write
// a position far behind the real one, and "freshest wins" then threw the user
// back to call #2 on a list they had worked hundreds deep.
//
// The rule now: a run NEVER moves backward on reopen. Every source is turned
// into a person (never a raw number) and the run resumes at the FURTHEST one,
// including the person right after the furthest contact in the run's log.

const at = (v) => {
  const t = new Date(v || 0).getTime();
  return Number.isFinite(t) ? t : 0;
};

export function resolveCallListPosition({ list, contacts, sessions, progress }) {
  const people = contacts || [];
  const lastIndex = Math.max(0, people.length - 1);
  const indexOf = (id) => (id ? people.findIndex(c => c.id === id) : -1);

  // A finished round starts the next one at the very first contact: anything
  // saved before the last round was finished (or stamped with an older round)
  // belongs to that old round and must not pull the new one to its end.
  const round = (list?.completion_count || 0) + 1;
  const lastDone = Math.max(0, ...(sessions || []).filter(s => s?.completed_at).map(s => at(s.completed_at)));
  const fromThisRound = (r, t) => (r == null || r >= round) && at(t) > lastDone;

  const active = [...(sessions || [])]
    .filter(s => s && s.is_active !== false && !s.completed_at && fromThisRound(s.completion_number, s.updated_date || s.started_at))
    .sort((a, b) => at(b.updated_date || b.started_at) - at(a.updated_date || a.started_at))[0];

  // Local progress only counts when it belongs to the live run (or there is
  // no live run) — a leftover from a finished run must not drag it around.
  const local = progress?.savedAt && fromThisRound(progress.round, progress.savedAt) && (!active || !progress.sessionId || progress.sessionId === active.id || progress.activeSessionId === active.id) ? progress : null;

  // The run's log: the longer of the session's and this device's copy.
  const sessionLog = active?.session_log || [];
  const localLog = local?.sessionLog || [];
  const log = localLog.length > sessionLog.length ? localLog : sessionLog;

  const positions = [];
  if (active) positions.push(indexOf(active.current_contact_id));
  if (local) positions.push(indexOf(local.currentContactId));
  // The list's own anchor only belongs to the live run (it's cleared when a
  // run finishes), so it's safe to trust whenever it is set.
  if (list?.last_contact_id && at(list.last_active_date) > lastDone) positions.push(indexOf(list.last_contact_id));
  // Furthest person actually worked this run → resume on the one after them.
  const furthestWorked = Math.max(-1, ...log.map(e => indexOf(e?.contactId)));
  if (furthestWorked >= 0) positions.push(Math.min(furthestWorked + 1, lastIndex));

  const best = Math.max(-1, ...positions);
  const index = best >= 0 ? Math.min(best, lastIndex) : 0;

  const source = active ? "session" : local ? "local" : best >= 0 ? "list" : "start";
  return {
    source,
    index,
    contactId: people[index]?.id || null,
    called: log.length,
    log,
    sessionId: active?.id || local?.sessionId || local?.activeSessionId || null,
    callSeconds: 0,
    startedAt: active?.started_at || local?.startedAt || null,
  };
}

// The next person at or after `fromId` (in full-list order) who is still on
// the filtered list — used when a start-of-session filter hides the person the
// run was on, so the run moves FORWARD instead of jumping back to the top.
export function nextVisibleIndex(fullList, visibleList, fromId) {
  const visible = new Set((visibleList || []).map(c => c.id));
  const start = Math.max(0, (fullList || []).findIndex(c => c.id === fromId));
  for (let i = start; i < (fullList || []).length; i++) {
    if (visible.has(fullList[i].id)) return (visibleList || []).findIndex(c => c.id === fullList[i].id);
  }
  return Math.max(0, (visibleList || []).length - 1);
}