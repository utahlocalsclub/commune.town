import { Loader2, Bot, FileText, MessageCircle, Power, Trash2, Edit2 } from "lucide-react";

const BUILTIN_AGENTS = [
  { id: "naomi", name: "Naomi", description: "Onboarding & Tutorials", is_builtin: true, color: "from-pink-400 to-purple-400", access_level: "all_members", in_hub: true, active: true, permissions: ["website_access", "read_files"] },
  { id: "jarvis", name: "Jarvis", description: "Admin Operations", is_builtin: true, color: "from-blue-400 to-cyan-400", access_level: "admins_only", in_hub: true, active: true, permissions: ["website_access", "read_files", "send_messages", "write_emails", "start_automations", "create_content", "manage_calendar", "access_crm"] },
];

export default function AgentGrid({ agents, loading, onEdit, onNew, onReload, userEmail, userRole }) {
  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  // Merge built-in agents with any custom override (so Naomi/Jarvis edits show up)
  const mergedBuiltins = BUILTIN_AGENTS.map(b => {
    const override = agents.find(a => a.builtin_id === b.id);
    return { ...b, ...(override || {}), is_builtin: true, builtin_id: b.id, id: override ? override.id : b.id };
  });
  const customOnly = agents.filter(a => !a.builtin_id);
  const allAgents = [...mergedBuiltins, ...customOnly];

  return (
    <div className="bg-card rounded-2xl border border-border p-6">
      <div className="flex items-center gap-2 mb-1">
        <Bot className="w-5 h-5 text-primary" />
        <h2 className="text-lg font-syne font-bold">AI Agents</h2>
      </div>
      <p className="text-sm text-muted-foreground mb-6">Create, train, and manage your AI agents. Each agent can be given a personality, 9:16 profile media, and training files.</p>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {allAgents.map(agent => (
          <AgentCard key={agent.builtin_id || agent.id || agent._id} agent={agent} onEdit={() => onEdit(agent)} onReload={onReload} userRole={userRole} />
        ))}
      </div>

      {allAgents.length === 0 && (
        <div className="text-center py-12">
          <Bot className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
          <p className="text-muted-foreground mb-4">No AI agents yet</p>
          <button onClick={onNew} className="inline-flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-primary/90">
            Create your first agent
          </button>
        </div>
      )}
    </div>
  );
}

function AgentCard({ agent, onEdit, onReload, userRole }) {
  const isBuiltin = agent.is_builtin;
  const canEdit = !isBuiltin || userRole === "admin"; // admins can edit built-in agents (Naomi, Jarvis)
  const accessLabel = agent.access_level === "admins_only" ? "Admins Only" : "All Members";
  const accessColor = agent.access_level === "admins_only" ? "bg-rose-100 text-rose-600" : "bg-emerald-100 text-emerald-700";
  const isActive = agent.active !== false;
  const fileCount = (agent.training_file_urls || []).length + (agent.shared_file_urls || []).length;
  const mediaCount = (agent.profile_media || []).length;

  const handleToggle = async () => {
    if (isBuiltin) return;
    try {
      const { base44 } = await import("@/api/base44Client");
      await base44.entities.CustomAgent.update(agent.id, { active: !agent.active });
      onReload();
    } catch (err) { console.error(err); }
  };

  const handleDelete = async () => {
    if (isBuiltin || !confirm("Delete " + agent.name + "?")) return;
    try {
      const { base44 } = await import("@/api/base44Client");
      await base44.entities.CustomAgent.delete(agent.id);
      onReload();
    } catch (err) { console.error(err); }
  };

  const statusText = isActive ? "text-emerald-600" : "text-muted-foreground";

  return (
    <div className="border border-border rounded-xl p-4 flex flex-col gap-3 hover:shadow-md transition-shadow">
      <div className="flex items-center gap-3">
        <div className={"w-12 h-12 rounded-xl overflow-hidden flex-shrink-0 " + (agent.headshot_url ? "" : "bg-gradient-to-br " + (agent.color || "from-primary to-purple-400") + " flex items-center justify-center")}>
          {agent.headshot_url ? (
            <img src={agent.headshot_url} alt={agent.name} className="w-full h-full object-cover" />
          ) : (
            <Bot className="w-6 h-6 text-white" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-medium truncate">{agent.name}</p>
          <p className="text-xs text-muted-foreground truncate">{agent.description || "Custom agent"}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <span className={"flex items-center gap-1 text-xs font-medium " + statusText}>
          <Power className="w-3 h-3" />
          {isActive ? "Active" : "Inactive"}
        </span>
        <span className={"text-xs px-2 py-0.5 rounded-full font-medium " + accessColor}>
          {accessLabel}
        </span>
      </div>

      <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
        {agent.in_hub !== false && (
          <span className="flex items-center gap-1"><MessageCircle className="w-3 h-3" /> Hub</span>
        )}
        {mediaCount > 0 && (
          <span className="flex items-center gap-1" title="9:16 profile media">{mediaCount} media</span>
        )}
        {fileCount > 0 && (
          <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> {fileCount}</span>
        )}
      </div>

      <div className="flex items-center gap-2 pt-2 border-t border-border">
        {canEdit && (
          <button onClick={onEdit} className="flex-1 flex items-center justify-center gap-1.5 py-2 text-xs font-medium border border-border rounded-lg hover:bg-muted transition-colors">
            <Edit2 className="w-3.5 h-3.5" /> Edit
          </button>
        )}
        {!isBuiltin && (
          <button onClick={handleToggle} className={"p-2 rounded-lg " + (isActive ? "text-emerald-600 hover:bg-emerald-50" : "text-muted-foreground hover:bg-muted")}>
            <Power className="w-3.5 h-3.5" />
          </button>
        )}
        {!isBuiltin && (
          <button onClick={handleDelete} className="p-2 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}