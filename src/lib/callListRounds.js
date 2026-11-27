import { base44 } from "@/api/base44Client";

// Each call list is called 3 times, each round in a different time block.
export const ROUND_BLOCKS = {
  morning: { label: "8–11 AM", start: "08:00" },
  midday: { label: "11 AM–2 PM", start: "11:00" },
  afternoon: { label: "2–5 PM", start: "14:00" },
};
const ORDER = ["morning", "midday", "afternoon"];

// Which block a time falls in (before 11 = morning, 11–2 = midday, after 2 = afternoon).
export function blockFor(date = new Date()) {
  const h = date.getHours();
  return h < 11 ? "morning" : h < 14 ? "midday" : "afternoon";
}

// Next business day (Mon–Fri) as YYYY-MM-DD.
function nextBusinessDay(from = new Date()) {
  const d = new Date(from);
  do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0 || d.getDay() === 6);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Called when a run finishes: records the block this round used and, for
// rounds 1 and 2, books the next round in a block not used yet.
export async function scheduleNextRound(list, completedCount, now = new Date()) {
  const current = blockFor(now);
  const used = [...new Set([...(list.round_blocks || []), current])];
  if (completedCount >= 3) return { round_blocks: used, next_round_block: "", next_round_at: null };
  const next = ORDER.find(b => !used.includes(b)) || ORDER.find(b => b !== current);
  const date = nextBusinessDay(now);
  const { start, label } = ROUND_BLOCKS[next];
  await base44.entities.CalendarEvent.create({
    title: `Call List Round ${completedCount + 1}: ${list.name}`,
    type: "Call",
    date,
    time: start,
    duration_minutes: 180,
    description: `Round ${completedCount + 1} of 3 for "${list.name}" — call during ${label}.`,
    status: "scheduled",
  }).catch(e => console.error("Round scheduling failed:", e));
  return { round_blocks: used, next_round_block: next, next_round_at: new Date(`${date}T${start}`).toISOString() };
}