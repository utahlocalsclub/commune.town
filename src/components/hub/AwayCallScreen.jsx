import { X, Send } from "lucide-react";
import AgentAvatar from "./AgentAvatar";

/**
 * AwayCallScreen — calling an AI that's away. Their away message (video or
 * audio) plays, the away text shows, and the caller can leave a message for
 * when they're back — like an employee's voicemail.
 */
export default function AwayCallScreen({ agent, value, onChange, onSend, onEnd, onVideo, messageLeft }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-6 overflow-y-auto py-3">
      <AgentAvatar agent={agent} className="w-24 h-24 rounded-full mb-3 ring-2 ring-amber-400/60 overflow-hidden" iconSize="w-10 h-10" />
      <p className={`text-base font-semibold ${onVideo ? "text-white" : ""}`}>{agent.name} is away</p>
      <p className={`text-xs mt-1.5 max-w-[260px] ${onVideo ? "text-white/80" : "text-muted-foreground"}`}>
        {agent.away_message || "They'll get back to you as soon as they can."}
      </p>
      <p className={`text-[11px] mt-3 max-w-[260px] ${onVideo ? "text-white/60" : "text-muted-foreground"}`}>
        Say or type your message — they'll get it the moment they're back.
      </p>
      <form onSubmit={(e) => { e.preventDefault(); onSend(); }} className="mt-4 w-full max-w-[260px] flex items-center gap-1.5">
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="Leave a message…"
          className={`flex-1 min-w-0 px-3 py-2 rounded-full text-sm border focus:outline-none focus:ring-2 focus:ring-primary/40 ${onVideo ? "bg-black/50 border-white/20 text-white placeholder:text-white/40" : "bg-card border-border"}`} />
        <button type="submit" disabled={!value.trim()} className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center disabled:opacity-40 flex-shrink-0">
          <Send className="w-4 h-4" />
        </button>
      </form>
      {messageLeft && (
        <p className={`text-[11px] font-medium mt-3 px-3 py-1.5 rounded-full ${onVideo ? "bg-white/15 text-white" : "bg-emerald-500/10 text-emerald-600"}`}>
          Message left — they'll get back to you as soon as they can.
        </p>
      )}
      <button onClick={onEnd} className="mt-5 flex items-center gap-2 px-5 py-2.5 rounded-full bg-destructive text-white text-sm font-medium hover:bg-destructive/90">
        <X className="w-4 h-4" /> Done
      </button>
    </div>
  );
}