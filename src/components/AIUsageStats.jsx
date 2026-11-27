import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Sparkles, Image as ImageIcon, Video, Volume2, FileSearch, MessageSquare, Bot } from "lucide-react";

const TYPE_META = {
  chat: { label: "Chats", icon: MessageSquare, color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/30" },
  image: { label: "Images", icon: ImageIcon, color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/30" },
  video: { label: "Videos", icon: Video, color: "text-pink-500", bg: "bg-pink-50 dark:bg-pink-950/30" },
  speech: { label: "Speech", icon: Volume2, color: "text-amber-500", bg: "bg-amber-50 dark:bg-amber-950/30" },
  extract: { label: "Extracts", icon: FileSearch, color: "text-emerald-500", bg: "bg-emerald-50 dark:bg-emerald-950/30" },
};

/**
 * AI usage statistics. In normal mode shows the current user's own AI
 * interactions; in adminMode shows every user (RLS grants admins all reads)
 * with a per-user breakdown.
 */
export default function AIUsageStats({ adminMode = false }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    base44.entities.AIInteraction.list("-created_date", adminMode ? 1000 : 500)
      .then(r => setItems(r || []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [adminMode]);

  const byType = {};
  const byAgent = {};
  const byUser = {};
  let mediaCount = 0;
  items.forEach(i => {
    const t = i.interaction_type || "chat";
    byType[t] = (byType[t] || 0) + 1;
    const a = i.agent_name || i.agent_id || "Unknown";
    byAgent[a] = (byAgent[a] || 0) + 1;
    if (adminMode) { const u = i.user_email || "—"; byUser[u] = (byUser[u] || 0) + 1; }
    if ((i.media_urls || []).length) mediaCount += i.media_urls.length;
  });

  const types = Object.keys(TYPE_META);
  const agents = Object.entries(byAgent).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const users = Object.entries(byUser).sort((a, b) => b[1] - a[1]).slice(0, 12);

  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
      <h2 className="font-syne font-bold text-lg mb-1 flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-primary" /> AI Usage
        {adminMode && <span className="text-xs font-normal text-muted-foreground">(all users)</span>}
      </h2>
      <p className="text-xs text-muted-foreground mb-5">Everything you and your AI workforce do — chats, generated media, and file work — is recorded here.</p>

      {loading ? (
        <div className="space-y-3">{[1, 2].map(i => <div key={i} className="h-12 bg-muted rounded-xl animate-pulse" />)}</div>
      ) : items.length === 0 ? (
        <p className="text-muted-foreground text-sm">No AI activity recorded yet. Start a chat or generate media and it'll show up here automatically.</p>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {types.map(t => {
              const m = TYPE_META[t];
              return (
                <div key={t} className={`rounded-xl p-3 ${m.bg}`}>
                  <m.icon className={`w-5 h-5 ${m.color} mb-2`} />
                  <p className="text-2xl font-syne font-bold">{byType[t] || 0}</p>
                  <p className="text-xs text-muted-foreground">{m.label}</p>
                </div>
              );
            })}
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">By Agent</p>
              <div className="space-y-1.5">
                {agents.map(([name, count]) => (
                  <div key={name} className="flex items-center gap-2">
                    <Bot className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                    <span className="text-xs truncate flex-1">{name}</span>
                    <span className="text-xs font-semibold">{count}</span>
                  </div>
                ))}
              </div>
            </div>
            {adminMode && users.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">By User</p>
                <div className="space-y-1.5">
                  {users.map(([email, count]) => (
                    <div key={email} className="flex items-center gap-2">
                      <span className="text-xs truncate flex-1">{email}</span>
                      <span className="text-xs font-semibold">{count}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Recent Activity</p>
            <div className="space-y-1 max-h-56 overflow-y-auto">
              {items.slice(0, 15).map(i => {
                const m = TYPE_META[i.interaction_type] || TYPE_META.chat;
                return (
                  <div key={i.id} className="flex items-center gap-2 text-xs py-1">
                    <m.icon className={`w-3 h-3 ${m.color} flex-shrink-0`} />
                    <span className="font-medium flex-shrink-0 max-w-[120px] truncate">{i.agent_name || i.agent_id}</span>
                    <span className="text-muted-foreground truncate flex-1">{i.content_summary || "—"}</span>
                    {adminMode && <span className="text-muted-foreground/70 truncate max-w-[140px] hidden sm:inline">{i.user_email}</span>}
                    <span className="text-muted-foreground/60 flex-shrink-0">{i.created_date ? new Date(i.created_date).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : ""}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}