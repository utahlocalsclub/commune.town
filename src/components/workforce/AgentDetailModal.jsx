import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Bot, Power, Target, TrendingUp, Brain, Zap, Link2 } from "lucide-react";
import { DEPARTMENTS, AUTONOMY_LEVELS, ORG_LEVELS } from "@/lib/workforceMetadata";
import AgentTrainingPanel from "./AgentTrainingPanel";
import TaskDelegateModal from "./TaskDelegateModal";

export default function AgentDetailModal({ agent, agents, onClose, onToggle }) {
  const [tab, setTab] = useState("overview");
  const [showDelegate, setShowDelegate] = useState(false);
  const dept = DEPARTMENTS[agent.department] || DEPARTMENTS.general;
  const DeptIcon = dept.icon;
  const org = ORG_LEVELS[agent.org_level] || ORG_LEVELS.specialist;
  const autonomy = AUTONOMY_LEVELS[agent.autonomy_level || 1];
  const isActive = agent.active !== false;
  const successRate = agent.tasks_completed > 0 ? Math.round(((agent.tasks_completed - (agent.tasks_failed || 0)) / agent.tasks_completed) * 100) : null;
  const reportsTo = agents?.find(a => a.builtin_id === agent.reporting_to);
  const collaborators = (agent.collaborates_with || []).map(id => agents?.find(a => a.builtin_id === id)).filter(Boolean);

  const tabs = [
    { key: "overview", label: "Overview", icon: Bot },
    { key: "training", label: "Training", icon: Brain },
    { key: "kpis", label: "KPIs", icon: Target },
  ];

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 ${agent.headshot_url ? "" : "bg-gradient-to-br " + (agent.color || "from-primary to-purple-400") + " flex items-center justify-center"}`}>
              {agent.headshot_url ? <img src={agent.headshot_url} alt={agent.name} className="w-full h-full object-cover" /> : <Bot className="w-6 h-6 text-white" />}
            </div>
            <div>
              <h2 className="text-lg font-syne font-bold">{agent.name}</h2>
              <p className="text-xs text-muted-foreground">{agent.job_title || agent.description}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => onToggle(agent)} className={`p-1.5 rounded-lg ${isActive ? "text-emerald-600 hover:bg-emerald-50" : "text-muted-foreground hover:bg-muted"}`} title={isActive ? "Disable" : "Enable"}>
              <Power className="w-4 h-4" />
            </button>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 px-5 pt-3 border-b border-border">
          {tabs.map(({ key, label, icon: Icon }) => (
            <button key={key} onClick={() => setTab(key)} className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 transition-colors ${tab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              <Icon className="w-3.5 h-3.5" /> {label}
            </button>
          ))}
        </div>

        <div className="p-5 overflow-y-auto">
          {tab === "overview" && (
            <div className="space-y-4">
              {agent.mission && (
                <div className="p-3 bg-primary/5 rounded-lg border border-primary/20">
                  <p className="text-xs font-semibold text-primary uppercase mb-1">Mission</p>
                  <p className="text-sm">{agent.mission}</p>
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <Badge label="Department" value={dept.label} icon={DeptIcon} bg={dept.bg} />
                <Badge label="Org Level" value={org.label} bg={org.bg} />
                <Badge label="Autonomy" value={`${autonomy.label} (L${agent.autonomy_level || 1})`} />
              </div>

              {agent.responsibilities && (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Responsibilities</p>
                  <p className="text-sm text-muted-foreground">{agent.responsibilities}</p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 bg-muted/50 rounded-lg">
                  <p className="text-xs text-muted-foreground uppercase mb-2 flex items-center gap-1"><TrendingUp className="w-3 h-3" /> Performance</p>
                  <div className="flex items-center gap-3 text-sm">
                    <span>✅ {agent.tasks_completed || 0} done</span>
                    <span>⚠️ {agent.tasks_failed || 0} failed</span>
                    {successRate !== null && <span className="text-primary font-bold">{successRate}%</span>}
                  </div>
                </div>
                <div className="p-3 bg-muted/50 rounded-lg">
                  <p className="text-xs text-muted-foreground uppercase mb-2 flex items-center gap-1"><Zap className="w-3 h-3" /> Connected Tools</p>
                  <div className="flex flex-wrap gap-1">
                    {(agent.connected_tools || []).length > 0 ? agent.connected_tools.map(t => <span key={t} className="text-[10px] px-1.5 py-0.5 bg-muted rounded-full">{t}</span>) : <span className="text-xs text-muted-foreground">None</span>}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                {reportsTo && <p className="text-xs text-muted-foreground">Reports to: <span className="text-foreground font-medium">{reportsTo.name}</span></p>}
                {collaborators.length > 0 && (
                  <p className="text-xs text-muted-foreground">Collaborates with: <span className="text-foreground font-medium">{collaborators.map(c => c.name).join(", ")}</span></p>
                )}
                {(agent.knowledge_areas || []).length > 0 && (
                  <div className="flex items-center gap-1 flex-wrap">
                    <span className="text-xs text-muted-foreground">Knowledge:</span>
                    {agent.knowledge_areas.map(k => <span key={k} className="text-[10px] px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">{k}</span>)}
                  </div>
                )}
              </div>

              <button onClick={() => setShowDelegate(true)} className="w-full flex items-center justify-center gap-2 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">
                <Zap className="w-4 h-4" /> Delegate Task to {agent.name}
              </button>
            </div>
          )}

          {tab === "training" && <AgentTrainingPanel agent={agent} onClose={onClose} />}

          {tab === "kpis" && (
            <div className="space-y-3">
              {(agent.kpis || []).length > 0 ? agent.kpis.map((kpi, i) => {
                const pct = kpi.target > 0 ? Math.min(100, Math.round(((kpi.current || 0) / kpi.target) * 100)) : 0;
                return (
                  <div key={i} className="p-3 bg-muted/50 rounded-lg">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-sm font-medium">{kpi.label}</p>
                      <p className="text-sm font-bold text-primary">{kpi.current || 0} / {kpi.target} {kpi.unit || ""}</p>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              }) : <p className="text-xs text-muted-foreground text-center py-4">No KPIs configured for this AI.</p>}
            </div>
          )}
        </div>
      </div>

      {showDelegate && <TaskDelegateModal agents={agents || []} preselectTo={agent.builtin_id} onClose={() => setShowDelegate(false)} onSaved={() => { setShowDelegate(false); onClose(); }} />}
    </div>
  );
}

function Badge({ label, value, icon: Icon, bg }) {
  return (
    <div className="p-2 bg-muted/50 rounded-lg text-center">
      <p className="text-[9px] text-muted-foreground uppercase">{label}</p>
      <div className="flex items-center justify-center gap-1 mt-0.5">
        {Icon && <Icon className={`w-3 h-3 ${bg?.split(" ")[1] || ""}`} />}
        <span className="text-xs font-medium">{value}</span>
      </div>
    </div>
  );
}