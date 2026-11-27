import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { BarChart3, Eye, Users, TrendingUp, Clock, Share2, Zap, Workflow as WorkflowIcon, AlertTriangle, Calendar } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  LineChart, Line, PieChart, Pie, Cell, Legend
} from "recharts";
import AIUsageStats from "@/components/AIUsageStats";

const COLORS = ["#6366f1", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6"];

export default function Analytics() {
  const ws = useWorkspaceEntities();
  const [decks, setDecks] = useState([]);
  const [crmLeads, setCrmLeads] = useState([]);
  const [automations, setAutomations] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      ws.list("Deck", "-total_views", 20),
      ws.list("CRMLead", "-created_date", 500),
      ws.list("Automation", "-updated_date", 200),
      base44.entities.CalendarEvent.list("-updated_date", 500),
    ]).then(([d, c, a, m]) => {
      setDecks(d);
      setCrmLeads(c);
      setAutomations(a || []);
      setMeetings(m || []);
      setLoading(false);
    });
  }, [ws.isTeamMode]);

  // Objection tracking — completed meetings with objection_type
  const completedMeetings = meetings.filter(m => m.status === "completed");
  const meetingsWithObjections = completedMeetings.filter(m => m.objection_type && m.objection_type !== "");
  const objectionData = [
    { type: "price", label: "💰 Price" },
    { type: "timing", label: "⏰ Timing" },
    { type: "competitor", label: "⚔️ Competitor" },
    { type: "no_need", label: "🚫 No Need" },
    { type: "no_authority", label: "👤 No Authority" },
    { type: "no_trust", label: "🤝 No Trust" },
    { type: "no_budget", label: "💵 No Budget" },
    { type: "product_fit", label: "🔧 Product Fit" },
    { type: "other", label: "📝 Other" },
  ].map(o => ({ ...o, count: meetingsWithObjections.filter(m => m.objection_type === o.type).length })).filter(o => o.count > 0);

  const totalViews = decks.reduce((s, d) => s + (d.total_views || 0), 0);
  const totalLeads = decks.reduce((s, d) => s + (d.total_leads || 0), 0);
  const totalShares = decks.reduce((s, d) => s + (d.total_shares || 0), 0);
  const avgCompletion = decks.length > 0
    ? Math.round(decks.reduce((s, d) => s + (d.completion_rate || 0), 0) / decks.length)
    : 0;

  const deckChartData = decks.slice(0, 8).map(d => ({
    name: d.title?.substring(0, 15) + (d.title?.length > 15 ? "..." : ""),
    views: d.total_views || 0,
    leads: d.total_leads || 0,
  }));

  const statusData = [
    { name: "Active", value: decks.filter(d => d.status === "active").length },
    { name: "Draft", value: decks.filter(d => d.status === "draft").length },
    { name: "Archived", value: decks.filter(d => d.status === "archived").length },
  ].filter(d => d.value > 0);

  const stats = [
    { label: "Total Views", value: totalViews.toLocaleString(), icon: Eye, color: "text-blue-500", bg: "bg-blue-50" },
    { label: "Leads Captured", value: totalLeads.toLocaleString(), icon: Users, color: "text-green-500", bg: "bg-green-50" },
    { label: "Total Shares", value: totalShares.toLocaleString(), icon: Share2, color: "text-purple-500", bg: "bg-purple-50" },
    { label: "Avg Completion", value: `${avgCompletion}%`, icon: TrendingUp, color: "text-orange-500", bg: "bg-orange-50" },
  ];

  return (
    <div className="p-6 space-y-8 max-w-7xl mx-auto">
      <div>
        <h1 className="text-3xl font-syne font-bold">Analytics</h1>
        <p className="text-muted-foreground mt-1">Track how your decks are performing across all channels.</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(stat => (
          <div key={stat.label} className="bg-card rounded-2xl p-5 border border-border shadow-sm">
            <div className={`w-10 h-10 rounded-xl ${stat.bg} flex items-center justify-center mb-3`}>
              <stat.icon className={`w-5 h-5 ${stat.color}`} />
            </div>
            <p className="text-2xl font-syne font-bold">{loading ? "—" : stat.value}</p>
            <p className="text-sm text-muted-foreground mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-card rounded-2xl p-6 border border-border shadow-sm">
          <h2 className="font-syne font-bold text-lg mb-6">Views vs Leads by Deck</h2>
          {loading ? (
            <div className="h-60 bg-muted animate-pulse rounded-xl" />
          ) : deckChartData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-muted-foreground text-sm">
              No deck data yet. Create and share a deck to see analytics.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={deckChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="views" fill="#6366f1" radius={[4,4,0,0]} />
                <Bar dataKey="leads" fill="#10b981" radius={[4,4,0,0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
          <h2 className="font-syne font-bold text-lg mb-6">Deck Status</h2>
          {loading || statusData.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-muted-foreground text-sm">
              {loading ? "Loading..." : "No decks yet"}
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={statusData} cx="50%" cy="50%" innerRadius={60} outerRadius={90} dataKey="value" label>
                  {statusData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* CRM Funnel */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
        <h2 className="font-syne font-bold text-lg mb-5">CRM Pipeline Funnel</h2>
        {loading ? <div className="h-32 bg-muted animate-pulse rounded-xl" /> : (
          <div className="space-y-3">
            {["new","contacted","nurturing","qualified","proposal","won","lost"].map(stage => {
              const count = crmLeads.filter(l => l.status === stage).length;
              const pct = crmLeads.length > 0 ? Math.round((count / crmLeads.length) * 100) : 0;
              const colors = { new: "bg-blue-500", contacted: "bg-purple-500", nurturing: "bg-yellow-500", qualified: "bg-orange-500", proposal: "bg-indigo-500", won: "bg-green-500", lost: "bg-gray-400" };
              return (
                <div key={stage} className="flex items-center gap-3">
                  <span className="text-xs font-medium capitalize w-20 text-muted-foreground">{stage}</span>
                  <div className="flex-1 bg-muted rounded-full h-3">
                    <div className={`h-3 rounded-full transition-all ${colors[stage]}`} style={{ width: `${pct}%` }} />
                  </div>
                  <span className="text-xs font-semibold w-12 text-right">{count} <span className="text-muted-foreground font-normal">({pct}%)</span></span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Workflow Performance */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
        <h2 className="font-syne font-bold text-lg mb-5 flex items-center gap-2"><WorkflowIcon className="w-5 h-5 text-primary" /> Workflow Performance</h2>
        {loading ? (
          <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-12 bg-muted rounded-xl animate-pulse" />)}</div>
        ) : automations.length === 0 ? (
          <p className="text-muted-foreground text-sm">No workflows to display yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Workflow</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Status</th>
                  <th className="text-right text-xs font-semibold text-muted-foreground pb-3">Enrolled</th>
                  <th className="text-right text-xs font-semibold text-muted-foreground pb-3">Completed</th>
                  <th className="text-right text-xs font-semibold text-muted-foreground pb-3">Total Uses</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Last Used By</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[...automations].sort((a, b) => (b.usage_count || b.enrolled_count || 0) - (a.usage_count || a.enrolled_count || 0)).map(a => (
                  <tr key={a.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 pr-4">
                      <p className="text-sm font-medium flex items-center gap-1.5"><Zap className="w-3 h-3 text-primary" /> {a.name}</p>
                      <p className="text-xs text-muted-foreground">{(a.steps || []).length} steps</p>
                    </td>
                    <td className="py-3">
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${a.status === "active" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                        {a.status === "active" ? "Active" : "Paused"}
                      </span>
                    </td>
                    <td className="py-3 text-right text-sm font-medium">{a.enrolled_count || 0}</td>
                    <td className="py-3 text-right text-sm font-medium">{a.completed_count || 0}</td>
                    <td className="py-3 text-right text-sm font-medium">{a.usage_count || 0}</td>
                    <td className="py-3 text-xs text-muted-foreground">{a.last_used_by || "—"}</td>
                    <td className="py-3 text-xs text-muted-foreground">{a.created_date ? new Date(a.created_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Objection Tracking Report */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
        <h2 className="font-syne font-bold text-lg mb-5 flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-amber-500" /> Objection & Outcome Tracking</h2>
        {loading ? (
          <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-12 bg-muted rounded-xl animate-pulse" />)}</div>
        ) : completedMeetings.length === 0 ? (
          <p className="text-muted-foreground text-sm">No completed meetings yet. Complete meetings with objection tracking to see why deals stall.</p>
        ) : (
          <div className="space-y-6">
            {/* Summary stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-muted/30 rounded-xl p-3 text-center">
                <p className="text-2xl font-syne font-bold text-green-600">{completedMeetings.length - meetingsWithObjections.length}</p>
                <p className="text-xs text-muted-foreground">Won / No Objection</p>
              </div>
              <div className="bg-muted/30 rounded-xl p-3 text-center">
                <p className="text-2xl font-syne font-bold text-red-500">{meetingsWithObjections.length}</p>
                <p className="text-xs text-muted-foreground">With Objection</p>
              </div>
              <div className="bg-muted/30 rounded-xl p-3 text-center">
                <p className="text-2xl font-syne font-bold">{completedMeetings.length}</p>
                <p className="text-xs text-muted-foreground">Total Completed</p>
              </div>
              <div className="bg-muted/30 rounded-xl p-3 text-center">
                <p className="text-2xl font-syne font-bold text-amber-500">{completedMeetings.length > 0 ? Math.round((meetingsWithObjections.length / completedMeetings.length) * 100) : 0}%</p>
                <p className="text-xs text-muted-foreground">Objection Rate</p>
              </div>
            </div>

            {/* Objection breakdown chart */}
            {objectionData.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Objection Breakdown</p>
                <div className="space-y-2">
                  {objectionData.map(o => {
                    const pct = meetingsWithObjections.length > 0 ? Math.round((o.count / meetingsWithObjections.length) * 100) : 0;
                    return (
                      <div key={o.type} className="flex items-center gap-3">
                        <span className="text-xs font-medium w-28 text-muted-foreground">{o.label}</span>
                        <div className="flex-1 bg-muted rounded-full h-3">
                          <div className="h-3 rounded-full bg-red-400 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-xs font-semibold w-16 text-right">{o.count} <span className="text-muted-foreground font-normal">({pct}%)</span></span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recent objections table */}
            {meetingsWithObjections.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-3">Recent Objections</p>
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left text-xs font-semibold text-muted-foreground pb-2">Meeting</th>
                        <th className="text-left text-xs font-semibold text-muted-foreground pb-2">Objection</th>
                        <th className="text-left text-xs font-semibold text-muted-foreground pb-2">Notes</th>
                        <th className="text-left text-xs font-semibold text-muted-foreground pb-2">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {meetingsWithObjections.slice(-10).reverse().map(m => (
                        <tr key={m.id} className="hover:bg-muted/30">
                          <td className="py-2 pr-4 text-sm">{m.title || "Untitled"}</td>
                          <td className="py-2 pr-4">
                            <span className="text-xs px-2 py-1 rounded-full bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 capitalize">{m.objection_type?.replace(/_/g, " ")}</span>
                          </td>
                          <td className="py-2 pr-4 text-xs text-muted-foreground max-w-xs truncate">{m.objection_notes || "—"}</td>
                          <td className="py-2 text-xs text-muted-foreground">{m.date ? new Date(m.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Top performing decks */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
        <h2 className="font-syne font-bold text-lg mb-5">Top Performing Decks</h2>
        {loading ? (
          <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-12 bg-muted rounded-xl animate-pulse" />)}</div>
        ) : decks.length === 0 ? (
          <p className="text-muted-foreground text-sm">No decks to display yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Deck</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Status</th>
                  <th className="text-right text-xs font-semibold text-muted-foreground pb-3">Views</th>
                  <th className="text-right text-xs font-semibold text-muted-foreground pb-3">Leads</th>
                  <th className="text-right text-xs font-semibold text-muted-foreground pb-3">Shares</th>
                  <th className="text-right text-xs font-semibold text-muted-foreground pb-3">Completion</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {decks.map(deck => (
                  <tr key={deck.id} className="hover:bg-muted/30 transition-colors">
                    <td className="py-3 pr-4">
                      <p className="text-sm font-medium">{deck.title}</p>
                      <p className="text-xs text-muted-foreground">{deck.description?.substring(0, 40) || "No description"}</p>
                    </td>
                    <td className="py-3">
                      <span className={`text-xs px-2 py-1 rounded-full font-medium capitalize ${
                        deck.status === "active" ? "bg-green-100 text-green-700" :
                        deck.status === "draft" ? "bg-yellow-100 text-yellow-700" : "bg-gray-100 text-gray-600"
                      }`}>{deck.status}</span>
                    </td>
                    <td className="py-3 text-right text-sm font-medium">{(deck.total_views || 0).toLocaleString()}</td>
                    <td className="py-3 text-right text-sm font-medium">{(deck.total_leads || 0).toLocaleString()}</td>
                    <td className="py-3 text-right text-sm font-medium">{(deck.total_shares || 0).toLocaleString()}</td>
                    <td className="py-3 text-right">
                      <span className={`text-sm font-medium ${deck.completion_rate > 50 ? "text-green-600" : "text-muted-foreground"}`}>
                        {deck.completion_rate || 0}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* AI Usage Statistics */}
      <AIUsageStats />
    </div>
  );
}