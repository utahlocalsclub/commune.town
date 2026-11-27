import { Bot, Power, Edit2, TrendingUp, CheckCircle, AlertTriangle, Eye, Zap, Crown } from "lucide-react";
import { DEPARTMENTS, AUTONOMY_LEVELS, ORG_LEVELS } from "@/lib/workforceMetadata";

export default function WorkforceCard({ agent, onEdit, onToggle, onDelegate, onView, userRole }) {
  const dept = DEPARTMENTS[agent.department] || DEPARTMENTS.general;
  const DeptIcon = dept.icon;
  const org = ORG_LEVELS[agent.org_level] || ORG_LEVELS.specialist;
  const autonomy = AUTONOMY_LEVELS[agent.autonomy_level || 1];
  const isActive = agent.active !== false;
  const canEdit = !agent.is_builtin || userRole === "admin";
  const successRate = agent.tasks_completed > 0
    ? Math.round(((agent.tasks_completed - (agent.tasks_failed || 0)) / agent.tasks_completed) * 100)
    : null;

  return (
    <div className={`border rounded-xl p-4 flex flex-col gap-3 transition-all hover:shadow-md ${isActive ? "border-primary/30 bg-card" : "border-border bg-muted/30 opacity-75"}`}>
      <div className="flex items-start gap-3">
        <div className={`w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 ${agent.headshot_url ? "" : "bg-gradient-to-br " + (agent.color || "from-primary to-purple-400") + " flex items-center justify-center"}`}>
          {agent.headshot_url ? (
            <img src={agent.headshot_url} alt={agent.name} className="w-full h-full object-cover" />
          ) : (
            <Bot className="w-6 h-6 text-white" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium truncate">{agent.name}</p>
          <p className="text-xs text-muted-foreground truncate">{agent.job_title || agent.description || "AI Employee"}</p>
        </div>
        {canEdit && (
          <button
            onClick={() => onToggle(agent)}
            className={`p-1.5 rounded-lg transition-colors ${isActive ? "text-emerald-600 hover:bg-emerald-50" : "text-muted-foreground hover:bg-muted"}`}
            title={isActive ? "Disable" : "Enable"}
          >
            <Power className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap">
        {(agent.builtin_id || agent.id) === "naomi" && (
          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-primary text-white flex items-center gap-1" title="The official AI of Commune.town — available to every user">
            <Crown className="w-2.5 h-2.5" /> Official Site AI
          </span>
        )}
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${dept.bg}`}>
          <DeptIcon className="w-2.5 h-2.5" /> {dept.label}
        </span>
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${org.bg}`}>{org.label}</span>
        {agent.is_builtin && (
          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-primary/10 text-primary">Built-in</span>
        )}
        {agent.is_master && (
          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" title="Every user gets this AI as their default — their edits stay personal">Standard default</span>
        )}
        {agent.away && (
          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" title="Anyone who tries to chat or call gets their away message and can leave a message">Away</span>
        )}
        {!agent.is_master && !agent.is_builtin && agent.builtin_id && (
          <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" title="Your personal version of a standard AI — only you see it. Edit → Reset to default goes back to the standard anytime.">Yours</span>
        )}
      </div>

      {/* Autonomy level dots */}
      <div className="flex items-center gap-1">
        <span className="text-[10px] text-muted-foreground mr-1">Autonomy</span>
        {[1, 2, 3, 4, 5].map(lvl => (
          <span key={lvl} className={`w-1.5 h-1.5 rounded-full ${(agent.autonomy_level || 1) >= lvl ? autonomy.color.replace("text-", "bg-") : "bg-muted"}`} />
        ))}
        <span className="text-[10px] text-muted-foreground ml-1">{autonomy.label}</span>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-0.5" title="Tasks completed">
          <CheckCircle className="w-3 h-3 text-emerald-500" /> {agent.tasks_completed || 0}
        </span>
        {agent.tasks_escalated > 0 && (
          <span className="flex items-center gap-0.5" title="Escalated">
            <AlertTriangle className="w-3 h-3 text-amber-500" /> {agent.tasks_escalated}
          </span>
        )}
        {successRate !== null && (
          <span className="flex items-center gap-0.5" title="Success rate">
            <TrendingUp className="w-3 h-3 text-blue-500" /> {successRate}%
          </span>
        )}
        {(agent.connected_tools || []).length > 0 && (
          <span className="text-[10px] bg-muted px-1.5 py-0.5 rounded-full">{agent.connected_tools.length} tools</span>
        )}
      </div>

      {agent.reporting_to && (
        <p className="text-[10px] text-muted-foreground">Reports to: {agent.reporting_to}</p>
      )}

      <div className="flex items-center gap-2 pt-2 border-t border-border">
        <button onClick={() => onView(agent)} className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium border border-border rounded-lg hover:bg-muted transition-colors">
          <Eye className="w-3.5 h-3.5" /> Details
        </button>
        {isActive && (
          <button onClick={() => onDelegate(agent)} className="flex items-center justify-center gap-1.5 py-2 text-xs font-medium bg-primary/10 text-primary border border-primary/30 rounded-lg hover:bg-primary/20 transition-colors" title="Delegate task">
            <Zap className="w-3.5 h-3.5" />
          </button>
        )}
        {canEdit && (
          <button onClick={() => onEdit(agent)} className="flex items-center justify-center gap-1.5 py-2 text-xs font-medium border border-border rounded-lg hover:bg-muted transition-colors" title="Edit">
            <Edit2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}