// Demo highlight rule shared by the pipeline cards and contact cards:
// any scheduled demo still ahead → "upcoming" (green); once the demo time has
// passed → "passed" (red). Cancelled demos are ignored.
const isDemo = (e) => e && (e.type === "Demo" || (e.title || "").startsWith("[DEMO]")) && e.status !== "cancelled";
const startOf = (e) => new Date(e.time ? `${e.date}T${e.time}` : `${e.date}T23:59:59`);

export function getDemoStatus(events = []) {
  const demos = (events || []).filter(e => isDemo(e) && e.date);
  if (!demos.length) return { state: null, demo: null };
  const now = new Date();
  const upcoming = demos
    .filter(e => e.status !== "completed" && startOf(e) >= now)
    .sort((a, b) => startOf(a) - startOf(b));
  if (upcoming.length) return { state: "upcoming", demo: upcoming[0] };
  const past = demos.sort((a, b) => startOf(b) - startOf(a));
  return { state: "passed", demo: past[0] };
}