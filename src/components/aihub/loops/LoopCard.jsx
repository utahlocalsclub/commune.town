import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Play, Pause, Pencil, Trash2, Loader2, ArrowRight, Brain } from "lucide-react";
import { scheduleLabel } from "@/lib/aiLoops";

export default function LoopCard({ loop, onEdit, onChanged }) {
  const [running, setRunning] = useState(false);
  const [showLearn, setShowLearn] = useState(false);

  const runNow = async () => {
    setRunning(true);
    try { await base44.functions.invoke("aiLoops", { action: "run", loopId: loop.id }); onChanged(); }
    finally { setRunning(false); }
  };
  const togglePause = async () => {
    await base44.entities.AILoop.update(loop.id, { status: loop.status === "active" ? "paused" : "active" });
    onChanged();
  };
  const remove = async () => {
    if (!confirm(`Delete loop "${loop.name}"?`)) return;
    await base44.entities.AILoop.delete(loop.id); onChanged();
  };
  const learnings = loop.learnings || [];

  return (
    <div className="bg-card border border-border rounded-xl p-4 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-sm">{loop.name}</p>
          <p className="text-xs text-muted-foreground line-clamp-2">{loop.goal}</p>
        </div>
        <div className="flex gap-1 flex-shrink-0">
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${loop.mode === "autonomous" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"}`}>{loop.mode === "autonomous" ? "Autonomous" : "Needs approval"}</span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${loop.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>{loop.status === "active" ? "Active" : "Paused"}</span>
        </div>
      </div>
      <div className="flex items-center gap-1 flex-wrap text-xs">
        {(loop.agent_chain || []).map((a, i) => (
          <span key={i} className="flex items-center gap-1">{i > 0 && <ArrowRight className="w-3 h-3 text-muted-foreground" />}<span className="px-1.5 py-0.5 bg-muted rounded">{a.agent_name}</span></span>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {scheduleLabel(loop)}{loop.next_run_at && loop.status === "active" && loop.schedule !== "manual" ? ` · next ${new Date(loop.next_run_at).toLocaleString()}` : ""} · {loop.runs_count || 0} runs · {loop.approved_count || 0} approved · {loop.rejected_count || 0} rejected
      </p>
      <button onClick={() => setShowLearn(s => !s)} className="text-[11px] text-primary flex items-center gap-1"><Brain className="w-3 h-3" /> {learnings.length} things learned</button>
      {showLearn && (
        <ul className="text-[11px] text-muted-foreground space-y-0.5 max-h-32 overflow-y-auto border-l-2 border-border pl-2">
          {learnings.slice().reverse().map((l, i) => <li key={i}>• {l.text}</li>)}
          {learnings.length === 0 && <li>Nothing yet — it learns after each run and from your approvals.</li>}
        </ul>
      )}
      <div className="flex gap-1.5 pt-1">
        <button onClick={runNow} disabled={running} className="flex items-center gap-1 px-2.5 py-1.5 bg-primary text-primary-foreground rounded-lg text-xs font-medium disabled:opacity-50">
          {running ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} {running ? "Running…" : "Run now"}
        </button>
        <button onClick={togglePause} className="flex items-center gap-1 px-2.5 py-1.5 border border-border rounded-lg text-xs hover:bg-muted">{loop.status === "active" ? <><Pause className="w-3.5 h-3.5" /> Pause</> : <><Play className="w-3.5 h-3.5" /> Resume</>}</button>
        <button onClick={onEdit} className="p-1.5 border border-border rounded-lg hover:bg-muted" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
        <button onClick={remove} className="p-1.5 border border-border rounded-lg hover:bg-muted text-destructive" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
      </div>
    </div>
  );
}