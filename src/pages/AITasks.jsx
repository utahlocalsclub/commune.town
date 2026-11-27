import { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { Users, Plus, Loader2, ArrowRight, Clock, AlertCircle } from "lucide-react";
import TaskDelegateModal from "@/components/workforce/TaskDelegateModal";
import TaskDetailModal from "@/components/workforce/TaskDetailModal";

const COLUMNS = [
  { key: "pending", label: "Pending", color: "border-slate-300 bg-slate-50" },
  { key: "in_progress", label: "In Progress", color: "border-blue-300 bg-blue-50" },
  { key: "awaiting_approval", label: "Awaiting Approval", color: "border-amber-300 bg-amber-50" },
  { key: "completed", label: "Completed", color: "border-emerald-300 bg-emerald-50" },
  { key: "failed", label: "Failed / Escalated", color: "border-red-300 bg-red-50" },
];

const PRIORITY_COLORS = { low: "bg-slate-100 text-slate-600", medium: "bg-blue-100 text-blue-700", high: "bg-amber-100 text-amber-700", urgent: "bg-red-100 text-red-700" };

export default function AITasks({ embedded = false }) {
  const [tasks, setTasks] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showDelegate, setShowDelegate] = useState(false);
  const [detailTask, setDetailTask] = useState(null);
  const [filterAgent, setFilterAgent] = useState("all");

  const load = async () => {
    try {
      const [taskData, agentData] = await Promise.all([
        base44.entities.AITask.list("-created_date", 200),
        base44.entities.CustomAgent.list("-sort_order", 200),
      ]);
      setTasks(taskData || []);
      setAgents(agentData || []);
    } catch (err) { console.error(err); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const agentMap = useMemo(() => {
    const m = {};
    agents.forEach(a => { m[a.builtin_id] = a; m[a.id] = a; });
    return m;
  }, [agents]);

  const filtered = useMemo(() => {
    if (filterAgent === "all") return tasks;
    return tasks.filter(t => t.assigned_agent_id === filterAgent || t.requesting_agent_id === filterAgent);
  }, [tasks, filterAgent]);

  const grouped = useMemo(() => {
    const g = {};
    COLUMNS.forEach(c => { g[c.key] = []; });
    filtered.forEach(t => {
      const col = COLUMNS.find(c => c.key === t.status);
      const key = col ? col.key : (t.status === "escalated" ? "failed" : "pending");
      (g[key] || (g[key] = [])).push(t);
    });
    return g;
  }, [filtered]);

  const stats = useMemo(() => ({
    total: tasks.length,
    pending: tasks.filter(t => t.status === "pending").length,
    inProgress: tasks.filter(t => t.status === "in_progress").length,
    awaiting: tasks.filter(t => t.status === "awaiting_approval").length,
    completed: tasks.filter(t => t.status === "completed").length,
  }), [tasks]);

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  return (
    <div className={embedded ? "space-y-5" : "min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6"}>
      <div className={embedded ? "space-y-5" : "max-w-7xl mx-auto space-y-5"}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-3xl font-syne font-bold flex items-center gap-2"><Users className="w-7 h-7 text-primary" /> AI Task Delegation</h1>
            <p className="text-muted-foreground mt-0.5">Delegate work between AI employees and track the delegation chain.</p>
          </div>
          <button onClick={() => setShowDelegate(true)} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl text-sm font-medium hover:bg-primary/90">
            <Plus className="w-4 h-4" /> Delegate Task
          </button>
        </div>

        <div className="grid grid-cols-5 gap-3">
          <StatPill label="Total" value={stats.total} color="text-foreground" />
          <StatPill label="Pending" value={stats.pending} color="text-slate-600" />
          <StatPill label="In Progress" value={stats.inProgress} color="text-blue-600" />
          <StatPill label="Awaiting" value={stats.awaiting} color="text-amber-600" />
          <StatPill label="Completed" value={stats.completed} color="text-emerald-600" />
        </div>

        <div className="flex items-center gap-2">
          <select value={filterAgent} onChange={e => setFilterAgent(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm">
            <option value="all">All Agents</option>
            {agents.filter(a => a.active !== false).map(a => <option key={a.builtin_id || a.id} value={a.builtin_id || a.id}>{a.name}</option>)}
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {COLUMNS.map(col => (
            <div key={col.key} className={`rounded-xl border ${col.color} p-3 min-h-[300px]`}>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wide">{col.label}</h3>
                <span className="text-xs font-bold bg-white/60 rounded-full px-2 py-0.5">{(grouped[col.key] || []).length}</span>
              </div>
              <div className="space-y-2">
                {(grouped[col.key] || []).map(task => {
                  const fromAgent = agentMap[task.requesting_agent_id];
                  const toAgent = agentMap[task.assigned_agent_id];
                  return (
                    <button key={task.id} onClick={() => setDetailTask(task)} className="w-full text-left bg-card rounded-lg border border-border p-3 hover:shadow-md transition-all">
                      <div className="flex items-start gap-1.5 mb-1">
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase ${PRIORITY_COLORS[task.priority] || PRIORITY_COLORS.medium}`}>{task.priority}</span>
                        {task.deadline && <span className="text-[9px] text-muted-foreground flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" />{new Date(task.deadline).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
                      </div>
                      <p className="text-xs font-medium line-clamp-2 mb-2">{task.title}</p>
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                        <span className="truncate max-w-[60px]">{fromAgent?.name || task.requesting_agent_name || "User"}</span>
                        <ArrowRight className="w-2.5 h-2.5 flex-shrink-0" />
                        <span className="truncate max-w-[60px] font-medium text-primary">{toAgent?.name || task.assigned_agent_name || "?"}</span>
                      </div>
                    </button>
                  );
                })}
                {(grouped[col.key] || []).length === 0 && (
                  <p className="text-[10px] text-muted-foreground/50 text-center py-4">No tasks</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {showDelegate && <TaskDelegateModal agents={agents} onClose={() => setShowDelegate(false)} onSaved={() => { load(); setShowDelegate(false); }} />}
      {detailTask && <TaskDetailModal task={detailTask} agents={agents} onClose={() => setDetailTask(null)} onUpdated={() => { load(); setDetailTask(null); }} />}
    </div>
  );
}

function StatPill({ label, value, color }) {
  return (
    <div className="bg-card rounded-xl border border-border p-3 text-center">
      <p className={`text-2xl font-bold ${color}`}>{value}</p>
      <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</p>
    </div>
  );
}