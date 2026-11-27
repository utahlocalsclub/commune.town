import { useEffect, useState, useCallback } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { fetchAllRecords } from "@/lib/fetchAllRecords";
import { Sparkles, Plus, X, Settings, Loader2, Layout, Eye, Pencil, Library, Star, Trash2, ArrowLeft, ArrowRight, ExternalLink, Timer } from "lucide-react";
import DashboardGrid from "@/components/dashboard/DashboardGrid";
import DashboardAIChat from "@/components/dashboard/DashboardAIChat";
import CreateCardModal from "@/components/dashboard/CreateCardModal";
import CardLibraryModal from "@/components/dashboard/CardLibraryModal";
import TemplateManager from "@/components/dashboard/TemplateManager";
import DailyBriefing from "@/components/dashboard/DailyBriefing";
import { getDefaultSections } from "@/lib/defaultDashboardSections";

export default function Dashboard({ popup = false }) {
  const { user } = useAuth();
  const ws = useWorkspaceEntities();
  const [insights, setInsights] = useState(null);
  // Raw entity lists shared with the dashboard cards (focus, pipeline phases)
  const [rawData, setRawData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dashboards, setDashboards] = useState([]);
  const [activeDashId, setActiveDashId] = useState("default");
  // Local editable copy of the default dashboard sections (so the default
  // dashboard is fully editable without needing a DB record)
  const [defaultSections, setDefaultSections] = useState(() => getDefaultSections());
  const [showCustomize, setShowCustomize] = useState(false);
  const [showNewDash, setShowNewDash] = useState(false);
  const [newDashName, setNewDashName] = useState("");
  const [showCreateCard, setShowCreateCard] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [showTemplates, setShowTemplates] = useState(false);
  // Pop-out window extras: rotation timer + automatic number refresh, plus
  // the saved startup dashboard (which tab opens when you click Dashboard).
  const [rotateMinutes, setRotateMinutes] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [defaultDashId, setDefaultDashId] = useState(() => localStorage.getItem("default_dash_id") || "");

  // Load AI insights for the default dashboard
  const loadInsights = useCallback(async () => {
    try {
      const [contacts, activities, todos, events, opportunities, decks, emailTriage, automations] = await Promise.all([
        // Every record, page by page — a single list() caps out and made the
        // dashboard show far fewer contacts than really exist.
        fetchAllRecords("Contact").catch(() => []),
        fetchAllRecords("Activity").catch(() => []),
        fetchAllRecords("TodoItem", {}, "-due_date").catch(() => []),
        fetchAllRecords("CalendarEvent", {}, "-date").catch(() => []),
        fetchAllRecords("Opportunity", {}, "-updated_date").catch(() => []),
        ws.list("Deck", "-updated_date", 50).catch(() => []),
        base44.entities.EmailTriage.list("-received_at", 50).catch(() => []),
        ws.list("Automation", "-updated_date", 50).catch(() => []),
      ]);

      setRawData({ contacts, activities, todos, events, opportunities });
      try {
        const now = new Date();
        const todayStr = now.toISOString().split("T")[0];
        const { computeTaskStats } = await import("@/lib/taskStats");
        const { counts: taskCounts } = computeTaskStats({ events, todos, activities, contacts, opportunities });
        const tasksDue = taskCounts.dueToday;
        const tasksOverdue = taskCounts.overdue;
        const totalPipeline = (opportunities || []).filter(o => o.status !== "won" && o.status !== "lost").reduce((s, o) => s + (o.expected_value || 0), 0);
        const topDeal = (opportunities || []).filter(o => o.status !== "won" && o.status !== "lost").sort((a, b) => (b.expected_value || 0) - (a.expected_value || 0))[0];
        const importantEmails = (emailTriage || []).filter(e => !e.handled && (e.is_important || e.meeting_request || e.action_needed)).length;
        const callsToday = (activities || []).filter(a => a.type === "call" && a.created_date?.startsWith(todayStr)).length;
        const emailsToday = (activities || []).filter(a => a.type === "email" && a.created_date?.startsWith(todayStr)).length;
        const activeAutomations = (automations || []).filter(a => a.status === "active").length;
        const upcomingMeetings = (events || []).filter(e => e.status === "scheduled" && e.date && new Date(e.date + "T" + (e.time || "09:00")) >= now).length;
        const wonValue = (opportunities || []).filter(o => o.status === "won").reduce((s, o) => s + (o.expected_value || 0), 0);

        const aiRes = await invokeAi({
          prompt: `You are the AI assistant for a sales dashboard. Based on this data, generate insights and a daily briefing.

Data:
- Contacts: ${(contacts || []).length} total
- Pipeline value: $${(totalPipeline / 1000).toFixed(0)}k open, $${(wonValue / 1000).toFixed(0)}k won
- Tasks: ${tasksDue} due today, ${tasksOverdue} overdue
- Upcoming meetings: ${upcomingMeetings}
- Calls today: ${callsToday}, Emails today: ${emailsToday}
- Important unread emails: ${importantEmails}
- Active automations: ${activeAutomations}
- Top open deal: ${topDeal ? `${topDeal.name || topDeal.contact_name || "Unknown"} ($${((topDeal.expected_value || 0) / 1000).toFixed(0)}k)` : "none"}

Generate:
1. daily_briefing: A 2-3 sentence personalized morning briefing focusing on what to prioritize today, mentioning specific numbers and any overdue items.
2. pipeline_insight: One sentence about pipeline health.
3. tasks_insight: One sentence about task status.
4. deals_insight: One sentence about deals.
5. email_insight: One sentence about email triage.
6. performance_insight: One sentence about what's working or needs attention.`,
          response_json_schema: {
            type: "object",
            properties: {
              daily_briefing: { type: "string" },
              pipeline_insight: { type: "string" },
              tasks_insight: { type: "string" },
              deals_insight: { type: "string" },
              email_insight: { type: "string" },
              performance_insight: { type: "string" },
            },
          },
        });
        setInsights(aiRes);
        // Inject the daily briefing into the AI briefing section
        setDefaultSections(prev => prev.map(s => s.type === "ai_briefing" ? { ...s, config: { ...s.config, content: aiRes?.daily_briefing || "" } } : s));
      } catch (e) { console.error("AI insights failed:", e); }
    } finally {
      setLoading(false);
    }
  }, [ws.isTeamMode]);

  const loadDashboards = useCallback(async () => {
    try {
      const all = await ws.list("DashboardConfig", "sort_order", 50).catch(() => []);
      const filtered = ws.isTeamMode
        ? (all || []).filter(d => d.team_id === ws.teamId)
        : (all || []).filter(d => !d.team_id);
      setDashboards(filtered);
      // The starred "opens at startup" dashboard wins on load.
      const saved = localStorage.getItem("default_dash_id");
      if (saved && saved !== "default" && filtered.some(d => d.id === saved)) setActiveDashId(saved);
    } catch {}
  }, [ws.isTeamMode, ws.teamId]);

  useEffect(() => { loadInsights(); loadDashboards(); }, [loadInsights, loadDashboards]);

  // Pop-out: rotate through every dashboard forever until the window closes.
  useEffect(() => {
    if (!popup || !rotateMinutes) return;
    const ids = ["default", ...dashboards.map(d => d.id)];
    if (ids.length < 2) return;
    const iv = setInterval(() => {
      setActiveDashId(cur => ids[(ids.indexOf(cur) + 1) % ids.length]);
    }, rotateMinutes * 60000);
    return () => clearInterval(iv);
  }, [popup, rotateMinutes, dashboards]);

  // Pop-out only: every 10 minutes re-run the numbers so the metrics on the
  // second monitor stay current (e.g. calls made toward a daily goal).
  useEffect(() => {
    if (!popup) return;
    const iv = setInterval(() => { setRefreshKey(k => k + 1); loadInsights(); }, 10 * 60 * 1000);
    return () => clearInterval(iv);
  }, [popup, loadInsights]);

  // --- Default dashboard handlers (local state, no DB) ---
  const handleDefaultUpdate = (updated) => {
    setDefaultSections(updated.sections || []);
  };

  // Save the locally-edited default dashboard as a new custom dashboard
  const saveDefaultAsCustom = async () => {
    try {
      const created = await ws.create("DashboardConfig", {
        name: "My Dashboard",
        icon: "📊",
        sections: defaultSections,
        sort_order: dashboards.length,
        team_id: ws.isTeamMode ? ws.teamId : null,
      });
      setDashboards(d => [...d, created]);
      setActiveDashId(created.id);
    } catch (e) { alert("Failed to save: " + e.message); }
  };

  // "Done Editing" on the default dashboard auto-saves: the first save creates
  // "My Dashboard" and every later save updates it — an edited layout is never
  // lost again. ("Save as Dashboard" still creates an extra, separate one.)
  const persistDefaultOnDone = async () => {
    const name = "My Dashboard";
    const existing = dashboards.find(d => d.name === name);
    try {
      if (existing) {
        await ws.update("DashboardConfig", existing.id, { sections: defaultSections });
        setDashboards(prev => prev.map(x => x.id === existing.id ? { ...x, sections: defaultSections } : x));
        setActiveDashId(existing.id);
      } else {
        const created = await ws.create("DashboardConfig", {
          name,
          icon: "📊",
          sections: defaultSections,
          sort_order: dashboards.length,
          team_id: ws.isTeamMode ? ws.teamId : null,
        });
        setDashboards(d => [...d, created]);
        setActiveDashId(created.id);
      }
    } catch (e) { alert("Could not save your layout: " + e.message); }
  };

  const createDashboard = async () => {
    if (!newDashName.trim()) return;
    try {
      const created = await ws.create("DashboardConfig", {
        name: newDashName.trim(),
        icon: "📊",
        sections: [],
        sort_order: dashboards.length,
        team_id: ws.isTeamMode ? ws.teamId : null,
      });
      setDashboards(d => [...d, created]);
      setActiveDashId(created.id);
      setNewDashName("");
      setShowNewDash(false);
      setShowCustomize(true);
    } catch (e) { alert("Failed to create dashboard: " + e.message); }
  };

  const handleDashboardUpdate = async (updated) => {
    setDashboards(prev => prev.map(x => x.id === updated.id ? updated : x));
    try { await ws.update("DashboardConfig", updated.id, { sections: updated.sections }); }
    catch (e) { console.error("Failed to persist dashboard layout:", e); }
  };

  const addCardToDashboard = async (section) => {
    if (activeDashId === "default") {
      setDefaultSections(prev => [...prev, section]);
      return;
    }
    let targetDash = dashboards.find(d => d.id === activeDashId);
    if (!targetDash) return;
    const updated = { ...targetDash, sections: [...(targetDash.sections || []), section] };
    handleDashboardUpdate(updated);
  };

  const handleAddCardType = async (cardType) => {
    const section = {
      id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: cardType,
      title: `New ${cardType.replace(/_/g, " ")}`,
      config: cardType === "kpi_row" ? { stats: [
        { label: "Contacts", entity: "Contact", query: {}, aggregation: "count", link: "/contacts", icon: "Users", color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/30" },
        { label: "Tasks", entity: "TodoItem", query: { status: "pending" }, aggregation: "count", link: "/todos", icon: "CheckCircle", color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-950/30" },
        { label: "Meetings", entity: "CalendarEvent", query: { status: "scheduled" }, aggregation: "count", link: "/calendar", icon: "Calendar", color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/30" },
        { label: "Activities", entity: "Activity", query: {}, aggregation: "count", link: "/activities", icon: "Activity", color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-950/30" },
      ]}
        : cardType === "list" ? { entity: "Contact", query: {}, sort: "-created_date", limit: 8, displayFields: ["name"], secondaryField: "company", dateField: "created_date", linkPattern: "/add-lead?id={{id}}", headerLink: "/contacts" }
        : cardType === "chart" ? { entity: "Contact", query: {}, groupBy: "pipeline_phase", chartType: "bar", aggregation: "count", headerLink: "/crm" }
        : cardType === "ai_briefing" ? { content: "", dataSource: "Activity" }
        : cardType === "quick_links" ? { links: [
          { label: "Decks", to: "/decks", icon: "📊" },
          { label: "CRM", to: "/crm", icon: "👥" },
          { label: "Calendar", to: "/calendar", icon: "📅" },
          { label: "Pipeline", to: "/kanban", icon: "🎯" },
        ]}
        : cardType === "ranking" ? { entity: "Opportunity", query: {}, sort: "-expected_value", limit: 5, displayFields: ["name"], subtitleField: "stage", scoreField: "expected_value", scoreFormat: "currency", linkPattern: "/opportunity?id={{id}}", headerLink: "/kanban" }
        : { content: "<p>Custom content</p>" },
      col_span: cardType === "kpi_row" || cardType === "quick_links" ? 8 : 4,
      row_span: 1,
    };
    await addCardToDashboard(section);
  };

  // Star a dashboard so it's the one that opens when you click Dashboard.
  const setAsDefault = (id) => {
    const next = defaultDashId === id ? "" : id;
    localStorage.setItem("default_dash_id", next);
    setDefaultDashId(next);
  };

  const renameDashboard = async (id, newName) => {
    if (!newName.trim()) return;
    setDashboards(prev => prev.map(d => d.id === id ? { ...d, name: newName.trim() } : d));
    try { await ws.update("DashboardConfig", id, { name: newName.trim() }); } catch (e) {}
    setRenamingId(null);
  };

  const deleteDashboard = async (id) => {
    const dash = dashboards.find(d => d.id === id);
    if (!confirm(`Delete dashboard "${dash?.name}"? This cannot be undone.`)) return;
    try { await ws.delete("DashboardConfig", id); } catch (e) {}
    setDashboards(prev => prev.filter(d => d.id !== id));
    if (activeDashId === id) setActiveDashId("default");
    if (localStorage.getItem("default_dash_id") === id) { localStorage.removeItem("default_dash_id"); setDefaultDashId(""); }
  };

  const reorderDashboard = async (id, direction) => {
    const idx = dashboards.findIndex(d => d.id === id);
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= dashboards.length) return;
    const reordered = [...dashboards];
    [reordered[idx], reordered[newIdx]] = [reordered[newIdx], reordered[idx]];
    // Update sort_order on all affected
    const updates = reordered.map((d, i) => ({ ...d, sort_order: i }));
    setDashboards(updates);
    // Persist sort_order changes
    for (const d of updates) {
      try { await ws.update("DashboardConfig", d.id, { sort_order: d.sort_order }); } catch (e) {}
    }
  };

  const activeDashboard = activeDashId === "default" ? null : dashboards.find(d => d.id === activeDashId);

  return (
    <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto pb-20">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl sm:text-3xl font-syne font-bold text-foreground">
            {new Date().getHours() < 12 ? "Good morning" : new Date().getHours() < 18 ? "Good afternoon" : "Good evening"}, {user?.full_name?.split(" ")[0]} 👋
          </h1>
          <p className="text-muted-foreground mt-0.5 text-sm sm:text-base">Your command center — everything happening across your business.</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {activeDashId !== "default" && (
            <button onClick={() => setShowCustomize(true)} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">
              <Sparkles className="w-4 h-4" /> AI Customize
            </button>
          )}
          <button onClick={() => setShowCreateCard(true)} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">
            <Plus className="w-4 h-4" /> Create Card
          </button>
          <button onClick={() => setShowLibrary(true)} className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-xl text-sm font-medium hover:bg-muted">
            <Library className="w-4 h-4" /> Card Library
          </button>
          <button onClick={() => setShowTemplates(true)} className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-xl text-sm font-medium hover:bg-muted">
            <Star className="w-4 h-4" /> Templates
          </button>
          <button onClick={() => setShowNewDash(true)} className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-xl text-sm font-medium hover:bg-muted">
            <Plus className="w-4 h-4" /> New Dashboard
          </button>
          {!popup && (
            <button onClick={() => window.open("/dashboard-live", "_blank", "width=1400,height=900")} className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-xl text-sm font-medium hover:bg-muted" title="Open the dashboard in its own window — drag it to a second monitor">
              <ExternalLink className="w-4 h-4" /> Pop Out
            </button>
          )}
        </div>
      </div>

      {/* Pop-out controls — rotation timer (runs until the window closes) */}
      {popup && (
        <div className="flex items-center gap-2 flex-wrap text-xs bg-card border border-border rounded-xl px-3 py-2">
          <Timer className="w-4 h-4 text-primary flex-shrink-0" />
          <span className="font-medium">Rotate dashboards every</span>
          <select value={rotateMinutes} onChange={(e) => setRotateMinutes(Number(e.target.value))} className="px-2 py-1 bg-background border border-border rounded-lg">
            <option value={0}>Off</option>
            <option value={0.25}>15 seconds</option>
            <option value={0.5}>30 seconds</option>
            <option value={1}>1 minute</option>
            <option value={2}>2 minutes</option>
            <option value={5}>5 minutes</option>
          </select>
          <span className="text-muted-foreground">· numbers refresh automatically every 10 minutes</span>
        </div>
      )}

      {/* Dashboard Tabs with reorder + delete */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          onClick={() => setActiveDashId("default")}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${activeDashId === "default" ? "bg-primary text-white shadow-sm" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}
        >
          <Layout className="w-4 h-4" /> Default
        </button>
        {dashboards.map(d => (
          <div key={d.id} className="flex items-center gap-0.5 group">
            {renamingId === d.id ? (
              <div className="flex items-center gap-1 px-2 py-1.5 bg-card border border-primary rounded-xl">
                <input
                  autoFocus
                  value={renameValue}
                  onChange={e => setRenameValue(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") renameDashboard(d.id, renameValue); if (e.key === "Escape") setRenamingId(null); }}
                  className="text-sm bg-transparent focus:outline-none w-24"
                />
                <button onClick={() => renameDashboard(d.id, renameValue)} className="text-green-600 hover:text-green-700 text-xs">✓</button>
              </div>
            ) : (
              <button
                onClick={() => setActiveDashId(d.id)}
                onDoubleClick={() => { setRenamingId(d.id); setRenameValue(d.name); }}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all ${activeDashId === d.id ? "bg-primary text-white shadow-sm" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}
              >
                <span>{d.icon || "📊"}</span> {d.name} {defaultDashId === d.id && <Star className="w-3 h-3 fill-yellow-400 text-yellow-400 inline" />}
              </button>
            )}
            {activeDashId === d.id && renamingId !== d.id && (
              <div className="flex items-center gap-0.5">
                <button onClick={() => reorderDashboard(d.id, -1)} disabled={dashboards.findIndex(x => x.id === d.id) === 0} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" title="Move left">
                  <ArrowLeft className="w-3 h-3" />
                </button>
                <button onClick={() => reorderDashboard(d.id, 1)} disabled={dashboards.findIndex(x => x.id === d.id) === dashboards.length - 1} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30" title="Move right">
                  <ArrowRight className="w-3 h-3" />
                </button>
                <button onClick={() => { setRenamingId(d.id); setRenameValue(d.name); }} className="p-1 text-muted-foreground hover:text-foreground" title="Rename">
                  <Pencil className="w-3 h-3" />
                </button>
                <button onClick={() => setAsDefault(d.id)} className="p-1 rounded hover:bg-muted" title={defaultDashId === d.id ? "Opens at startup — click to stop" : "Open this dashboard automatically at startup"}>
                  <Star className={`w-3 h-3 ${defaultDashId === d.id ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"}`} />
                </button>
                <button onClick={() => deleteDashboard(d.id)} className="p-1 text-muted-foreground hover:text-destructive" title="Delete">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Dashboard Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      ) : activeDashId === "default" ? (
        <DashboardGrid
          key={`default-${refreshKey}`}
          dashboard={{ sections: defaultSections }}
          onUpdated={handleDefaultUpdate}
          isDefault={true}
          onSaveAsCustom={saveDefaultAsCustom}
          onDoneEdit={persistDefaultOnDone}
          sharedData={rawData}
        />
      ) : activeDashboard ? (
        <DashboardGrid key={`${activeDashId}-${refreshKey}`} dashboard={activeDashboard} onUpdated={handleDashboardUpdate} sharedData={rawData} />
      ) : (
        <div className="text-center py-20 text-muted-foreground">
          <Layout className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">Dashboard not found. Switch to another tab.</p>
        </div>
      )}

      {/* New Dashboard Modal */}
      {showNewDash && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShowNewDash(false)}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-sm border border-border p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-syne font-bold">New Dashboard</h3>
              <button onClick={() => setShowNewDash(false)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-sm text-muted-foreground">Create a custom dashboard. You can make it a work dashboard, a fun dashboard with games, or anything you want — then customize it with AI.</p>
            <input
              value={newDashName}
              onChange={e => setNewDashName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") createDashboard(); }}
              placeholder="Dashboard name (e.g. Work, Fun, Arcade)"
              className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              autoFocus
            />
            <button onClick={createDashboard} disabled={!newDashName.trim()} className="w-full flex items-center justify-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              <Plus className="w-4 h-4" /> Create & Customize
            </button>
          </div>
        </div>
      )}

      {/* AI Customization Chat */}
      {showCustomize && activeDashboard && (
        <DashboardAIChat
          dashboard={activeDashboard}
          onUpdated={(d) => { if (d) { setDashboards(prev => prev.map(x => x.id === d.id ? d : x)); } else { loadDashboards(); setActiveDashId("default"); } }}
          onClose={() => setShowCustomize(false)}
        />
      )}

      {/* Create Card Modal */}
      {showCreateCard && (
        <CreateCardModal onCreated={addCardToDashboard} onClose={() => setShowCreateCard(false)} />
      )}

      {/* Card Library Modal */}
      {showLibrary && (
        <CardLibraryModal
          currentSections={activeDashboard?.sections || defaultSections}
          onAddCard={handleAddCardType}
          onClose={() => setShowLibrary(false)}
        />
      )}

      {/* Template Manager Modal */}
      {showTemplates && (
        <TemplateManager onApply={addCardToDashboard} onClose={() => setShowTemplates(false)} />
      )}

      {/* Naomi's once-a-day rundown */}
      {!popup && <DailyBriefing user={user} />}
    </div>
  );
}