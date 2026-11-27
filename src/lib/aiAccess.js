// AI access — derived from each AI's permission toggles in AI Tools (the
// CustomAgent record), NOT a separate settings page. The old AI Access
// settings page was removed on purpose: what you toggle in an AI's Edit panel
// is the single source of truth, and this prompt is built from the same data,
// so the AI can never claim access it doesn't have (or deny access it does).

export const AI_ACCESS_SERVICES = [
  { key: "calendar", label: "Google Calendar", icon: "📅", description: "Create events, check your schedule, book meetings" },
  { key: "tasks", label: "Google Tasks", icon: "✅", description: "Create and manage tasks on your task list" },
  { key: "gmail", label: "Gmail", icon: "📧", description: "Send emails, read your inbox, draft replies" },
  { key: "contacts", label: "CRM Contacts", icon: "👤", description: "Search, create, and update contact records" },
  { key: "pipelines", label: "CRM Pipelines", icon: "📊", description: "Move deals through stages, update opportunities" },
  { key: "social", label: "Social Media", icon: "📱", description: "Post on Facebook and Instagram" },
  { key: "discord", label: "Discord", icon: "🎮", description: "Send messages to your Discord channels" },
  { key: "docs", label: "Google Docs", icon: "📄", description: "Create and edit documents" },
  { key: "sheets", label: "Google Sheets", icon: "📗", description: "Create and edit spreadsheets" },
  { key: "drive", label: "Google Drive", icon: "💾", description: "Upload and manage files" },
  { key: "forms", label: "Google Forms", icon: "📝", description: "Create forms and view responses" },
  { key: "ads", label: "Meta Ads", icon: "📢", description: "View and manage ad campaigns" },
  { key: "workflows", label: "Automations", icon: "⚡", description: "Create and trigger workflow automations" },
  { key: "media", label: "Media Library", icon: "🖼️", description: "Upload and organize media files" },
];

// Legacy localStorage store — kept only so nothing that still imports these
// breaks. The settings UI was removed; access now comes from the AI record.
const KEY = "ai_access_settings_v1";
export function getAIAccess() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
export function saveAIAccess(access) {
  localStorage.setItem(KEY, JSON.stringify(access));
  window.dispatchEvent(new CustomEvent("ai-access-changed"));
}

export const PERMISSION_LABELS = {
  website_access: "Website Access — browse and read website content",
  read_files: "Read Files — read uploaded files and documents",
  send_messages: "Send Messages — send direct messages to members",
  write_emails: "Write Emails — compose and send emails on the user's behalf",
  start_automations: "Start Automations — trigger and manage workflows",
  create_content: "Create Content — create articles, posts, and other content",
  manage_calendar: "Manage Calendar — view, create, and update calendar events",
  access_crm: "Access CRM — manage contacts, accounts, and pipeline",
  delegate_tasks: "Delegate Tasks — assign work to other AI employees",
  approve_workflows: "Approve Workflows — review and approve automation drafts",
  manage_ai_employees: "Manage AI Employees — create, edit, and oversee other AIs",
  access_analytics: "Access Analytics — read dashboards and analytics data",
  manage_api_connections: "Manage API Connections — use connected APIs (Gmail, Calendar, Telnyx, Twilio…)",
  access_financials: "Access Financials — access payments, billing, and financial records",
};

export const TOOL_LABELS = {
  gmail: "Gmail",
  googlecalendar: "Google Calendar",
  googledrive: "Google Drive",
  googlesheets: "Google Sheets",
  googleforms: "Google Forms",
  google_contacts: "Google Contacts",
  google_photos: "Google Photos",
  meta_ads: "Meta Ads",
  facebook_pages: "Facebook Pages",
};

export const API_LABELS = {
  gmailInbox: "Gmail Inbox (read email)",
  googleCalendar: "Google Calendar (book meetings, check availability)",
  sendGmail: "Send Gmail",
  sendEmail: "Send Email",
  addToCallList: "Add to Call List",
  autoBookFollowUp: "Auto-Book Follow-Ups",
  "telnyx-api": "Telnyx (send texts, place calls)",
  "twilio-api": "Twilio (send texts, place calls)",
  waveSpeedTTS: "Custom Voice (WaveSpeed)",
};

/**
 * Build the access section of an AI's system prompt from its AI Tools record.
 * Pass the agent object (CustomAgent record or resolved builtin+override).
 * Returns "" when no agent is given.
 */
export function getAIAccessPrompt(agent) {
  if (!agent) return "";
  const perms = (agent.permissions || []).filter(Boolean);
  const tools = (agent.connected_tools || []).filter(Boolean);
  const apis = (agent.connected_apis || []).filter(Boolean);

  if (!perms.length && !tools.length && !apis.length) {
    return `\n\nACCESS: You currently have NO permissions, tools, or APIs enabled. If the user asks you to do anything that needs one, say so plainly and tell them to enable it in AI Tools \u2192 Edit AI \u2014 never attempt it, and never toggle permissions yourself.`;
  }

  const permList = perms.map(p => `- ${PERMISSION_LABELS[p] || p}`).join("\n");
  const toolList = tools.map(t => `- ${TOOL_LABELS[t] || t}`).join("\n");
  const apiList = apis.map(a => `- ${API_LABELS[a] || a}`).join("\n");

  return `\n\nYOUR ACCESS (managed in AI Tools \u2192 Edit AI):\nPermissions:\n${permList}` +
    (tools.length ? `\nConnected tools:\n${toolList}` : "") +
    (apis.length ? `\nConnected APIs:\n${apiList}` : "") +
    `\nOnly claim and use what is listed here. If the user asks for something that is NOT listed, say so plainly and tell them to enable it in AI Tools \u2192 Edit AI \u2014 never toggle it yourself.`;
}