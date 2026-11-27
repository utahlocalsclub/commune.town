// Calendar outcome color-coding.
// Maps a meeting outcome (completed / no-show / complete+rebook / no-show+rebook)
// to a Google Calendar colorId so the outcome shows as a distinct color on both
// Google Calendar and the site calendar. The mapping is user-editable (stored in
// localStorage) so each team can pick which Google color represents each outcome.

// Google Calendar's fixed event color palette (colorId -> {name, hex}).
export const GOOGLE_CALENDAR_COLORS = {
  1: { name: "Lavender", hex: "#7986cb" },
  2: { name: "Sage", hex: "#33b679" },
  3: { name: "Grape", hex: "#8e24aa" },
  4: { name: "Flamingo", hex: "#e67c73" },
  5: { name: "Banana", hex: "#f6bf26" },
  6: { name: "Tangerine", hex: "#f4511e" },
  7: { name: "Peacock", hex: "#039be5" },
  8: { name: "Graphite", hex: "#616161" },
  9: { name: "Blueberry", hex: "#3f51b5" },
  10: { name: "Basil", hex: "#0b8043" },
  11: { name: "Tomato", hex: "#d60000" },
};

// The outcome states a meeting can end in, with sensible default colors:
// No-show = orange, No-show + Rebook = light orange, Not Interested = red,
// Rebooked (rescheduled) = yellow.
export const OUTCOME_STATES = [
  { key: "completed", label: "Completed", colorId: 10 },
  { key: "no_show", label: "No-show", colorId: 6 },
  { key: "complete_rebook", label: "Complete + Rebook", colorId: 7 },
  { key: "no_show_rebook", label: "No-show + Rebook", colorId: 4 },
  { key: "rebooked", label: "Rebooked", colorId: 5 },
  { key: "not_interested", label: "Not Interested", colorId: 11 },
];

const STORAGE_KEY = "calendar_outcome_colors_v1";

export function loadOutcomeColorMap() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch { return {}; }
}

export function saveOutcomeColorMap(map) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(map)); } catch {}
}

// Resolve which outcome state key applies given no-show + rebook flags.
export function outcomeKeyFor(noShow, rebooked) {
  if (rebooked && noShow) return "no_show_rebook";
  if (rebooked) return "complete_rebook";
  if (noShow) return "no_show";
  return "completed";
}

// Resolve the Google colorId for an outcome, honoring the user's overrides.
export function getOutcomeColorId(noShow, rebooked, overrideMap = {}) {
  return getOutcomeColorIdFor(outcomeKeyFor(noShow, rebooked), overrideMap);
}

// Resolve a specific outcome state's color (e.g. "rebooked", "not_interested").
export function getOutcomeColorIdFor(key, overrideMap = {}) {
  const def = OUTCOME_STATES.find(s => s.key === key);
  return overrideMap[key] || def?.colorId || 8;
}

export function colorHex(colorId) {
  return GOOGLE_CALENDAR_COLORS[colorId]?.hex || "#616161";
}
export function colorName(colorId) {
  return GOOGLE_CALENDAR_COLORS[colorId]?.name || "Default";
}