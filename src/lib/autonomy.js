import { base44 } from "@/api/base44Client";

// Progressive AI autonomy — shared task types, level presets, and helpers.
// The user's AutonomyProfile record is private to them (owner-only RLS).

export const TASK_TYPES = [
  { id: "emails", label: "Emails & follow-ups", desc: "Follow-up emails, workflow messages, review requests" },
  { id: "scheduling", label: "Scheduling & reminders", desc: "Callbacks, follow-up events, task reminders" },
  { id: "call_lists", label: "Call lists", desc: "Building and ordering call lists" },
  { id: "pipeline", label: "Pipeline updates", desc: "Stage changes and deal notes" },
  { id: "social", label: "Social media posts", desc: "Non-medical posts can run automatically. Medical topics always wait for a human confirm on Today, at every autonomy level." },
  { id: "content", label: "Content & decks", desc: "Slides, landing pages, and content drafts" },
];

export const LEVELS = [
  {
    level: 1,
    name: "New User",
    desc: "Naomi recommends and drafts everything — you review and approve each item before it goes out.",
    preset: {}, // everything reviewed
  },
  {
    level: 2,
    name: "Trusted",
    desc: "Naomi runs routine work automatically (follow-ups, scheduling) and drafts the bigger items for your review.",
    preset: { emails: "auto", scheduling: "auto" },
  },
  {
    level: 3,
    name: "Autonomous",
    desc: "The AI workforce handles the day-to-day — you check in once a day for a summary and key approvals.",
    preset: { emails: "auto", scheduling: "auto", call_lists: "auto", pipeline: "auto", social: "auto", content: "auto" },
  },
];

export const ACCOUNTS = [
  { service: "gmail", name: "Gmail", desc: "How you write, who you talk to, your business tone" },
  { service: "facebook", name: "Facebook", desc: "Your brand voice, what you promote, how you talk socially" },
  { service: "googledocs", name: "Google Docs", desc: "Business plans, proposals, content, operations" },
  { service: "googlecalendar", name: "Google Calendar", desc: "Your schedule, meeting patterns, time priorities" },
];

export async function getAutonomyProfile() {
  const list = await base44.entities.AutonomyProfile.filter({}, "-updated_date", 5).catch(() => []);
  const arr = Array.isArray(list) ? list : (list?.items || []);
  if (arr.length) return arr[0];
  return await base44.entities.AutonomyProfile.create({
    autonomy_level: 1,
    task_autonomy: {},
    learning_log: [],
    account_learnings: [],
    checkin_history: [],
  });
}

// Does this task type run without review under the user's current settings?
export function shouldAutoExecute(profile, taskTypeId) {
  if (!profile) return false;
  if (profile.autonomy_level === 3) return (profile.task_autonomy?.[taskTypeId] ?? "auto") === "auto";
  if (profile.autonomy_level === 2) {
    const preset = LEVELS[1].preset[taskTypeId];
    return (profile.task_autonomy?.[taskTypeId] ?? preset ?? "review") === "auto";
  }
  return (profile.task_autonomy?.[taskTypeId] ?? "review") === "auto";
}