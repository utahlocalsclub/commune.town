import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { History, Search, Mic, Users, ArrowRight, CheckCircle2, XCircle } from "lucide-react";

/**
 * VoiceLogTab — the voice-command log. Every command spoken to Naomi (or any
 * AI) on a voice call is recorded here with exactly what each AI heard, what
 * they answered, and which app actions they took — so misunderstandings are
 * easy to spot.
 */
export default function VoiceLogTab() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [agentFilter, setAgentFilter] = useState("");
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    base44.entities.VoiceCommandLog.list("-created_date", 200)
      .then(setLogs)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const agents = [...new Set(logs.map(l => l.agent_name).filter(Boolean))];
  const filtered = logs.filter(l =>
    (!agentFilter || l.agent_name === agentFilter) &&
    (!q.trim() || ((l.command || "") + " " + (l.response_summary || "")).toLowerCase().includes(q.trim().toLowerCase()))
  );

  const fmtTime = (t) => {
    try {
      const d = new Date(t);
      return d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    } catch { return t || ""; }
  };

  // Show the directive's action (and a friendly label) for each chip.
  const directiveLabel = (d) => {
    try {
      const obj = JSON.parse(d);
      const map = { navigate: "Opened page", open_contact: "Opened contact", call: "Started call", open_hub: "Opened hub", close_hub: "Closed hub", compose_email: "Drafted email", switch_agent: "Switched AI", add_agent: "Added AI to call", remove_agent: "Removed AI from call" };
      return { label: map[obj?.action] || obj?.action || d, detail: obj?.path || obj?.phone || obj?.agent || obj?.tab || "" };
    } catch { return { label: d, detail: "" }; }
  };

  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-primary/5 to-purple-500/5 rounded-2xl p-5 border border-primary/20">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-primary" />
          <h3 className="font-syne font-bold">Voice Command Log</h3>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          Every command you speak to an AI on a voice call is recorded here — what you said, what each AI answered, and the actions they took. Scan it to catch any misunderstandings.
        </p>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-44">
          <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search commands and replies…" className="w-full pl-8 pr-3 py-2 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        <select value={agentFilter} onChange={e => setAgentFilter(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30">
          <option value="">All AIs</option>
          {agents.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      {/* Log list */}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground italic py-6 text-center">No voice commands recorded yet — they appear here the moment you talk to an AI on a voice call.</p>
      ) : (
        <div className="space-y-2">
          {filtered.map(l => (
            <div key={l.id} className="bg-card border border-border rounded-xl p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center"><Mic className="w-3.5 h-3.5" /></span>
                  <p className="text-sm font-medium break-words">{l.command}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className={`flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${l.status === "completed" ? "bg-emerald-500/10 text-emerald-600" : "bg-destructive/10 text-destructive"}`}>
                    {l.status === "completed" ? <CheckCircle2 className="w-2.5 h-2.5" /> : <XCircle className="w-2.5 h-2.5" />}
                    {l.status === "completed" ? "OK" : "FAILED"}
                  </span>
                  <span className="text-[10px] text-muted-foreground whitespace-nowrap">{fmtTime(l.created_date)}</span>
                </div>
              </div>
              {l.agent_name && (
                <div className="flex items-center gap-2 flex-wrap text-[10px] text-muted-foreground">
                  <span className="px-1.5 py-0.5 bg-muted rounded-full font-medium">{l.agent_name}</span>
                  {(l.joined_agents || []).map(a => (
                    <span key={a} className="flex items-center gap-0.5 px-1.5 py-0.5 bg-primary/10 text-primary rounded-full"><Users className="w-2.5 h-2.5" /> {a}</span>
                  ))}
                </div>
              )}
              {l.response_summary && (
                <p className={`text-xs text-muted-foreground leading-relaxed ${expanded === l.id ? "" : "line-clamp-2"}`} onClick={() => setExpanded(expanded === l.id ? null : l.id)}>
                  {l.response_summary}
                </p>
              )}
              {(l.directives || []).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {l.directives.map((d, i) => {
                    const { label, detail } = directiveLabel(d);
                    return (
                      <span key={i} className="flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">
                        <ArrowRight className="w-2.5 h-2.5" /> {label}{detail ? `: ${detail}` : ""}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}