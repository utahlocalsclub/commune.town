import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Loader2, ChevronRight } from "lucide-react";
import { useBoardColumns } from "@/lib/kanbanColumns";

// Pipeline by Phase — reports the CURRENT deals pipeline. Phases come live
// from the saved pipeline config (anything added/renamed/reordered on the
// Pipeline page updates this card instantly), and counts are the number of
// opportunities sitting in each phase. No hard-coded phase list — old phases
// that no longer exist are never shown.
const BOARD = "deals";
const GRADIENTS = [
  "from-sky-500 to-blue-600", "from-violet-500 to-purple-600", "from-pink-500 to-rose-500",
  "from-amber-500 to-orange-600", "from-cyan-500 to-sky-600", "from-emerald-500 to-green-600",
  "from-indigo-500 to-blue-500", "from-fuchsia-500 to-purple-600", "from-teal-500 to-emerald-600",
  "from-orange-500 to-red-500", "from-blue-500 to-indigo-600", "from-lime-500 to-green-600",
];

export default function PipelinePhasesCard({ sharedData }) {
  const navigate = useNavigate();
  const phases = useBoardColumns(BOARD);
  const [fallback, setFallback] = useState(null);

  useEffect(() => {
    if (sharedData?.opportunities) return;
    let active = true;
    base44.entities.Opportunity.list("-updated_date", 2000)
      .then(list => { if (active) setFallback((list || []).filter(o => (o.board || BOARD) === BOARD)); })
      .catch(() => { if (active) setFallback([]); });
    return () => { active = false; };
  }, [sharedData?.opportunities]);

  const source = sharedData?.opportunities ?? fallback;
  const loading = source == null;
  const opportunities = (source || []).filter(o => (o.board || BOARD) === BOARD);

  const counts = {};
  let total = 0;
  opportunities.forEach(o => {
    const p = o.pipeline_stage || phases[0] || "New";
    counts[p] = (counts[p] || 0) + 1;
    total++;
  });
  // Rows: the current saved phases in order, plus any live stage that isn't in
  // the config yet so no count is ever hidden.
  const rows = [...phases];
  Object.keys(counts).forEach(p => { if (!rows.includes(p)) rows.push(p); });
  const max = Math.max(1, ...rows.map(p => counts[p] || 0));

  if (loading) return <div className="flex items-center justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-1.5">
      {rows.map((phase, i) => {
        const count = counts[phase] || 0;
        return (
          <button
            key={phase}
            type="button"
            onClick={() => navigate("/kanban")}
            className="w-full flex items-center gap-2.5 group text-left"
            title={`Open Pipeline — ${phase}`}
          >
            <span className="text-xs font-medium w-20 flex-shrink-0 truncate group-hover:text-primary transition-colors">{phase}</span>
            <span className="flex-1 h-6 bg-muted rounded-full overflow-hidden relative">
              <span
                className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r ${GRADIENTS[i % GRADIENTS.length]} transition-all duration-500`}
                style={{ width: count ? `${Math.max(6, (count / max) * 100)}%` : "0%" }}
              />
            </span>
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex-shrink-0 tabular-nums ${count ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground/50"}`}>
              {count}
            </span>
            <ChevronRight className="w-3 h-3 text-muted-foreground/40 group-hover:text-primary group-hover:translate-x-0.5 transition-all flex-shrink-0" />
          </button>
        );
      })}
      <p className="text-[10px] text-muted-foreground pt-1 text-center">
        {total} opportunit{total === 1 ? "y" : "ies"} across {rows.length} phase{rows.length === 1 ? "" : "s"} · click a phase to open the Pipeline
      </p>
    </div>
  );
}