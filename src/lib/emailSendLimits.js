// Email send limit settings — controls how many emails automations send per day,
// what time window they're allowed in, and how they're spread out to avoid
// sending everything at once (which triggers spam filters).

const KEY = "email_send_limits_v1";

export const DEFAULT_EMAIL_LIMITS = {
  daily_limit: 50,
  start_time: "08:00",
  end_time: "18:00",
  spread_out: true,
  random_times: true,
  min_gap_minutes: 10,
};

export function getEmailLimits() {
  try {
    return { ...DEFAULT_EMAIL_LIMITS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...DEFAULT_EMAIL_LIMITS };
  }
}

export function saveEmailLimits(limits) {
  localStorage.setItem(KEY, JSON.stringify(limits));
}

/**
 * Calculate spread-out send times for N emails within the configured time window.
 * Returns an array of "HH:MM" strings, sorted. If spread_out is false, all emails
 * are queued at the start time. If random_times is true, jitter is added so the
 * schedule differs each day.
 */
export function calculateSendTimes(count, limits) {
  const { start_time, end_time, spread_out, random_times, min_gap_minutes } = limits;
  if (!count || count <= 0) return [];

  const [sh, sm] = (start_time || "08:00").split(":").map(Number);
  const [eh, em] = (end_time || "18:00").split(":").map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const windowMin = endMin - startMin;
  if (windowMin <= 0) return Array(count).fill(start_time);

  if (!spread_out) {
    // All at start time — not recommended, but user's choice
    return Array(count).fill(start_time);
  }

  const gap = Math.max(min_gap_minutes || 5, windowMin / count);
  const times = [];
  for (let i = 0; i < count; i++) {
    let baseMin = startMin + i * gap;
    if (random_times) {
      // Jitter within ±gap/3, clamped to the window
      const jitter = (Math.random() - 0.5) * (gap / 1.5);
      baseMin = startMin + i * gap + jitter;
    }
    const clamped = Math.max(startMin, Math.min(endMin - 1, baseMin));
    const h = Math.floor(clamped / 60);
    const m = Math.floor(clamped % 60);
    times.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }
  return times.sort();
}

/** Check if the current time is within the allowed sending window. */
export function isWithinSendWindow(limits) {
  const now = new Date();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = (limits.start_time || "08:00").split(":").map(Number);
  const [eh, em] = (limits.end_time || "18:00").split(":").map(Number);
  return nowMin >= sh * 60 + sm && nowMin <= eh * 60 + em;
}