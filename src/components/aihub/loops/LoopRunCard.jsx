import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Check, X, ThumbsUp, ThumbsDown, Loader2, ChevronDown, ListTodo, Lightbulb } from "lucide-react";

const STATUS = {
  pending_approval: ["Needs approval", "bg-amber-100 text-amber-700"],
  approved: ["Approved", "bg-green-100 text-green-700"],
  rejected: ["Rejected", "bg-red-100 text-red-700"],
  auto_applied: ["Applied automatically", "bg-purple-100 text-purple-700"],
  failed: ["Failed", "bg-red-100 text-red-700"],
};

export default function LoopRunCard({ run, onDone }) {
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(null);
  const [open, setOpen] = useState(run.status === "pending_approval");
  const [label, cls] = STATUS[run.status] || [run.status, "bg-muted"];

  const decide = async (decision) => {
    setBusy(decision);
    try { await base44.functions.invoke("aiLoops", { action: "decide", runId: run.id, decision, feedback }); onDone(); }
    finally { setBusy(null); }
  };

  return (
    <div className="bg-card border border-border rounded-xl p-3 space-y-2">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between gap-2 text-left">
        <div className="min-w-0">
          <p className="text-sm font-semibold truncate">{run.loop_name} <span className="text-[11px] font-normal text-muted-foreground">· {new Date(run.created_date).toLocaleString()}</span></p>
          <p className="text-xs text-muted-foreground line-clamp-2">{run.summary}</p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${cls}`}>{label}</span>
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </button>
      {open && (
        <div className="space-y-2 text-xs">
          {(run.chain_outputs || []).length > 1 && (
            <div className="space-y-1">
              {run.chain_outputs.slice(0, -1).map((o, i) => (
                <div key={i} className="bg-muted/40 rounded-lg p-2"><b>{o.agent_name}</b>{o.role ? ` — ${o.role}` : ""}<p className="text-muted-foreground whitespace-pre-wrap mt-0.5">{o.output}</p></div>
              ))}
            </div>
          )}
          {(run.proposed_actions || []).map((a, i) => (
            <div key={i} className="flex gap-2 border border-border rounded-lg p-2">
              {a.type === "task" ? <ListTodo className="w-4 h-4 text-primary flex-shrink-0" /> : <Lightbulb className="w-4 h-4 text-amber-500 flex-shrink-0" />}
              <div><p className="font-medium">{a.title} {a.type === "task" && <span className="text-muted-foreground font-normal">· {a.priority} · due in {a.due_in_days}d</span>}</p><p className="text-muted-foreground">{a.details}</p></div>
            </div>
          ))}
          {run.lesson && <p className="text-muted-foreground italic">Learned: {run.lesson}</p>}
          {run.feedback && <p className="text-muted-foreground">Your note: {run.feedback}</p>}
          {(run.status === "pending_approval" || (run.status === "auto_applied" && !run.rating)) && (
            <div className="space-y-1.5 pt-1">
              <input value={feedback} onChange={e => setFeedback(e.target.value)} placeholder="Optional note — the loop learns from it" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
              <div className="flex gap-1.5">
                {run.status === "pending_approval" ? (
                  <>
                    <button onClick={() => decide("approve")} disabled={!!busy} className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg font-medium disabled:opacity-50">{busy === "approve" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Approve & create tasks</button>
                    <button onClick={() => decide("reject")} disabled={!!busy} className="flex items-center gap-1 px-3 py-1.5 border border-border rounded-lg disabled:opacity-50"><X className="w-3.5 h-3.5" /> Reject</button>
                  </>
                ) : (
                  <>
                    <button onClick={() => decide("good")} disabled={!!busy} className="flex items-center gap-1 px-3 py-1.5 border border-border rounded-lg"><ThumbsUp className="w-3.5 h-3.5" /> Helpful</button>
                    <button onClick={() => decide("bad")} disabled={!!busy} className="flex items-center gap-1 px-3 py-1.5 border border-border rounded-lg"><ThumbsDown className="w-3.5 h-3.5" /> Not helpful</button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}