import { Link } from "react-router-dom";
import {
  Users, Phone, Mail, Calendar, TrendingUp, DollarSign, CheckCircle,
  Clock, AlertCircle, ArrowRight, Sparkles, Zap, Eye, Presentation,
  Star, Target, Activity as ActivityIcon, BarChart3,
} from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, Cell } from "recharts";
import { computeTaskStats } from "@/lib/taskStats";

const PHASE_COLORS = {
  "New": "#3b82f6", "Called": "#8b5cf6", "Interested": "#ec4899",
  "Meeting Set": "#f59e0b", "Proposal": "#06b6d4", "Negotiation": "#10b981",
  "Won": "#22c55e", "Lost": "#ef4444",
};

const TYPE_ICONS = { call: Phone, email: Mail, meeting: Calendar, note: Sparkles, task: CheckCircle, sms: Mail };

export default function DefaultDashboard({ data, insights }) {
  const { contacts, activities, todos, events, opportunities, decks, emailTriage, automations, aiBriefing } = data;
  const i = insights || {};

  const now = new Date();
  const todayStr = now.toISOString().split("T")[0];
  const todayActivities = (activities || []).filter(a => a.created_date?.startsWith(todayStr));
  const callsToday = todayActivities.filter(a => a.type === "call").length;
  const emailsToday = todayActivities.filter(a => a.type === "email").length;
  const meetingsToday = todayActivities.filter(a => a.type === "meeting").length;

  // Use the shared counting utility so the Dashboard, Calendar, and Activities
  // pages all report identical task numbers. Previously this only counted
  // TodoItems, which is why the Dashboard showed 26 while the Calendar showed 57.
  const { counts: taskCounts, overdue: overdueItems, dueToday: dueTodayItems } = computeTaskStats({ events, activities, todos, contacts, opportunities });
  const upcomingMeetings = (events || []).filter(e => e.status === "scheduled" && e.date && new Date(e.date + "T" + (e.time || "09:00")) >= now).slice(0, 5);
  const topDeals = (opportunities || []).filter(o => o.status !== "won" && o.status !== "lost").sort((a, b) => (b.expected_value || 0) - (a.expected_value || 0)).slice(0, 5);
  const totalPipeline = (opportunities || []).filter(o => o.status !== "won" && o.status !== "lost").reduce((s, o) => s + (o.expected_value || 0), 0);
  const wonDeals = (opportunities || []).filter(o => o.status === "won");
  const wonValue = wonDeals.reduce((s, o) => s + (o.expected_value || 0), 0);

  const phaseCounts = {};
  (contacts || []).forEach(c => { const p = c.pipeline_phase || "New"; phaseCounts[p] = (phaseCounts[p] || 0) + 1; });
  const phaseData = Object.entries(phaseCounts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);

  const importantEmails = (emailTriage || []).filter(e => !e.handled && (e.is_important || e.meeting_request || e.action_needed)).slice(0, 5);
  const recentActivity = (activities || []).slice(0, 8);

  const totalViews = (decks || []).reduce((s, d) => s + (d.total_views || 0), 0);
  const activeAutomations = (automations || []).filter(a => a.status === "active").length;

  // Activity type breakdown for ranking
  const typeCounts = {};
  (activities || []).forEach(a => { typeCounts[a.type] = (typeCounts[a.type] || 0) + 1; });
  const rankedTypes = Object.entries(typeCounts).map(([type, count]) => ({ type, count })).sort((a, b) => b.count - a.count);

  const kpis = [
    { label: "Contacts", value: (contacts || []).length, icon: Users, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/30" },
    { label: "Pipeline Value", value: `$${(totalPipeline / 1000).toFixed(0)}k`, icon: DollarSign, color: "text-green-500", bg: "bg-green-50 dark:bg-green-950/30" },
    { label: "Tasks Due", value: taskCounts.dueToday + taskCounts.overdue, icon: CheckCircle, color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-950/30" },
    { label: "Meetings", value: upcomingMeetings.length, icon: Calendar, color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/30" },
    { label: "Calls Today", value: callsToday, icon: Phone, color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-950/30" },
    { label: "Emails Today", value: emailsToday, icon: Mail, color: "text-indigo-500", bg: "bg-indigo-50 dark:bg-indigo-950/30" },
    { label: "Deck Views", value: totalViews, icon: Eye, color: "text-pink-500", bg: "bg-pink-50 dark:bg-pink-950/30" },
    { label: "Active Automations", value: activeAutomations, icon: Zap, color: "text-yellow-500", bg: "bg-yellow-50 dark:bg-yellow-950/30" },
  ];

  return (
    <div className="space-y-5">
      {/* Quick Links — compact pills at the top */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {[
          { to: "/decks", icon: Presentation, label: "Decks", color: "text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/30" },
          { to: "/crm", icon: Users, label: "CRM", color: "text-purple-600 hover:bg-purple-50 dark:hover:bg-purple-950/30" },
          { to: "/kanban", icon: Target, label: "Pipeline", color: "text-cyan-600 hover:bg-cyan-50 dark:hover:bg-cyan-950/30" },
          { to: "/calendar", icon: Calendar, label: "Calendar", color: "text-green-600 hover:bg-green-50 dark:hover:bg-green-950/30" },
          { to: "/activities", icon: CheckCircle, label: "Tasks", color: "text-orange-600 hover:bg-orange-50 dark:hover:bg-orange-950/30" },
          { to: "/call-list", icon: Phone, label: "Call List", color: "text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-950/30" },
          { to: "/automations", icon: Zap, label: "Automations", color: "text-yellow-600 hover:bg-yellow-50 dark:hover:bg-yellow-950/30" },
          { to: "/analytics", icon: BarChart3, label: "Analytics", color: "text-pink-600 hover:bg-pink-50 dark:hover:bg-pink-950/30" },
          { to: "/today", icon: Clock, label: "Today", color: "text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/30" },
        ].map(({ to, icon: Icon, label, color }) => (
          <Link key={to} to={to} className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border border-border bg-card transition-all ${color}`}>
            <Icon className="w-3 h-3" />
            {label}
          </Link>
        ))}
      </div>

      {/* AI Daily Briefing */}
      {aiBriefing && (
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-primary/10 via-purple-500/5 to-blue-500/10 border border-primary/20 p-6">
          <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -mr-20 -mt-20" />
          <div className="relative flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-primary to-purple-500 flex items-center justify-center flex-shrink-0 shadow-lg shadow-primary/20">
              <Sparkles className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <h2 className="font-syne font-bold text-lg">AI Daily Briefing</h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">AI Generated</span>
              </div>
              <p className="text-sm text-foreground/80 leading-relaxed">{aiBriefing}</p>
            </div>
          </div>
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpis.map(kpi => (
          <div key={kpi.label} className="bg-card rounded-2xl p-4 border border-border shadow-sm hover:shadow-md transition-shadow">
            <div className={`w-9 h-9 rounded-xl ${kpi.bg} flex items-center justify-center mb-2`}>
              <kpi.icon className={`w-4.5 h-4.5 ${kpi.color}`} />
            </div>
            <p className="text-2xl font-syne font-bold leading-none">{kpi.value}</p>
            <p className="text-xs text-muted-foreground mt-1">{kpi.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        {/* Pipeline by Phase */}
        <div className="lg:col-span-2 bg-card rounded-2xl p-5 border border-border shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-syne font-bold text-sm flex items-center gap-2"><BarChart3 className="w-4 h-4 text-primary" /> Pipeline by Phase</h3>
            <Link to="/crm" className="text-xs text-primary hover:underline flex items-center gap-0.5">View CRM <ArrowRight className="w-3 h-3" /></Link>
          </div>
          {phaseData.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No contacts in pipeline yet</p>
          ) : (
            <div className="space-y-2">
              {phaseData.map(p => (
                <div key={p.name} className="flex items-center gap-3">
                  <span className="text-xs font-medium w-24 flex-shrink-0 truncate">{p.name}</span>
                  <div className="flex-1 h-7 bg-muted rounded-lg overflow-hidden relative">
                    <div className="h-full rounded-lg flex items-center justify-end pr-2 transition-all" style={{ width: `${Math.max(8, (p.count / Math.max(...phaseData.map(d => d.count))) * 100)}%`, backgroundColor: PHASE_COLORS[p.name] || "#6b7280" }}>
                      <span className="text-xs font-bold text-white">{p.count}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {i.pipeline_insight && (
            <div className="mt-3 p-2.5 bg-primary/5 rounded-lg flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">{i.pipeline_insight}</p>
            </div>
          )}
        </div>

        {/* Today's Focus */}
        <div className="bg-card rounded-2xl p-5 border border-border shadow-sm">
          <h3 className="font-syne font-bold text-sm flex items-center gap-2 mb-3"><Target className="w-4 h-4 text-orange-500" /> Today's Focus</h3>
          <div className="space-y-2">
            {overdueItems.slice(0, 3).map(t => (
              <Link key={t.id} to={t.contact_id ? `/add-lead?id=${t.contact_id}` : "/todos"} className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 transition-colors group">
                <AlertCircle className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
                <span className="text-xs flex-1 truncate group-hover:text-primary">{t.title}</span>
                <span className="text-[9px] text-red-500 font-medium">OVERDUE</span>
              </Link>
            ))}
            {dueTodayItems.slice(0, 4).map(t => (
              <Link key={t.id} to={t.contact_id ? `/add-lead?id=${t.contact_id}` : "/todos"} className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 transition-colors group">
                <Clock className="w-3.5 h-3.5 text-orange-500 flex-shrink-0" />
                <span className="text-xs flex-1 truncate group-hover:text-primary">{t.title}</span>
              </Link>
            ))}
            {upcomingMeetings.slice(0, 3).map(e => (
              <Link key={e.id} to="/calendar" className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 transition-colors group">
                <Calendar className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" />
                <span className="text-xs flex-1 truncate group-hover:text-primary">{e.title}</span>
                <span className="text-[9px] text-muted-foreground">{e.time || ""}</span>
              </Link>
            ))}
            {overdueItems.length === 0 && dueTodayItems.length === 0 && upcomingMeetings.length === 0 && (
              <p className="text-xs text-muted-foreground text-center py-4">All clear — nothing due today!</p>
            )}
          </div>
          {i.tasks_insight && (
            <div className="mt-3 p-2.5 bg-orange-500/5 rounded-lg flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-orange-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">{i.tasks_insight}</p>
            </div>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Top Deals */}
        <div className="bg-card rounded-2xl p-5 border border-border shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-syne font-bold text-sm flex items-center gap-2"><DollarSign className="w-4 h-4 text-green-500" /> Top Open Deals</h3>
            <Link to="/kanban" className="text-xs text-primary hover:underline flex items-center gap-0.5">Pipeline <ArrowRight className="w-3 h-3" /></Link>
          </div>
          {topDeals.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No open deals yet</p>
          ) : (
            <div className="space-y-2">
              {topDeals.map((d, idx) => (
                <Link key={d.id} to={`/opportunity?id=${d.id}`} className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 transition-colors group">
                  <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 ${idx === 0 ? "bg-yellow-100 text-yellow-700" : "bg-muted text-muted-foreground"}`}>
                    {idx + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate group-hover:text-primary">{d.name || d.contact_name || "Untitled"}</p>
                    <p className="text-xs text-muted-foreground truncate">{d.stage || d.status || "Active"}</p>
                  </div>
                  <span className="text-sm font-bold text-green-600 flex-shrink-0">${((d.expected_value || 0) / 1000).toFixed(0)}k</span>
                </Link>
              ))}
            </div>
          )}
          {i.deals_insight && (
            <div className="mt-3 p-2.5 bg-green-500/5 rounded-lg flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-green-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">{i.deals_insight}</p>
            </div>
          )}
        </div>

        {/* Email Triage */}
        <div className="bg-card rounded-2xl p-5 border border-border shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-syne font-bold text-sm flex items-center gap-2"><Mail className="w-4 h-4 text-blue-500" /> Email Triage</h3>
            <Link to="/today" className="text-xs text-primary hover:underline flex items-center gap-0.5">Review <ArrowRight className="w-3 h-3" /></Link>
          </div>
          {importantEmails.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">No important emails pending</p>
          ) : (
            <div className="space-y-2">
              {importantEmails.map(e => (
                <div key={e.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-muted/50 transition-colors">
                  {e.meeting_request ? <Calendar className="w-3.5 h-3.5 text-purple-500 flex-shrink-0" /> : <Star className="w-3.5 h-3.5 text-yellow-500 flex-shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{e.subject}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{e.from_name}</p>
                  </div>
                  {e.urgency === "high" && <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 font-medium">URGENT</span>}
                </div>
              ))}
            </div>
          )}
          {i.email_insight && (
            <div className="mt-3 p-2.5 bg-blue-500/5 rounded-lg flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-blue-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-muted-foreground">{i.email_insight}</p>
            </div>
          )}
        </div>
      </div>

      {/* Activity Rankings */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm">
        <h3 className="font-syne font-bold text-sm flex items-center gap-2 mb-3"><TrendingUp className="w-4 h-4 text-primary" /> Activity Breakdown</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-muted-foreground mb-2">By Type (All Time)</p>
            <ResponsiveContainer width="100%" height={120}>
              <BarChart data={rankedTypes} layout="vertical" margin={{ left: 0, right: 10 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="type" tick={{ fontSize: 11, textTransform: "capitalize" }} width={60} />
                <Tooltip />
                <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                  {rankedTypes.map((entry, idx) => (
                    <Cell key={idx} fill={["#3b82f6", "#10b981", "#8b5cf6", "#f59e0b", "#ec4899", "#06b6d4"][idx % 6]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div>
            <p className="text-xs text-muted-foreground mb-2">Recent Activity</p>
            <div className="space-y-1.5">
              {recentActivity.slice(0, 5).map(a => {
                const Icon = TYPE_ICONS[a.type] || ActivityIcon;
                return (
                  <div key={a.id} className="flex items-center gap-2 text-xs">
                    <Icon className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                    <span className="flex-1 truncate">{a.subject || a.contact_name || "Activity"}</span>
                    <span className="text-[10px] text-muted-foreground">{new Date(a.created_date).toLocaleDateString()}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {i.performance_insight && (
          <div className="mt-3 p-2.5 bg-primary/5 rounded-lg flex items-start gap-2">
            <Sparkles className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
            <p className="text-xs text-muted-foreground">{i.performance_insight}</p>
          </div>
        )}
      </div>

    </div>
  );
}