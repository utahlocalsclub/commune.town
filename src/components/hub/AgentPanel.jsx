import { Sparkles, ExternalLink, HelpCircle, ChevronDown, Video, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/lib/AuthContext";
import AIHelpModal from "./AIHelpModal";
import { useAgentToggles } from "@/lib/agentToggles";
import AgentAvatar from "./AgentAvatar";
import { BUILTIN_AGENTS, resolveActiveAgents } from "@/lib/activeAgents";

export { BUILTIN_AGENTS };

function mediaForAgent(agent, customAgents, userId) {
  // Merge a built-in agent with its custom override (which holds profile_media / headshot).
  // MY override wins; otherwise the platform-standard master — never another
  // user's personal copy.
  if (!agent) return null;
  if (agent.is_builtin || ["naomi", "jarvis"].includes(agent.id)) {
    const l = customAgents || [];
    const override = l.find(a => a.builtin_id === agent.id && a.created_by_id === userId)
      || l.find(a => a.builtin_id === agent.id && a.is_master)
      || l.find(a => a.builtin_id === agent.id && a.is_builtin);
    return { ...agent, ...(override || {}), is_builtin: true, builtin_id: agent.id };
  }
  return agent;
}

export default function AgentPanel({ customAgents, activeAgent, onSelect, open }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [showHelp, setShowHelp] = useState(false);
  const [showSwitcher, setShowSwitcher] = useState(false);
  const [mediaIdx, setMediaIdx] = useState(0);

  const isSuperAdmin = user?.role === "admin" || user?.role === "super_admin" || user?.email?.toLowerCase() === "owner@example.com";
  // Only AIs that are turned ON (and in the hub) — the same shared list the
  // bottom hub and the floating phone use, including plan/team locks.
  const allAgents = resolveActiveAgents(customAgents, {
    includeBuiltin: a => a.id !== "jarvis" || isSuperAdmin,
    userId: user?.id,
    userPlan: user?.plan,
    userTeamId: user?.team_id,
    isAdmin: isSuperAdmin,
  });

  const displayAgent = mediaForAgent(activeAgent, customAgents, user?.id);
  const mediaList = displayAgent?.profile_media || [];

  // Pick a random profile media each time the Hub opens or the agent changes
  useEffect(() => {
    if (mediaList.length) setMediaIdx(Math.floor(Math.random() * mediaList.length));
  }, [displayAgent?.id, mediaList.length, open]);

  const current = mediaList[mediaIdx] || mediaList[0];
  const isVid = current && (current.type === "video" || current.type === "gif");
  const gradient = displayAgent?.color || "from-pink-400 to-purple-400";
  const photo = displayAgent?.headshot_url;
  const [toggles, setToggle] = useAgentToggles(displayAgent?.id);

  return (
    <>
      <div className="w-48 flex-shrink-0 border-r border-border hidden md:flex flex-col bg-muted/30 relative">
        {/* Agent menu button — replaces the old "Manage Agents" title row */}
        <div className="px-2 py-2 border-b border-border">
          <button onClick={() => setShowSwitcher(s => !s)} className="w-full flex items-center justify-between gap-1 px-2 py-2 rounded-lg text-xs font-medium border border-border hover:bg-muted bg-card">
            <span className="flex items-center gap-1.5 min-w-0">
              <span className="truncate">{displayAgent?.name || "Agents"}</span>
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          </button>
        </div>

        {/* 9:16 vertical profile media — random per session */}
        <div className="flex flex-col items-center p-3 overflow-y-auto">
          <div className="w-full rounded-2xl overflow-hidden border border-border shadow-lg flex-shrink-0" style={{ aspectRatio: "9 / 16" }}>
            {current ? (
              isVid ? (
                <video src={current.url} className="w-full h-full object-cover" autoPlay loop muted playsInline key={current.url + mediaIdx} />
              ) : (
                <img src={current.url} alt={displayAgent?.name} className="w-full h-full object-cover" key={current.url + mediaIdx} />
              )
            ) : photo ? (
              <img src={photo} alt={displayAgent?.name} className="w-full h-full object-cover" />
            ) : (
            <div className="w-full h-full flex items-center justify-center bg-muted"><span className="text-4xl font-bold text-muted-foreground">{(displayAgent?.name || "A").charAt(0)}</span></div>
            )}
          </div>
          <p className="text-sm font-semibold mt-2 text-center">{displayAgent?.name}</p>
          <p className="text-[10px] text-muted-foreground text-center leading-tight mt-0.5 px-1">{displayAgent?.role || displayAgent?.description}</p>
          <button onClick={() => setShowHelp(true)} className="text-[10px] text-primary hover:underline mt-1.5 flex items-center gap-1"><HelpCircle className="w-3 h-3" /> What does each AI do?</button>
          <div className="mt-3 w-full space-y-1">
            <p className="text-[10px] font-semibold text-muted-foreground uppercase">AI Settings</p>
            {[["saveChat", "Save chats"], ["learn", "Learn from chats"], ["autoRoute", "Auto-route"]].map(([k, label]) => (
              <label key={k} className="flex items-center justify-between text-[11px] cursor-pointer px-1 py-0.5 hover:bg-muted/50 rounded">
                <span>{label}</span>
                <input type="checkbox" checked={!!toggles[k]} onChange={() => setToggle(k, !toggles[k])} className="w-3.5 h-3.5" />
              </label>
            ))}
          </div>
        </div>

        {/* Agent switcher dropdown — all agents + Manage Agents link */}
        {showSwitcher && (
          <>
            <div className="fixed inset-0 z-20" onClick={() => setShowSwitcher(false)} />
            <div className="absolute top-12 left-2 right-2 bg-card border border-border rounded-xl shadow-2xl z-30 max-h-72 overflow-y-auto">
              {allAgents.map(a => {
                const merged = mediaForAgent(a, customAgents);
                return (
                  <button key={a.id} onClick={() => { onSelect(a); setShowSwitcher(false); }} className={"w-full flex items-center gap-2 px-2 py-2 text-left text-sm " + (activeAgent?.id === a.id ? "bg-primary/10" : "hover:bg-muted")}>
                    <AgentAvatar agent={merged} className="w-7 h-7 rounded overflow-hidden flex-shrink-0" iconSize="w-3 h-3" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium truncate">{a.name}</p>
                      <p className="text-[9px] text-muted-foreground truncate">{a.role}</p>
                    </div>
                    {activeAgent?.id === a.id && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
                  </button>
                );
              })}
              <button onClick={() => { navigate("/ai"); setShowSwitcher(false); }} className="w-full flex items-center gap-2 px-2 py-2.5 text-left text-sm border-t border-border hover:bg-muted text-primary">
                <ExternalLink className="w-3.5 h-3.5" /> Manage Agents
              </button>
            </div>
          </>
        )}
      </div>
      {showHelp && <AIHelpModal onClose={() => setShowHelp(false)} />}
    </>
  );
}