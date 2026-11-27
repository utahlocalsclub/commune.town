export const DATA_SOURCES = [
  { id: "pipeline", label: "Pipeline" },
  { id: "calls", label: "Calls" },
  { id: "workflows", label: "Workflows & emails" },
  { id: "tasks", label: "Tasks" },
  { id: "contacts", label: "New contacts" },
];

export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const hourLabel = (h) => `${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;

export function scheduleLabel(loop) {
  const h = hourLabel(loop.run_hour ?? 7);
  if (loop.schedule === "manual") return "Run manually";
  if (loop.schedule === "weekdays") return `Weekdays at ${h}`;
  if (loop.schedule === "weekly") return `${DAYS[loop.run_day ?? 1]}s at ${h}`;
  return `Daily at ${h}`;
}