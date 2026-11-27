// How each workflow trigger is activated and which parts of the site fire it.
// `connected: false` = the trigger exists in the builder but nothing on the
// site fires it yet, so a workflow using it will never start on its own.
export const TRIGGER_INFO = {
  call_voicemail: {
    label: "Left Voicemail",
    how: "Pressing Left VM on a contact card, or choosing Left VM / Left Msg in the call outcome box.",
    where: [{ label: "Contact card", path: "/contacts" }, { label: "Call List sessions", path: "/call-list" }],
    connected: true,
  },
  call_no_answer: {
    label: "Call – No Answer",
    how: "Moving to the next call after dialing without logging Spoke To, Left VM or Left Msg.",
    where: [{ label: "Call List sessions", path: "/call-list" }],
    connected: true,
  },
  call_made: {
    label: "Call – Any Call Made",
    how: "Pressing the big Next Call button in a call session (Skip does not count).",
    where: [{ label: "Call List sessions", path: "/call-list" }],
    connected: true,
  },
  call_spoke_to: {
    label: "Call – Spoke To",
    how: "Moving to the next call after logging Spoke To.",
    where: [{ label: "Call List sessions", path: "/call-list" }],
    connected: true,
  },
  manual: {
    label: "Manual",
    how: "You start it yourself with Run Workflow on a contact card, or by queuing people from the workflow card.",
    where: [{ label: "Contact card", path: "/contacts" }, { label: "Workflows", path: "/automations" }],
    connected: true,
  },
  new_contact: {
    label: "New Contact",
    how: "Saving a brand-new contact card.",
    where: [{ label: "Add Contact", path: "/add-lead" }],
    connected: true,
  },
  pipeline_stage_change: {
    label: "Pipeline Stage Change",
    how: "Changing a contact's pipeline phase from their contact card.",
    where: [{ label: "Contact card", path: "/contacts" }],
    connected: true,
  },
  meeting_completed: {
    label: "Meeting Completed",
    how: "Marking a meeting as completed.",
    where: [{ label: "Activities", path: "/activities" }, { label: "Calendar", path: "/calendar" }],
    connected: true,
  },
  task_completed: {
    label: "Task Completed",
    how: "Marking a task / to-do as completed.",
    where: [{ label: "Activities", path: "/activities" }, { label: "Today", path: "/today" }],
    connected: true,
  },
  lead_captured: {
    label: "Lead Captured",
    how: "A visitor submits the lead form on one of your published landing pages.",
    where: [{ label: "Landing Pages", path: "/landing-pages" }],
    connected: true,
  },
  form_submitted: { label: "Form Submitted", how: "Not connected yet — nothing on the site fires this trigger.", where: [{ label: "Google Forms", path: "/forms" }], connected: false },
  deck_viewed: { label: "Deck Viewed", how: "Not connected yet — nothing on the site fires this trigger.", where: [{ label: "Decks", path: "/decks" }], connected: false },
  deck_completed: { label: "Deck Completed", how: "Not connected yet — nothing on the site fires this trigger.", where: [{ label: "Decks", path: "/decks" }], connected: false },
  schedule: { label: "Schedule", how: "Not connected yet — scheduled workflows aren't run automatically.", where: [{ label: "Workflows", path: "/automations" }], connected: false },
};

export const triggerInfo = (t) => TRIGGER_INFO[t] || { label: t || "Unknown", how: "Unknown trigger.", where: [], connected: false };

// Site-wide background automations (always on, not editable from this page).
export const SYSTEM_AUTOMATIONS = [
  { name: "Process Nurture Queue", how: "Every 5 minutes", what: "Sends due workflow emails, records opens and replies, stops a sequence when the contact replies.", path: "/automations" },
  { name: "Gmail Triage", how: "When a new email arrives", what: "Classifies and labels mail, surfaces meeting requests and callback numbers as tasks.", path: "/today" },
  { name: "Daily Email Sweep", how: "Every night at 1 AM", what: "Creates reply tasks for unanswered emails and clears ones already answered.", path: "/today" },
  { name: "Daily Autonomy Check-In", how: "Every morning at 7 AM", what: "Emails each user their briefing: done, waiting on approval, recommendations.", path: "/ai" },
  { name: "AI Daily Report", how: "Daily", what: "AIs review the last 24h of activity and email admins a report.", path: "/ai" },
  { name: "Calendar Booking to Pipeline", how: "Every 15 minutes", what: "New Google Calendar meetings with a CRM contact become activities and move the contact to Interested.", path: "/calendar" },
  { name: "Sync Google Calendar Changes", how: "Every 15 minutes", what: "Brings edits made in Google Calendar / Tasks back into the site.", path: "/calendar" },
  { name: "Auto-Book Follow-Up to Google Calendar", how: "When a contact's follow-up date changes", what: "Creates the call-back event in Google Calendar.", path: "/calendar" },
  { name: "Auto-add New Contacts to Call List", how: "When a contact is created", what: "Adds new contacts to a call list.", path: "/call-list" },
  { name: "Discord — New Lead / Deal Won-Lost", how: "When a contact is created or a deal is Won/Lost", what: "Posts to your Discord channels.", path: "/discord" },
  { name: "Team Feed — Contacts, Deals, Decks", how: "When those records change", what: "Logs changes to the team activity feed.", path: "/team" },
  { name: "Weekly Voice Keep-Alive", how: "Weekly", what: "Keeps saved AI voice clones from expiring.", path: "/ai" },
];

// Template names a workflow uses (email steps + if/then email branches).
export function templatesUsedBy(auto, templates) {
  const byId = new Map((templates || []).map(t => [t.id, t.name]));
  const names = new Set();
  (auto.steps || []).forEach(s => {
    if (s.template_id && byId.get(s.template_id)) names.add(byId.get(s.template_id));
    else if (s.template_name) names.add(s.template_name);
    if (s.then_template_id && byId.get(s.then_template_id)) names.add(byId.get(s.then_template_id));
  });
  return [...names];
}