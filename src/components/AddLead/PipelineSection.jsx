import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Briefcase, Plus, ChevronDown, CalendarPlus } from "lucide-react";
import { useAllBoards, useBoardColumns } from "@/lib/kanbanColumns";

// Pipeline section — lives INSIDE the merged Contact Status box on the right
// of the contact card. Shows the contact's ACTIVE pipeline as one button; the
// chevron opens a menu with every pipeline this contact is in plus "+ Add New".
// With no pipeline yet, the section is a single green "Add to Pipeline" button.
export default function PipelineSection({ opportunities = [], opp, editId, pipelineBoard, onSetPipelineBoard, newPhase, onSetNewPhase, onAddToPipeline, onCreateActivity }) {
  const navigate = useNavigate();
  const allBoards = useAllBoards();
  const [board, setBoard] = useState(pipelineBoard || allBoards[0]?.key || "deals");
  const [menuOpen, setMenuOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const livePhases = useBoardColumns(board);
  const activeOpp = opp || opportunities[0] || null;

  const pickBoard = (key) => { setBoard(key); onSetPipelineBoard(key); onSetNewPhase(""); };

  const addForm = (
    <div className="space-y-1.5 p-2 bg-muted/40 border border-border rounded-lg">
      <div className="flex gap-1 flex-wrap">
        {allBoards.map(b => (
          <button key={b.key} onClick={() => pickBoard(b.key)}
            className={`flex-1 min-w-[64px] px-2 py-1 rounded text-[11px] font-medium ${board === b.key ? "bg-primary text-white" : "bg-card text-muted-foreground border border-border"}`}>{b.name}</button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <select value={newPhase} onChange={e => onSetNewPhase(e.target.value)} className="flex-1 min-w-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20">
          <option value="">Select phase...</option>
          {(livePhases || []).map(ph => <option key={ph} value={ph}>{ph}</option>)}
        </select>
        <button onClick={() => { onAddToPipeline(newPhase); setAdding(false); setMenuOpen(false); }} disabled={!newPhase}
          className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 disabled:opacity-50 flex items-center gap-1">
          <Plus className="w-3 h-3" /> Add
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-1.5">
      {/* Create Activity — sits at the TOP of the pipeline section */}
      {onCreateActivity && (
        <button onClick={onCreateActivity} disabled={!editId}
          className="w-full px-2 py-2 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 disabled:opacity-40 flex items-center justify-center gap-1.5">
          <CalendarPlus className="w-3.5 h-3.5" /> Create Activity
        </button>
      )}

      <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Pipeline</h3>

      {!activeOpp ? (
        <button onClick={() => setAdding(a => !a)}
          className="w-full px-3 py-2 bg-green-600 text-white rounded-lg text-sm font-semibold hover:bg-green-700 flex items-center justify-center gap-1.5">
          <Plus className="w-4 h-4" /> Add to Pipeline
        </button>
      ) : (
        <div className="relative">
          <div className="flex items-stretch gap-1">
            <button onClick={() => navigate(`/add-lead?id=${editId}&opp=${activeOpp.id}`)}
              className={`flex-1 min-w-0 flex items-center gap-1.5 p-1.5 rounded-lg text-left transition-colors ${activeOpp.status === "lost" ? "bg-red-50 dark:bg-red-950/20 border-2 border-red-500" : "bg-primary/10 border-2 border-primary hover:border-primary/60"}`}>
              <Briefcase className={`w-3 h-3 flex-shrink-0 ${activeOpp.status === "lost" ? "text-red-500" : "text-indigo-600"}`} />
              <span className="text-xs font-medium flex-1 truncate">{activeOpp.name}</span>
              <span className="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 rounded capitalize flex-shrink-0">{activeOpp.board || "deals"}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary flex-shrink-0">{activeOpp.pipeline_stage || "—"}</span>
            </button>
            <button onClick={() => setMenuOpen(o => !o)} title="All pipelines for this contact"
              className="px-1.5 border border-border rounded-lg bg-muted/50 hover:bg-muted flex items-center">
              <ChevronDown className={`w-4 h-4 transition-transform ${menuOpen ? "rotate-180" : ""}`} />
            </button>
          </div>

          {menuOpen && (
            <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-card border border-border rounded-xl shadow-2xl py-1">
              {opportunities.map(o => (
                <button key={o.id} onClick={() => { setMenuOpen(false); navigate(`/add-lead?id=${editId}&opp=${o.id}`); }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 text-xs hover:bg-muted text-left">
                  <Briefcase className="w-3 h-3 text-indigo-600 flex-shrink-0" />
                  <span className="flex-1 truncate font-medium">{o.name}</span>
                  <span className="text-[10px] text-muted-foreground capitalize flex-shrink-0">{o.board || "deals"}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary flex-shrink-0">{o.pipeline_stage || "—"}</span>
                </button>
              ))}
              <button onClick={() => { setMenuOpen(false); setAdding(true); }}
                className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-semibold text-green-700 dark:text-green-400 hover:bg-green-50 dark:hover:bg-green-950/20 border-t border-border mt-1">
                <Plus className="w-3.5 h-3.5" /> Add New
              </button>
            </div>
          )}
        </div>
      )}

      {adding && addForm}
    </div>
  );
}