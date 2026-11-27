import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Bot, Mic, Brain, Loader2 } from "lucide-react";

/**
 * UserAIHistory — for one selected user in the Admin Panel: what the AIs
 * have learned about them (learning notes + communication style), their
 * recent voice commands, and their recent AI interactions.
 */
export default function UserAIHistory({ user }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) return;
    let active = true;
    setLoading(true);
    Promise.all([
      base44.entities.AIInteraction.filter({ created_by_id: user.id }, "-created_date", 8).catch(() => []),
      base44.entities.VoiceCommandLog.filter({ created_by_id: user.id }, "-created_date", 8).catch(() => []),
      base44.entities.UserAIData.filter({ user_email: user.email }, "-updated_date", 5).catch(() => []),
    ]).then(([interactions, voice, aiData]) => {
      if (active) { setData({ interactions: interactions || [], voice: voice || [], aiData: aiData || [] }); setLoading(false); }
    });
    return () => { active = false; };
  }, [user?.id, user?.email]);

  const learning = data?.aiData?.[0];

  return (
    <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
      <h3 className="font-semibold mb-3 flex items-center gap-2"><Bot className="w-4 h-4" /> AI Activity &amp; Learning</h3>
      {loading ? (
        <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : (
        <div className="space-y-4">
          <div>
            <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1.5 flex items-center gap-1"><Brain className="w-3 h-3" /> What the AIs have learned about them</p>
            {learning ? (
              <div className="space-y-1.5">
                {learning.communication_style && <p className="text-xs bg-primary/5 border border-primary/20 rounded-lg px-2.5 py-1.5">{learning.communication_style}</p>}
                {(learning.learning_notes || []).slice(-5).reverse().map((n, i) => (
                  <p key={i} className="text-xs bg-muted rounded-lg px-2.5 py-1.5"><span className="text-muted-foreground">{n.topic || "general"}:</span> {n.note || n.preference}</p>
                ))}
                <p className="text-[10px] text-muted-foreground">{learning.conversation_count || 0} conversations · {learning.messages_sent || 0} messages</p>
              </div>
            ) : <p className="text-sm text-muted-foreground">Nothing learned yet</p>}
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1.5 flex items-center gap-1"><Mic className="w-3 h-3" /> Recent voice commands</p>
            {(data?.voice || []).length === 0 ? <p className="text-sm text-muted-foreground">No voice commands yet</p> : (
              <div className="space-y-1">
                {data.voice.map(v => (
                  <div key={v.id} className="flex items-start justify-between gap-2 text-xs bg-muted rounded-lg px-2.5 py-1.5">
                    <p className="truncate flex-1">"{v.command}"</p>
                    <span className={`flex-shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${v.status === "completed" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-400" : "bg-red-100 text-red-700 dark:bg-red-950/30 dark:text-red-400"}`}>{v.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase text-muted-foreground mb-1.5 flex items-center gap-1"><Bot className="w-3 h-3" /> Recent AI interactions</p>
            {(data?.interactions || []).length === 0 ? <p className="text-sm text-muted-foreground">No AI interactions yet</p> : (
              <div className="space-y-1">
                {data.interactions.map(a => (
                  <div key={a.id} className="flex items-start justify-between gap-2 text-xs bg-muted rounded-lg px-2.5 py-1.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate">{a.content_summary || a.interaction_type}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{a.agent_name || a.agent_id}{a.scope ? ` · ${a.scope}` : ""}</p>
                    </div>
                    <span className="flex-shrink-0 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-primary/10 text-primary">{a.interaction_type}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}