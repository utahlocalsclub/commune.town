// Discord channel + event catalog for the notification integration.
// The discordNotify backend function receives a `channel_key` and posts an
// embed to the matching webhook URL (configured in the Discord admin page).

export const CHANNEL_CATALOG = [
  { key: "crm_leads", label: "CRM Leads", color: 0x3b82f6 },
  { key: "hot_leads", label: "Hot Leads", color: 0xef4444 },
  { key: "sales_activity", label: "Sales Activity", color: 0x10b981 },
  { key: "follow_ups", label: "Follow-ups", color: 0xf59e0b },
  { key: "campaigns", label: "Marketing / Campaigns", color: 0x8b5cf6 },
  { key: "system_alerts", label: "System / Integration Alerts", color: 0x64748b },
];

export const EVENT_CATALOG = [
  { key: "lead.created", label: "New lead created", channel: "crm_leads" },
  { key: "lead.hot", label: "Hot lead (high value)", channel: "hot_leads" },
  { key: "lead.won", label: "Deal won", channel: "sales_activity" },
  { key: "lead.lost", label: "Deal lost", channel: "sales_activity" },
  { key: "followup.overdue", label: "Follow-up overdue", channel: "follow_ups" },
  { key: "automation.failed", label: "Automation failed", channel: "system_alerts" },
];

export const channelMeta = (key) => CHANNEL_CATALOG.find((c) => c.key === key) || CHANNEL_CATALOG[0];