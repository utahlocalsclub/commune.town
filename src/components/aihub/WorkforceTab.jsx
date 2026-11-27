import { useState, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Bot, Plus, Power, Search, CheckCircle, Loader2, Network, Crown } from "lucide-react";
import WorkforceCard from "@/components/workforce/WorkforceCard";
import MasterAgentModal from "@/components/aihub/MasterAgentModal";
import AgentDetailModal from "@/components/workforce/AgentDetailModal";
import TaskDelegateModal from "@/components/workforce/TaskDelegateModal";
import WorkforceOrgChart from "@/components/workforce/WorkforceOrgChart";
import { DEPARTMENTS } from "@/lib/workforceMetadata";
import { canUserAccessAgent } from "@/lib/activeAgents";
import { isUserAdmin, getUserPlan } from "@/lib/accessControl";

const DEPT_KEYS = Object.keys(DEPARTMENTS);

// The official AI of the site — N.A.O.M.I. gets her own category, separate
// from every department, showing she is the website's official AI.
const isOfficial = (a) => (a.builtin_id || a.id) === "naomi";

/**
 * WorkforceTab — the AI Workforce (beta) tab inside AI Tools.
 * Shows the user's AI employees as a department-grouped grid or an org chart,
 * with search/filters, bulk enable/disable, delegation, and the org chart view.
 * Receives the shared CustomAgent list + a reload callback from AIHub.
 */
export default function WorkforceTab({ agents = [], loading = false, onReload, userRole }) {
  const { user } = useAuth();
  const isAdmin = isUserAdmin(user);
  // The workforce each user sees: the platform-standard defaults (master
  // records set by the admin) plus their OWN AIs and personal edits. A
  // personal edit of a default shadows it; other users' personal AIs never
  // appear. Admins see everything (they manage the standard). Admin-only,
  // private, or restricted defaults (locked to other users, teams, or plans)
  // never appear for people without access.
  const scoped = useMemo(() => {
    const norm = (n) => (n || "").trim().toLowerCase();
    const mine = agents.filter(a => !a.is_master && a.created_by_id === user?.id);
    const shadowKeys = new Set(mine.filter(a => a.builtin_id).map(a => a.builtin_id));
    const shadowNames = new Set(mine.filter(a => !a.builtin_id).map(a => norm(a.name)));
    const canSee = (a) => isAdmin || canUserAccessAgent(a, { userId: user?.id, userPlan: getUserPlan(user), userTeamId: user?.team_id });
    // ONE card per AI, ever — a standard and a copy of it never both show
    // (the "every AI is doubled" bug). Users see THEIR copy; admins see the
    // standard they manage, plus everyone's AIs for oversight.
    const seen = new Set();
    const push = (out, a) => { const k = norm(a.name); if (!k || seen.has(k)) return; seen.add(k); out.push(a); };
    const defaults = agents.filter(a => a.is_master && !shadowKeys.has(a.builtin_id || a.id) && !shadowNames.has(norm(a.name)) && canSee(a));
    const others = isAdmin
      ? agents.filter(a => !a.is_master && a.created_by_id !== user?.id && !(a.builtin_id && defaults.some(d => d.builtin_id === a.builtin_id)))
      : [];
    const out = [];
    if (isAdmin) { defaults.forEach(a => push(out, a)); mine.forEach(a => push(out, a)); others.forEach(a => push(out, a)); }
    else { mine.forEach(a => push(out, a)); defaults.forEach(a => push(out, a)); }
    return out;
  }, [agents, user?.id, isAdmin]);
  const [search, setSearch] = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [editingAgent, setEditingAgent] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [detailAgent, setDetailAgent] = useState(null);
  const [delegateAgent, setDelegateAgent] = useState(null);
  const [viewMode, setViewMode] = useState("grid");
  const [bulkBusy, setBulkBusy] = useState(false);

  const loadAgents = () => { if (onReload) onReload(); };

  const handleToggle = async (agent) => {
    try {
      if (!agent.id) return;
      if ((agent.builtin_id || agent.id) === "naomi") return; // Naomi is always on
      // Turning a DEFAULT AI on/off as a regular user → make it mine (a
      // personal copy with the new setting); the standard stays untouched.
      // The copy is LINKED to the standard (builtin_id) so it shadows it —
      // without the link both records show and the AI looks doubled.
      // Admins always edit the standard directly — a personal copy would
      // shadow their own backend edits.
      if (agent.is_master && agent.created_by_id !== user?.id && !isAdmin) {
        const { id, created_date, updated_date, created_by_id, use_count, ...rest } = agent;
        await base44.entities.CustomAgent.create({ ...rest, is_master: false, active: !agent.active, builtin_id: agent.builtin_id || agent.id });
      } else {
        await base44.entities.CustomAgent.update(agent.id, { active: !agent.active });
      }
      loadAgents();
    } catch (err) { console.error(err); }
  };

  const handleBulkToggle = async (enable) => {
    setBulkBusy(true);
    try {
      const targets = scoped.filter(a => a.id && a.active !== enable && (a.builtin_id || a.id) !== "naomi");
      await Promise.all(targets.map(a => {
        if (a.is_master && a.created_by_id !== user?.id && !isAdmin) {
          const { id, created_date, updated_date, created_by_id, use_count, ...rest } = a;
          return base44.entities.CustomAgent.create({ ...rest, is_master: false, active: enable, builtin_id: a.builtin_id || a.id });
        }
        return base44.entities.CustomAgent.update(a.id, { active: enable });
      }));
      loadAgents();
    } catch (err) { console.error(err); } finally { setBulkBusy(false); }
  };

  const handleDuplicate = async (agent) => {
    try {
      const { id, created_date, updated_date, created_by_id, use_count, ...rest } = agent;
      await base44.entities.CustomAgent.create({
        ...rest,
        name: `${agent.name} (Copy)`,
        is_builtin: false,
        builtin_id: null,
        active: false,
      });
      loadAgents();
    } catch (err) { console.error(err); }
  };

  const filtered = useMemo(() => {
    return scoped.filter(a => {
      if (search && !`${a.name} ${a.job_title || ""} ${a.description || ""}`.toLowerCase().includes(search.toLowerCase())) return false;
      if (deptFilter === "official" && !isOfficial(a)) return false;
      if (deptFilter !== "all" && deptFilter !== "official" && (isOfficial(a) || a.department !== deptFilter)) return false;
      if (statusFilter === "active" && a.active === false) return false;
      if (statusFilter === "disabled" && a.active !== false) return false;
      return true;
    });
  }, [scoped, search, deptFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = scoped.length;
    const active = scoped.filter(a => a.active !== false).length;
    const tasksDone = scoped.reduce((s, a) => s + (a.tasks_completed || 0), 0);
    return { total, active, tasksDone };
  }, [scoped]);

  // N.A.O.M.I. — her own category at the top, separate from the departments.
  // One card only (a personal copy never shows next to the standard).
  const official = useMemo(() => {
    const seen = new Set();
    const out = [];
    for (const a of filtered) {
      if (!isOfficial(a) || seen.has(a.builtin_id)) continue;
      seen.add(a.builtin_id);
      out.push(a);
    }
    return out;
  }, [filtered]);

  const grouped = useMemo(() => {
    const groups = {};
    DEPT_KEYS.forEach(d => { groups[d] = []; });
    filtered.forEach(a => {
      if (isOfficial(a)) return; // shown in the Official Site AI section above
      const d = a.department || "general";
      if (!groups[d]) groups[d] = [];
      groups[d].push(a);
    });
    return groups;
  }, [filtered]);

  return (
    <div className="space-y-5">
      {/* Header row — view toggle + Add AI Employee */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-syne font-bold flex items-center gap-2">
            <Network className="w-4 h-4 text-primary" /> AI Workforce
            <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">Beta</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">Every AI on the site lives here — specialized AI employees that coordinate to execute business functions. Naomi leads the workforce and delegates to the rest.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 bg-muted rounded-lg p-1">
            <button onClick={() => setViewMode("grid")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${viewMode === "grid" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}><Bot className="w-3.5 h-3.5" /> Grid</button>
            <button onClick={() => setViewMode("org")} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${viewMode === "org" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground"}`}><Network className="w-3.5 h-3.5" /> Org Chart</button>
          </div>
          <button onClick={() => { setEditingAgent(null); setShowModal(true); }} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-primary/90">
            <Plus className="w-4 h-4" /> Add AI Employee
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="Total AI Employees" value={stats.total} icon={Bot} color="text-primary" />
        <StatCard label="Active" value={stats.active} icon={CheckCircle} color="text-emerald-500" />
        <StatCard label="Tasks Completed" value={stats.tasksDone} icon={CheckCircle} color="text-blue-500" />
      </div>

      {/* Filters */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search AI employees..." className="w-full pl-9 pr-3 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        <select value={deptFilter} onChange={e => setDeptFilter(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm">
          <option value="all">All Departments</option>
          <option value="official">Official Site AI</option>
          {DEPT_KEYS.map(d => <option key={d} value={d}>{DEPARTMENTS[d].label}</option>)}
        </select>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm">
          <option value="all">All Status</option>
          <option value="active">Active Only</option>
          <option value="disabled">Disabled Only</option>
        </select>
        <button onClick={() => handleBulkToggle(true)} disabled={bulkBusy} className="flex items-center gap-1.5 px-3 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-medium hover:bg-emerald-100 disabled:opacity-50">
          {bulkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />} Enable All
        </button>
        <button onClick={() => handleBulkToggle(false)} disabled={bulkBusy} className="flex items-center gap-1.5 px-3 py-2 bg-muted text-muted-foreground border border-border rounded-lg text-xs font-medium hover:bg-muted/80 disabled:opacity-50">
          <Power className="w-3.5 h-3.5" /> Disable All
        </button>
      </div>

      {/* Grid or Org Chart */}
      {loading ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
      ) : viewMode === "org" ? (
        <WorkforceOrgChart agents={filtered} />
      ) : filtered.length === 0 ? (
        <div className="text-center py-12 bg-card rounded-2xl border border-border">
          <Bot className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground">No AI employees match your filters.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {official.length > 0 && (
            <div className="bg-gradient-to-r from-primary/10 via-primary/5 to-transparent border border-primary/25 rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <Crown className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-semibold">Official Site AI</h3>
                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-primary text-white">The site's official AI — every user gets her</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {official.map(a => (
                  <WorkforceCard key={a.id} agent={a} onEdit={(ag) => { setEditingAgent(ag); setShowModal(true); }} onToggle={handleToggle} onDuplicate={handleDuplicate} onView={(ag) => setDetailAgent(ag)} onDelegate={(ag) => setDelegateAgent(ag)} userRole={userRole} />
                ))}
              </div>
            </div>
          )}
          {DEPT_KEYS.filter(d => (grouped[d] || []).length > 0).map(dept => {
            const D = DEPARTMENTS[dept];
            const Icon = D.icon;
            return (
              <div key={dept}>
                <div className="flex items-center gap-2 mb-2">
                  <Icon className={`w-4 h-4 ${D.bg.split(" ")[1]}`} />
                  <h3 className="text-sm font-semibold">{D.label}</h3>
                  <span className="text-xs text-muted-foreground">({grouped[dept].length})</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                  {grouped[dept].map(a => (
                    <WorkforceCard key={a.id || a.builtin_id} agent={a} onEdit={(ag) => { setEditingAgent(ag); setShowModal(true); }} onToggle={handleToggle} onDuplicate={handleDuplicate} onView={(ag) => setDetailAgent(ag)} onDelegate={(ag) => setDelegateAgent(ag)} userRole={userRole} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && (
        <MasterAgentModal agent={editingAgent} onClose={() => { setShowModal(false); setEditingAgent(null); }} onSaved={() => { loadAgents(); setShowModal(false); setEditingAgent(null); }} existingAgents={agents} />
      )}
      {detailAgent && (
        <AgentDetailModal agent={detailAgent} agents={scoped} onToggle={handleToggle} onClose={() => setDetailAgent(null)} />
      )}
      {delegateAgent && (
        <TaskDelegateModal agents={scoped} preselectTo={delegateAgent.builtin_id} onClose={() => setDelegateAgent(null)} onSaved={() => setDelegateAgent(null)} />
      )}
    </div>
  );
}

function StatCard({ label, value, icon: Icon, color }) {
  return (
    <div className="bg-card rounded-xl border border-border p-4 flex items-center gap-3">
      <Icon className={`w-6 h-6 ${color}`} />
      <div>
        <p className="text-2xl font-bold">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}