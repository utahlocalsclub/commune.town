// Shared default dashboard section definitions — used both for rendering the
// default dashboard (editable via DashboardGrid) and for converting it to a
// persisted custom dashboard.

export function getDefaultSections(ts = Date.now()) {
  return [
    { id: `sec-${ts}-1`, type: "ai_briefing", title: "AI Daily Briefing", config: { content: "", dataSource: "Activity" }, col_span: 8, row_span: 1 },
    { id: `sec-${ts}-2`, type: "kpi_row", title: "Key Metrics", config: { stats: [
      { label: "Contacts", entity: "Contact", query: {}, aggregation: "count", link: "/contacts", icon: "Users", color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/30" },
      { label: "Pipeline", entity: "Opportunity", query: { status: "opportunity" }, aggregation: "sum", field: "expected_value", link: "/kanban", icon: "DollarSign", color: "text-green-500", bg: "bg-green-50 dark:bg-green-950/30", format: "currency" },
      { label: "Open Tasks", entity: "TodoItem", query: { status: { $in: ["pending", "open", "in_progress"] } }, aggregation: "count", link: "/todos", icon: "CheckCircle", color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-950/30" },
      { label: "Meetings", entity: "CalendarEvent", query: { status: "scheduled" }, aggregation: "count", link: "/calendar", icon: "Calendar", color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/30" },
      { label: "Calls", entity: "Activity", query: { type: "call" }, aggregation: "count", link: "/activities", icon: "Phone", color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-950/30" },
      { label: "Automations", entity: "Automation", query: { status: "active" }, aggregation: "count", link: "/automations", icon: "Zap", color: "text-yellow-500", bg: "bg-yellow-50 dark:bg-yellow-950/30" },
    ]}, col_span: 8, row_span: 1 },
    { id: `sec-${ts}-3`, type: "pipeline_phases", title: "Pipeline by Phase", config: { headerLink: "/kanban" }, col_span: 4, row_span: 2 },
    { id: `sec-${ts}-4`, type: "chart", title: "Pipeline Value by Stage", config: { entity: "Opportunity", query: {}, groupBy: "pipeline_stage", chartType: "bar", aggregation: "sum", valueField: "expected_value", headerLink: "/kanban" }, col_span: 4, row_span: 2 },
    { id: `sec-${ts}-5`, type: "ranking", title: "Top Open Deals", config: { entity: "Opportunity", query: {}, sort: "-expected_value", limit: 10, displayFields: ["name"], subtitleField: "stage", scoreField: "expected_value", scoreFormat: "currency", linkPattern: "/opportunity?id={{id}}", headerLink: "/kanban" }, col_span: 4, row_span: 2 },
    { id: `sec-${ts}-6`, type: "list", title: "Recent Activity", config: { entity: "Activity", query: {}, sort: "-created_date", limit: 10, displayFields: ["subject"], secondaryField: "contact_name", dateField: "created_date", badgeField: "type", headerLink: "/activities" }, col_span: 4, row_span: 2 },
    { id: `sec-${ts}-7`, type: "chart", title: "Activity Breakdown", config: { entity: "Activity", query: {}, groupBy: "type", chartType: "pie", aggregation: "count", headerLink: "/activities" }, col_span: 4, row_span: 2 },
    { id: `sec-${ts}-8`, type: "chart", title: "Contacts by Source", config: { entity: "Contact", query: {}, groupBy: "source", chartType: "bar", aggregation: "count", headerLink: "/contacts" }, col_span: 4, row_span: 2 },
    { id: `sec-${ts}-9`, type: "chart", title: "Activity — Last 14 Days", config: { entity: "Activity", sort: "-created_date", limit: 2000, dateBucket: { field: "created_date", days: 14 }, chartType: "bar", headerLink: "/activities" }, col_span: 8, row_span: 2 },
    { id: `sec-${ts}-10`, type: "list", title: "Recent Contacts", config: { entity: "Contact", query: {}, sort: "-created_date", limit: 10, displayFields: ["name"], secondaryField: "company", dateField: "created_date", linkPattern: "/add-lead?id={{id}}", headerLink: "/contacts" }, col_span: 4, row_span: 1 },
    { id: `sec-${ts}-11`, type: "team_feed", title: "Team Activity", config: { headerLink: "/team" }, col_span: 4, row_span: 2 },
    { id: `sec-${ts}-12`, type: "quick_links", title: "Quick Links", config: { links: [
      { label: "Decks", to: "/decks", icon: "📊" },
      { label: "CRM", to: "/crm", icon: "👥" },
      { label: "Calendar", to: "/calendar", icon: "📅" },
      { label: "Automations", to: "/automations", icon: "⚡" },
      { label: "My Daily Tasks", to: "/activities", icon: "✅" },
      { label: "Pipeline", to: "/kanban", icon: "🎯" },
      { label: "Call List", to: "/call-list", icon: "📞" },
      { label: "Contacts", to: "/contacts", icon: "📇" },
    ]}, col_span: 8, row_span: 1 },
  ];
}

// Extra preset card templates the user can add with one click
export const PRESET_CARDS = [
  {
    name: "Team Activity Feed",
    type: "team_feed",
    title: "Team Activity",
    config: { headerLink: "/team" },
    col_span: 4, row_span: 2,
  },
  {
    name: "Pipeline by Phase",
    type: "pipeline_phases",
    title: "Pipeline by Phase",
    config: { headerLink: "/kanban" },
    col_span: 4, row_span: 2,
  },
  {
    name: "Today's Focus",
    type: "focus",
    title: "Today's Focus",
    config: { headerLink: "/today" },
    col_span: 4, row_span: 2,
  },
  {
    name: "Overdue Tasks",
    type: "list",
    title: "Overdue Tasks",
    config: { entity: "TodoItem", query: { status: "pending" }, sort: "due_date", limit: 8, displayFields: ["title"], secondaryField: "contact_name", dateField: "due_date", headerLink: "/todos", overdueHighlight: true },
    col_span: 4, row_span: 2,
  },
  {
    name: "High Priority Contacts",
    type: "list",
    title: "High Priority Contacts",
    config: { entity: "Contact", query: { priority: "high" }, sort: "-updated_date", limit: 8, displayFields: ["name"], secondaryField: "company", dateField: "last_activity", linkPattern: "/add-lead?id={{id}}", headerLink: "/contacts" },
    col_span: 4, row_span: 2,
  },
  {
    name: "Pipeline Value by Stage",
    type: "chart",
    title: "Pipeline Value by Stage",
    config: { entity: "Opportunity", query: {}, groupBy: "pipeline_stage", chartType: "bar", aggregation: "sum", valueField: "expected_value", headerLink: "/kanban" },
    col_span: 4, row_span: 2,
  },
  {
    name: "Activity Type Pie",
    type: "chart",
    title: "Activity Breakdown (Pie)",
    config: { entity: "Activity", query: {}, groupBy: "type", chartType: "pie", aggregation: "count", headerLink: "/activities" },
    col_span: 4, row_span: 2,
  },
  {
    name: "Contacts by Source",
    type: "chart",
    title: "Contacts by Source",
    config: { entity: "Contact", query: {}, groupBy: "source", chartType: "bar", aggregation: "count", headerLink: "/contacts" },
    col_span: 4, row_span: 1,
  },
  {
    name: "Activity — Last 14 Days",
    type: "chart",
    title: "Activity — Last 14 Days",
    config: { entity: "Activity", sort: "-created_date", limit: 2000, dateBucket: { field: "created_date", days: 14 }, chartType: "bar", headerLink: "/activities" },
    col_span: 8, row_span: 2,
  },
  {
    name: "Calls This Week",
    type: "kpi_row",
    title: "Weekly Call Stats",
    config: { stats: [
      { label: "Calls Made", entity: "Activity", query: { type: "call" }, aggregation: "count", link: "/activities", icon: "Phone", color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-950/30" },
      { label: "Emails Sent", entity: "Activity", query: { type: "email" }, aggregation: "count", link: "/activities", icon: "Mail", color: "text-indigo-500", bg: "bg-indigo-50 dark:bg-indigo-950/30" },
      { label: "Meetings", entity: "Activity", query: { type: "meeting" }, aggregation: "count", link: "/calendar", icon: "Calendar", color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/30" },
      { label: "Tasks Done", entity: "TodoItem", query: { status: "completed" }, aggregation: "count", link: "/todos", icon: "CheckCircle", color: "text-green-500", bg: "bg-green-50 dark:bg-green-950/30" },
    ]},
    col_span: 8, row_span: 1,
  },
  {
    name: "Hot Leads",
    type: "ranking",
    title: "Hot Leads",
    config: { entity: "Contact", query: { priority: "high" }, sort: "-call_count", limit: 5, displayFields: ["name"], subtitleField: "company", scoreField: "call_count", linkPattern: "/add-lead?id={{id}}", headerLink: "/contacts" },
    col_span: 4, row_span: 1,
  },
  {
    name: "Unread Important Emails",
    type: "list",
    title: "Important Emails",
    config: { entity: "EmailTriage", query: { is_important: true, handled: false }, sort: "-received_at", limit: 6, displayFields: ["subject"], secondaryField: "from_name", dateField: "received_at", badgeField: "urgency", headerLink: "/today" },
    col_span: 4, row_span: 2,
  },
  {
    name: "Active Automations",
    type: "list",
    title: "Active Automations",
    config: { entity: "Automation", query: { status: "active" }, sort: "-updated_date", limit: 6, displayFields: ["name"], secondaryField: "trigger", dateField: "last_used_at", headerLink: "/automations" },
    col_span: 4, row_span: 1,
  },
  {
    name: "Deck Performance",
    type: "ranking",
    title: "Top Decks by Views",
    config: { entity: "Deck", query: {}, sort: "-total_views", limit: 5, displayFields: ["title"], scoreField: "total_views", linkPattern: "/decks", headerLink: "/decks" },
    col_span: 4, row_span: 1,
  },
];