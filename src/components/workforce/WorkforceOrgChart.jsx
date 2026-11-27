import { useMemo } from "react";
import { Bot, ChevronDown, ChevronRight } from "lucide-react";
import { DEPARTMENTS, ORG_LEVELS } from "@/lib/workforceMetadata";

export default function WorkforceOrgChart({ agents }) {
  const tree = useMemo(() => {
    // Build a tree: agents with no reporting_to are roots, others are children
    const byReporting = {};
    const roots = [];
    agents.forEach(a => {
      if (!a.reporting_to) {
        roots.push(a);
      } else {
        if (!byReporting[a.reporting_to]) byReporting[a.reporting_to] = [];
        byReporting[a.reporting_to].push(a);
      }
    });
    // User/Naomi as ultimate root if not already
    const naomi = agents.find(a => a.builtin_id === "naomi");
    if (naomi && !roots.find(r => r.builtin_id === "naomi")) {
      roots.unshift(naomi);
    }
    return { roots, byReporting };
  }, [agents]);

  const renderNode = (agent, level = 0) => {
    const children = tree.byReporting[agent.builtin_id] || [];
    const dept = DEPARTMENTS[agent.department] || DEPARTMENTS.general;
    const isActive = agent.active !== false;
    return (
      <div key={agent.builtin_id || agent.id} className="relative" style={{ paddingLeft: level > 0 ? 24 : 0 }}>
        {level > 0 && (
          <div className="absolute left-0 top-0 bottom-0 w-px bg-border" />
        )}
        <div className={`flex items-center gap-2 py-1.5 ${level > 0 ? "ml-2" : ""}`}>
          <div className={`w-7 h-7 rounded-lg overflow-hidden flex-shrink-0 ${agent.headshot_url ? "" : "bg-gradient-to-br " + (agent.color || "from-primary to-purple-400") + " flex items-center justify-center"} ${isActive ? "" : "opacity-40 grayscale"}`}>
            {agent.headshot_url ? <img src={agent.headshot_url} alt="" className="w-full h-full object-cover" /> : <Bot className="w-3.5 h-3.5 text-white" />}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <span className={`text-xs font-medium truncate ${isActive ? "" : "text-muted-foreground"}`}>{agent.name}</span>
              {children.length > 0 && <ChevronDown className="w-3 h-3 text-muted-foreground" />}
            </div>
            <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${dept.bg}`}>{dept.label}</span>
          </div>
          {!isActive && <span className="text-[9px] text-muted-foreground italic">off</span>}
        </div>
        {children.length > 0 && (
          <div className="ml-3 border-l border-border pl-2">
            {children.map(child => renderNode(child, level + 1))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="bg-card rounded-2xl border border-border p-4">
      <h3 className="text-sm font-bold mb-3 flex items-center gap-1.5">
        <ChevronRight className="w-4 h-4 text-primary" /> Organization Chart
      </h3>
      <div className="space-y-0.5 max-h-[500px] overflow-y-auto">
        {tree.roots.map(root => renderNode(root))}
      </div>
    </div>
  );
}