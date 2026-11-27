import { X, Layout, BarChart3, List, FileText, Link2, Trophy, Code, Plus } from "lucide-react";

const CARD_LIBRARY = [
  { type: "kpi_row", label: "KPI Stats", icon: Layout, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/30", desc: "Display key metrics as stat cards — contacts, pipeline value, tasks due, meetings, calls today, emails today, deck views, active automations." },
  { type: "chart", label: "Chart", icon: BarChart3, color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/30", desc: "Visualize data as bar, line, or pie charts. Group contacts by pipeline phase, activities by type, or opportunities by stage." },
  { type: "list", label: "Record List", icon: List, color: "text-green-500", bg: "bg-green-50 dark:bg-green-950/30", desc: "Show a scrollable list of records from any entity — contacts, activities, tasks, calendar events, deals, or email triage items." },
  { type: "ai_briefing", label: "AI Insight", icon: FileText, color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-950/30", desc: "AI-generated text that analyzes your data and writes an insight, summary, or recommendation. Updates with live data." },
  { type: "quick_links", label: "Quick Links", icon: Link2, color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-950/30", desc: "Navigation shortcut buttons that link to any page in the app — CRM, Calendar, Decks, Automations, etc." },
  { type: "ranking", label: "Ranking", icon: Trophy, color: "text-yellow-500", bg: "bg-yellow-50 dark:bg-yellow-950/30", desc: "Ranked list of items by any metric — top deals by value, most active contacts, highest call counts, etc." },
  { type: "custom", label: "Custom / AI", icon: Code, color: "text-pink-500", bg: "bg-pink-50 dark:bg-pink-950/30", desc: "Free-form content — embed any URL in an iframe, write custom HTML, add games, arcade emulators, or AI-generated widgets." },
];

const DEFAULT_SECTIONS = [
  { title: "AI Daily Briefing", type: "ai_briefing", desc: "AI-generated morning briefing summarizing priorities, overdue tasks, pipeline health, and what needs attention today." },
  { title: "KPI Metrics Row", type: "kpi_row", desc: "8 stat cards: Contacts, Pipeline Value, Tasks Due, Meetings, Calls Today, Emails Today, Deck Views, Active Automations." },
  { title: "Pipeline by Phase", type: "chart", desc: "Horizontal bar chart showing contact count in each pipeline phase (New, Called, Interested, Meeting Set, Proposal, Negotiation, Won, Lost)." },
  { title: "Today's Focus", type: "list", desc: "List of overdue tasks, tasks due today, and upcoming meetings — prioritized for immediate action." },
  { title: "Top Open Deals", type: "ranking", desc: "Top 5 open opportunities ranked by expected value, with contact name and deal stage." },
  { title: "Email Triage", type: "list", desc: "Important unread emails flagged by AI — meeting requests, urgent items, and action-needed messages." },
  { title: "Activity Breakdown", type: "chart", desc: "Bar chart of activity types (calls, emails, meetings) over all time, plus recent activity list." },
  { title: "Quick Links", type: "quick_links", desc: "6 navigation shortcuts to key pages: Decks, CRM, Calendar, Automations, Analytics, Today." },
];

export default function CardLibraryModal({ currentSections, onAddCard, onClose }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div>
            <h3 className="font-syne font-bold">Card Library</h3>
            <p className="text-xs text-muted-foreground mt-0.5">All available card types and what's currently on your dashboard</p>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Card Types */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Available Card Types</h4>
            <div className="space-y-2">
              {CARD_LIBRARY.map(ct => (
                <div key={ct.type} className="flex items-start gap-3 p-3 rounded-xl border border-border">
                  <div className={`w-9 h-9 rounded-lg ${ct.bg} flex items-center justify-center flex-shrink-0`}>
                    <ct.icon className={`w-4.5 h-4.5 ${ct.color}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{ct.label}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{ct.desc}</p>
                  </div>
                  <button onClick={() => onAddCard(ct.type)} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex-shrink-0">
                    <Plus className="w-3 h-3" /> Add
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Default Dashboard Sections */}
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Default Dashboard Cards</h4>
            <div className="space-y-1.5">
              {DEFAULT_SECTIONS.map((s, i) => (
                <div key={i} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-muted/30">
                  <span className="text-xs font-bold text-muted-foreground w-5 flex-shrink-0">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{s.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{s.desc}</p>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground uppercase flex-shrink-0">{s.type}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Current Dashboard Sections */}
          {currentSections && currentSections.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Currently on This Dashboard ({currentSections.length})</h4>
              <div className="space-y-1.5">
                {currentSections.map((s, i) => (
                  <div key={s.id || i} className="flex items-start gap-2.5 p-2.5 rounded-lg border border-border">
                    <span className="text-xs font-bold text-muted-foreground w-5 flex-shrink-0">{i + 1}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{s.title || "Untitled"}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {s.config?.entity ? `Entity: ${s.config.entity}` : s.type === "custom" ? "Custom HTML/Embed" : s.type === "ai_briefing" ? "AI-generated text" : "Static data"}
                        {s.config?.groupBy ? ` · Grouped by: ${s.config.groupBy}` : ""}
                        {s.config?.limit ? ` · Limit: ${s.config.limit}` : ""}
                      </p>
                    </div>
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground uppercase flex-shrink-0">{s.type}</span>
                    <span className="text-[10px] text-muted-foreground flex-shrink-0">{s.col_span || 8}col · {s.row_span || 1}x</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-5 border-t border-border">
          <button onClick={onClose} className="w-full px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">Done</button>
        </div>
      </div>
    </div>
  );
}