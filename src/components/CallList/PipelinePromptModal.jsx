import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, Briefcase, Loader2 } from "lucide-react";
import { getBoardColumns } from "@/lib/kanbanColumns";

export default function PipelinePromptModal({ contact, actionLabel, onConfirm, onSkip, onClose }) {
  const ws = useWorkspaceEntities();
  const [board, setBoard] = useState("deals");
  const [loading, setLoading] = useState(false);

  const handleAddToPipeline = async () => {
    setLoading(true);
    try {
      const columns = await getBoardColumns(board);
      const firstStage = columns?.[0] || "New";

      const opp = await base44.entities.Opportunity.create({
        name: `${contact.name} - ${firstStage}`,
        contact_id: contact.id,
        lead_id: contact.id,
        board,
        pipeline_stage: firstStage,
        status: "opportunity",
      });

      const card = await ws.create("KanbanCard", {
        board,
        column: firstStage,
        title: contact.name || opp.name,
        contact_id: contact.id,
      });

      await base44.entities.Opportunity.update(opp.id, { kanban_card_id: card.id });
      onConfirm(opp);
    } catch (e) {
      console.error("Error adding to pipeline:", e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2"><Briefcase className="w-5 h-5 text-primary" /> Add to Pipeline?</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{contact.name}</span> is not in any pipeline yet. Would you like to add them before creating this {actionLabel || "activity"}?
          </p>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Pipeline Board</label>
            <div className="flex gap-2">
              {["deals", "projects", "events"].map(b => (
                <button key={b} onClick={() => setBoard(b)} className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${board === b ? "bg-primary text-white" : "border border-border text-muted-foreground hover:text-foreground"}`}>{b}</button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-3 p-5 border-t border-border bg-muted/30">
          <button onClick={onSkip} className="flex-1 px-4 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted">Skip — Save to Contact Card</button>
          <button onClick={handleAddToPipeline} disabled={loading} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Briefcase className="w-4 h-4" />} Add & Open
          </button>
        </div>
      </div>
    </div>
  );
}