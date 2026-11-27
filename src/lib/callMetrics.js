// Call tracking metadata helpers — time-of-day buckets + industry resolution.
// Saved on every call record so we can later report/filter "when do I call
// the most" and "which industries pick up at what times."

/**
 * Buckets a Date into morning / afternoon / evening / off_hours.
 *  6:00am–10:59am  → morning
 * 11:00am–2:59pm  → afternoon
 *  3:00pm–7:59pm  → evening
 *  else           → off_hours
 */
export function getTimeOfDay(date = new Date()) {
  const h = new Date(date).getHours();
  if (h >= 6 && h < 11) return "morning";
  if (h >= 11 && h < 15) return "afternoon";
  if (h >= 15 && h < 20) return "evening";
  return "off_hours";
}

/**
 * Resolves the best industry label for a contact (for per-call tracking).
 * Falls back through every industry-like field so a call is never logged
 * without an industry when one exists anywhere on the record.
 */
export function getContactIndustry(contact = {}) {
  if (!contact) return "";
  const arr = contact.industries;
  if (Array.isArray(arr) && arr.length) return arr[0];
  return (
    contact.call_list_industry ||
    contact.google_category ||
    contact.sub_industry ||
    contact.category ||
    ""
  );
}

/**
 * Builds the metadata block attached to every call record.
 * Returns { called_at, time_of_day, industry }.
 */
export function buildCallMetadata(contact, date = new Date()) {
  return {
    called_at: new Date(date).toISOString(),
    time_of_day: getTimeOfDay(date),
    industry: getContactIndustry(contact),
  };
}

export const TIME_OF_DAY_LABELS = {
  morning: "Morning (6–11am)",
  afternoon: "Afternoon (11am–3pm)",
  evening: "Evening (3–8pm)",
  off_hours: "Off-hours",
};

export const TIME_OF_DAY_ORDER = ["morning", "afternoon", "evening", "off_hours"];

// Re-dial window: two Call-button presses within this many milliseconds for
// the same contact count as ONE call (handles dialer errors / re-dials).
export const REDIAL_DEDUP_MS = 3 * 60 * 1000;

/**
 * Builds deduped call-record updates for a contact's call_history + call_count.
 * If a call was already recorded for this contact within REDIAL_DEDUP_MS, this
 * is a re-dial — returns isRedial=true and NO count/history changes (the call
 * was already counted). Otherwise returns the new history entry + incremented
 * call_count + last_call_date.
 *
 * @param {object} contact - current contact (needs call_history, call_count)
 * @param {object} opts - { note, outcome, meta }
 * @returns {{ isRedial: boolean, updates: object, entry?: object }}
 */
export function buildCallRecordUpdates(contact = {}, opts = {}) {
  const { note = "Call placed", outcome, meta } = opts;
  const now = new Date();
  const history = Array.isArray(contact.call_history) ? contact.call_history : [];

  const recent = history.some(h => {
    if (!h?.timestamp) return false;
    return (now - new Date(h.timestamp)) < REDIAL_DEDUP_MS;
  });
  if (recent) {
    return { isRedial: true, updates: {} };
  }

  const entry = {
    timestamp: now.toISOString(),
    note,
    outcome,
    time_of_day: meta?.time_of_day,
    industry: meta?.industry,
    called_at: meta?.called_at,
  };

  return {
    isRedial: false,
    entry,
    updates: {
      call_history: [...history, entry],
      call_count: (contact.call_count || 0) + 1,
      last_call_date: now.toISOString(),
    },
  };
}