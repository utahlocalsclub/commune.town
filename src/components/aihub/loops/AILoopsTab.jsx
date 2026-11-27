import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Plus, Loader2, Repeat } from "lucide-react";
import LoopCard from "./LoopCard";
import LoopEditorModal from "./LoopEditorModal";
import LoopRunCard from "./LoopRunCard";

// AI Loops: chained AIs that run on a schedule, learn from results, and
// propose changes for approval (or act on their own for autonomous loops).
export default function AILoopsTab({ agents }) {
  const [loops, setLoops] = useState([]);
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null);

  const load = async () => {
    try {
      const [l, r] = await Promise.all([
        base44.entities.AILoop.list("-created_date", 100),
        base44.entities.AILoopRun.list("-created_date", 30),
      ]);
      setLoops(l || []); setRuns(r || []);
    } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []);

  const pending = runs.filter(r => r.status === "pending_approval");
  const recent = runs.filter(r => r.status !== "pending_approval").slice(0, 10);

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <p className="text-sm text-muted-foreground max-w-2xl">Each loop chains your AIs together, runs on a schedule, and learns from results and your feedback. Each run uses one AI call per AI in the chain.</p>
        <button onClick={() => setEditing({})} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium"><Plus className="w-4 h-4" /> New Loop</button>
      </div>

      {pending.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Waiting for your approval ({pending.length})</h2>
          {pending.map(r => <LoopRunCard key={r.id} run={r} onDone={load} />)}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Your loops</h2>
        {loops.length === 0 ? (
          <div className="text-center py-10 border border-dashed border-border rounded-xl text-sm text-muted-foreground">
            <Repeat className="w-8 h-8 mx-auto mb-2 opacity-50" /> No loops yet. Create one to have your AIs review results on a schedule.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {loops.map(l => <LoopCard key={l.id} loop={l} onEdit={() => setEditing(l)} onChanged={load} />)}
          </div>
        )}
      </section>

      {recent.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-semibold">Recent runs</h2>
          {recent.map(r => <LoopRunCard key={r.id} run={r} onDone={load} />)}
        </section>
      )}

      {editing && <LoopEditorModal loop={editing} agents={agents} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </div>
  );
}