import { Phone, MessageSquare, Mail } from "lucide-react";
import AgentAvatar from "./AgentAvatar";

/**
 * PhoneAIsView — the phone's AI "contact list": every active AI as a contact
 * card, with one-tap Chat and Call buttons, like a real phone's contacts app.
 */
export default function PhoneAIsView({ agents = [], activeId, onChat, onCall }) {
  return (
    <div className="h-full flex flex-col bg-background">
      <div className="px-3 py-2 border-b border-border flex-shrink-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Your AIs</p>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
        {agents.map(a => (
          <div key={a.id} className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl border ${a.id === activeId ? "border-primary/40 bg-primary/5" : "border-border bg-card"}`}>
            <AgentAvatar agent={a} className="w-9 h-9 rounded-full overflow-hidden flex-shrink-0" iconSize="w-5 h-5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate flex items-center gap-1.5">
                {a.name}
                {a.away && <span className="text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">Away</span>}
              </p>
              <p className="text-[10px] text-muted-foreground truncate">{a.job_title || a.role || "AI employee"}</p>
            </div>
            <button onClick={() => onChat?.(a.id)} title={`Chat with ${a.name}`} className="p-2 rounded-full bg-gray-200 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-700 flex-shrink-0">
              <MessageSquare className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onCall?.(a.id)} title={`Call ${a.name}`} className="p-2 rounded-full bg-primary text-white hover:bg-primary/90 flex-shrink-0">
              <Phone className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
        {agents.length === 0 && <p className="text-xs text-muted-foreground italic p-3 text-center">No AIs available yet.</p>}
      </div>
    </div>
  );
}