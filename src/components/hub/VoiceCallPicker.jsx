import { useEffect, useRef, useState } from "react";
import { Phone, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { resolveActiveAgents } from "@/lib/activeAgents";
import { useAuth } from "@/lib/AuthContext";
import AgentAvatar from "./AgentAvatar";

/**
 * VoiceCallPicker — a phone-styled button for the Communication Hub header.
 * Click it to pick an AI to TALK to (Naomi is the default/first), and the
 * floating phone opens straight into a live voice session with that AI —
 * independent of the hub, so the user can close every hub and keep talking.
 */
export default function VoiceCallPicker() {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState([]);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    base44.entities.CustomAgent.list("-updated_date", 100).then(l => setCustom(l || [])).catch(() => {});
  }, [open]);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const { user } = useAuth();
  const isSuperAdmin = user?.role === "admin" || user?.role === "super_admin" || user?.email?.toLowerCase() === "owner@example.com";
  // Only AIs that are turned ON — the exact same list and rules as the hub
  // chat and the floating phone, including plan/team locks.
  const agents = resolveActiveAgents(custom, {
    includeBuiltin: a => a.id !== "jarvis" || isSuperAdmin,
    userId: user?.id,
    userPlan: user?.plan,
    userTeamId: user?.team_id,
    isAdmin: isSuperAdmin,
  });

  const pick = (id) => {
    window.dispatchEvent(new CustomEvent("open-floating-chat", { detail: { agentId: id, voice: true } }));
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} title="Live voice chat — pick an AI (Naomi is the default)"
        className="w-8 h-8 rounded-lg bg-red-500 hover:bg-red-600 flex items-center justify-center transition-colors">
        <Phone className="w-4 h-4 text-white" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-56 bg-card border border-border rounded-xl shadow-2xl z-50 max-h-72 overflow-y-auto py-1">
          <p className="px-3 pt-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Talk to</p>
          {agents.map(a => (
            <button key={a.id} onClick={() => pick(a.id)}
              className={`w-full flex items-center gap-2 px-2.5 py-2 text-left hover:bg-muted ${a.id === "naomi" ? "bg-primary/5" : ""}`}>
              <AgentAvatar agent={a} className="w-7 h-7 rounded-full overflow-hidden flex-shrink-0" iconSize="w-3.5 h-3.5" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium truncate">{a.name}</p>
                <p className="text-[9px] text-muted-foreground truncate">{a.role || ""}</p>
              </div>
              {a.id === "naomi" && <span className="text-[9px] font-bold text-primary flex-shrink-0">DEFAULT</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}