import { useBoardColumns } from "@/lib/kanbanColumns";

export default function PipelineTimeline({ board, currentStage, status, onStageChange, columns }) {
  // DB-backed columns so custom phases (Lost, Mining, …) appear on every
  // contact card, not just the Kanban page. Falls back to localStorage/defaults.
  const dbCols = useBoardColumns(board);
  // Live DB columns win — a stale snapshot passed via props must never
  // override phases the user just added/reordered on the Pipeline page.
  const source = dbCols?.length ? dbCols : (columns?.[board] || []);
  // Always finish the timeline with Lost (red) and Won (green) so every opportunity can end as a success or loss.
  const base = source.filter(s => !["won", "lost"].includes(s.toLowerCase()));
  const stages = [...base, "Lost", "Won"];
  const currentIdx = stages.indexOf(currentStage);

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1">
      {stages.map((s, i) => {
        const lower = s.toLowerCase();
        const isWon = lower === "won";
        const isLost = lower === "lost";
        const isCurrent = s === currentStage;
        const isPast = currentIdx >= 0 && i < currentIdx;
        let cls = "bg-muted text-muted-foreground border-border";
        if (isWon) cls = "bg-green-600 text-white border-green-600";
        else if (isLost) cls = "bg-red-600 text-white border-red-600";
        else if (isCurrent) cls = "bg-primary text-white border-primary";
        else if (isPast) cls = "bg-primary/20 text-primary border-primary/30";
        return (
          <div key={s} className="flex items-center gap-1 flex-shrink-0">
            <button onClick={() => onStageChange(s)} className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap transition-opacity hover:opacity-90 ${cls}`}>
              {s}
            </button>
            {i < stages.length - 1 && <span className="text-muted-foreground text-xs flex-shrink-0">→</span>}
          </div>
        );
      })}
    </div>
  );
}