import { useState, useEffect } from "react";
import { X, Calendar, Mail, ListTodo, Zap, Plus, Briefcase, AlertCircle, MessageCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";
import WorkflowEnrollModal from "./WorkflowEnrollModal";

const BOARDS = ["deals", "projects", "events"];
const STORAGE_KEY = "kanban_columns_v2";
function getBoardColumns(board) {
  try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); return (saved?.[board] && saved[board].length) ? saved[board] : []; } catch { return []; }
}

export default function CreateActivityModal({ onClose, onMeeting, onEmail, onTask, onText, onSequence, emailDisabled, mode = "call", opportunities = [], contactId, onOpportunitySelected, onPipelineAdded }) {
  const [selectedOppId, setSelectedOppId] = useState("");
  const [selectedBoard, setSelectedBoard] = useState("deals");
  const [selectedPhase, setSelectedPhase] = useState("");
  const [creating, setCreating] = useState(false);
  const [showWorkflow, setShowWorkflow] = useState(false);
  const [withoutPipeline, setWithoutPipeline] = useState(false);

  const contactOpps = (opportunities || []).filter(o => o.contact_id === contactId || o.lead_id === contactId);
  const isUnlinked = mode === "contact" && contactOpps.length === 0;

  // Auto-select first opportunity if linked
  useEffect(() => {
    if (mode === "contact" && contactOpps.length > 0 && !selectedOppId) {
      setSelectedOppId(contactOpps[0].id);
      onOpportunitySelected?.(contactOpps[0].id, null, contactOpps[0].board);
    }
  }, [contactOpps.length]);

  const handleSelect = (handler) => {
    if (mode === "contact" && onOpportunitySelected && selectedOppId) {
      const opp = contactOpps.find(o => o.id === selectedOppId);
      onOpportunitySelected(selectedOppId, null, opp?.board);
    }
    handler();
    onClose();
  };

  const handleCreateNewOpp = async () => {
    if (!contactId || !selectedPhase) return;
    setCreating(true);
    try {
      // Name the deal after the CONTACT (like every other pipeline card),
      // so cards read "Acme Roofing - Qualified" instead of the generic
      // "Qualified - deals".
      let contactName = "Contact";
      try { const ct = await base44.entities.Contact.get(contactId); if (ct?.name) contactName = ct.name; } catch {}
      // Check for existing opportunity on this board — update instead of duplicating
      const existing = await base44.entities.Opportunity.filter({ contact_id: contactId, board: selectedBoard }).catch(() => []);
      let created;
      if (existing?.length > 0) {
        const update = { pipeline_stage: selectedPhase, status: "opportunity" };
        // Repair legacy generic names ("Qualified - deals") on the way past
        if (existing[0].name === `${existing[0].pipeline_stage} - ${existing[0].board}`) update.name = `${contactName} - ${selectedPhase}`;
        await base44.entities.Opportunity.update(existing[0].id, update);
        created = { ...existing[0], pipeline_stage: selectedPhase, ...(update.name ? { name: update.name } : {}) };
      } else {
        created = await base44.entities.Opportunity.create({ name: `${contactName} - ${selectedPhase}`, contact_id: contactId, lead_id: contactId, contact_name: contactName, board: selectedBoard, pipeline_stage: selectedPhase, status: "opportunity" });
      }
      // Also create/update KanbanCard
      const existingCards = await base44.entities.KanbanCard.filter({ contact_id: contactId, board: selectedBoard }).catch(() => []);
      if (existingCards?.length > 0) {
        await base44.entities.KanbanCard.update(existingCards[0].id, { column: selectedPhase });
      } else {
        await base44.entities.KanbanCard.create({ board: selectedBoard, column: selectedPhase, title: contactName, contact_id: contactId });
      }
      setSelectedOppId(created.id);
      onOpportunitySelected?.(created.id, null, selectedBoard);
      onPipelineAdded?.(created.id, selectedBoard);
    } catch (e) { console.error(e); } finally { setCreating(false); }
  };

  // Activity cards are disabled until pipeline is linked (when unlinked)
  const pipelineReady = mode !== "contact" || !!selectedOppId || withoutPipeline;

  const cards = [
    { key: "meeting", icon: Calendar, color: "bg-green-600", label: "Meeting", desc: "Schedule a meeting", onClick: () => handleSelect(onMeeting), disabled: !pipelineReady },
    { key: "email", icon: Mail, color: "bg-blue-600", label: "Email", desc: "Send an email", onClick: () => handleSelect(onEmail), disabled: !pipelineReady || emailDisabled },
    { key: "text", icon: MessageCircle, color: "bg-cyan-600", label: "Text Message", desc: "Send a text from your number", onClick: () => handleSelect(onText), disabled: !pipelineReady || !onText },
    { key: "task", icon: ListTodo, color: "bg-purple-600", label: "Tasks", desc: "Follow-up, call, or to-do", onClick: () => handleSelect(onTask), disabled: !pipelineReady },
    { key: "workflow", icon: Zap, color: "bg-pink-600", label: "Workflow", desc: "Enroll in a saved workflow", onClick: () => setShowWorkflow(true), disabled: !pipelineReady },
  ];

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">Create Activity</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-5 overflow-y-auto space-y-4">
          {mode === "contact" && (
            <div className={`space-y-3 p-3 rounded-xl border ${isUnlinked && !selectedOppId && !withoutPipeline ? "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900" : "bg-muted/30 border-border"}`}>
              {isUnlinked && !selectedOppId ? (
                withoutPipeline ? (
                  <p className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1"><Briefcase className="w-3 h-3" /> Logging to Main Contact Card</p>
                ) : (
                  <div className="space-y-2">
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase">Not in Pipeline</p>
                        <p className="text-xs text-muted-foreground">Add this contact to a pipeline to track activities on its opportunity card, or continue and log to the main contact card.</p>
                      </div>
                    </div>
                    <button onClick={() => setWithoutPipeline(true)} className="w-full px-2.5 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted flex items-center justify-center gap-1">Continue without pipeline →</button>
                  </div>
                )
              ) : (
                <p className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1"><Briefcase className="w-3 h-3" /> Pipeline Linked</p>
              )}

              {contactOpps.length > 0 && (
                <div>
                  <label className="text-xs text-muted-foreground block mb-1">Existing Opportunity</label>
                  <select value={selectedOppId} onChange={e => { setSelectedOppId(e.target.value); const opp = contactOpps.find(o => o.id === e.target.value); onOpportunitySelected?.(e.target.value, null, opp?.board); }} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20">
                    {contactOpps.map(o => <option key={o.id} value={o.id}>{o.name} ({o.board})</option>)}
                  </select>
                </div>
              )}

              {isUnlinked && !selectedOppId && !withoutPipeline && (
                <>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">— create new —</div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Pipeline</label>
                    <div className="flex gap-1">
                      {BOARDS.map(b => <button key={b} onClick={() => { setSelectedBoard(b); setSelectedPhase(""); }} className={`flex-1 px-2 py-1 rounded text-xs font-medium capitalize ${selectedBoard === b ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>{b}</button>)}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Phase</label>
                    <div className="max-h-32 overflow-y-auto space-y-1">
                      {getBoardColumns(selectedBoard).map(ph => <button key={ph} onClick={() => setSelectedPhase(ph)} className={`w-full text-left px-2 py-1.5 text-xs rounded ${selectedPhase === ph ? "bg-primary text-white" : "hover:bg-muted"}`}>{ph}</button>)}
                    </div>
                  </div>
                  {selectedPhase && <button onClick={handleCreateNewOpp} disabled={creating} className="w-full px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1"><Plus className="w-3 h-3" /> Add to Pipeline</button>}
                </>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {cards.map(c => {
              const Ic = c.icon;
              return (
                <button key={c.key} onClick={c.onClick} disabled={c.disabled} className="flex flex-col items-start gap-2 p-4 border border-border rounded-xl hover:bg-muted text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                  <div className={`w-9 h-9 rounded-lg ${c.color} text-white flex items-center justify-center`}><Ic className="w-5 h-5" /></div>
                  <div><p className="text-sm font-semibold">{c.label}</p><p className="text-xs text-muted-foreground">{c.desc}</p></div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {showWorkflow && <WorkflowEnrollModal contactId={contactId} onClose={() => setShowWorkflow(false)} />}
    </div>
  );
}