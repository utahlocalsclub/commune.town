import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { DragDropContext } from "@hello-pangea/dnd";
import { Plus, Pencil, Trash2, Check, X, Columns, ChevronLeft, ChevronRight, Settings } from "lucide-react";
import KanbanColumn from "../components/kanban/KanbanColumn";
import NewOpportunityModal from "../components/kanban/NewOpportunityModal";
import WonSaleModal from "../components/accounts/WonSaleModal";
import TodoModal from "../components/ActivityModals/TodoModal";
import ActivityDetailModal from "../components/ActivityDetailModal";
import PipelineCardDetail from "../components/kanban/PipelineCardDetail";
import { DEFAULT_COLUMNS, BOARDS, STORAGE_KEY, loadColumns, saveColumns, loadColumnsFromDB, saveColumnsToDB, useAllBoards } from "@/lib/kanbanColumns";
import PipelineManagerModal from "../components/kanban/PipelineManagerModal";

export default function CRM() {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [board, setBoard] = useState("deals");
  const [opportunities, setOpportunities] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [columns, setColumns] = useState(loadColumns);
  const [dbLoaded, setDbLoaded] = useState(false);
  const [editingCol, setEditingCol] = useState(null);
  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState("");
  const allBoards = useAllBoards();
  const [showPipelineManager, setShowPipelineManager] = useState(false);
  const [showNewOpp, setShowNewOpp] = useState(false);
  const [newOppStage, setNewOppStage] = useState(null);
  const [showWonSale, setShowWonSale] = useState(false);
  const [wonSaleData, setWonSaleData] = useState(null);
  const [activityMap, setActivityMap] = useState({});
  const [createTodoFor, setCreateTodoFor] = useState(null);

  const cols = columns[board] || DEFAULT_COLUMNS[board];

  const load = async () => {
    setLoading(true);
    try {
      const [opps, allContacts] = await Promise.all([
        ws.filter("Opportunity", { board }),
        ws.list("Contact", "-updated_date", 10000)
      ]);
      setOpportunities(opps || []);
      setContacts(allContacts || []);
      // Load activities for all contacts on this board
      const contactIds = (opps || []).filter(o => o.contact_id || o.lead_id).map(o => o.contact_id || o.lead_id);
      const cMap = {};
      (allContacts || []).forEach(c => { cMap[c.id] = c; });
      let aMap = {};
      if (contactIds.length) {
        const [events, activities, todos] = await Promise.all([
          ws.list("CalendarEvent", "-updated_date", 2000).catch(() => []),
          ws.filter("Activity", {}).catch(() => []),
          ws.list("TodoItem", "-updated_date", 2000).catch(() => []),
        ]);
        const addAct = (cid, item) => { if (!cid) return; if (!aMap[cid]) aMap[cid] = []; aMap[cid].push(item); };
        (events || []).forEach(e => { if (e.status !== "cancelled" && e.contact_id) addAct(e.contact_id, { ...e, _type: "meeting" }); });
        (activities || []).forEach(a => { if (a.status !== "cancelled" && a.contact_id) addAct(a.contact_id, { ...a, _type: a.type === "email" ? "email" : a.type === "call" ? "call" : "task" }); });
        (todos || []).forEach(t => { if (t.status !== "cancelled" && t.contact_id) addAct(t.contact_id, { ...t, _type: "task" }); });
        (allContacts || []).forEach(c => { if (c.followup_date && c.id) addAct(c.id, { ...c, _type: "followup" }); });
      }
      setActivityMap(aMap);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [board, ws.isTeamMode]);

  // Sync columns from database on mount so the Pipeline page shows the same
  // phase order as the Kanban page. Trust the saved config entirely — merging
  // stale localStorage lists was re-adding phases the user deleted long ago.
  useEffect(() => {
    loadColumnsFromDB().then(dbCols => {
      if (dbCols) { setColumns(dbCols); saveColumns(dbCols); }
      setDbLoaded(true);
    });
  }, []);

  // Persist column changes to DB after initial load
  useEffect(() => {
    if (dbLoaded) saveColumnsToDB(columns);
  }, [columns, dbLoaded]);

  const mappedCards = opportunities.map(o => {
    const cid = o.contact_id || o.lead_id;
    const ct = cid ? contacts.find(c => c.id === cid) : null;
    const followupDate = ct?.followup_date || o.followup_date;
    const isCompleted = ct?.last_activity && followupDate && new Date(ct.last_activity) > new Date(followupDate);
    let relatedName = "";
    if (ct) {
      if (ct.is_company) {
        const relatedPerson = (ct.related_contact_ids || []).map(id => contacts.find(c => c.id === id)).find(c => c && !c.is_company);
        relatedName = relatedPerson?.name || "";
      } else {
        relatedName = ct.company || "";
      }
    }
    return {
      id: o.id,
      title: o.name,
      description: o.contact_name ? `${o.contact_name}${o.contact_company ? ` · ${o.contact_company}` : ""}` : "",
      value: o.expected_revenue,
      assignee: o.assigned_to,
      tags: o.tags || [],
      due_date: o.expected_close_date,
      priority: null,
      _stage: o.pipeline_stage,
      next_activity_date: followupDate,
      next_activity_done: isCompleted,
      contact_id: cid,
      _activities: activityMap[cid] || [],
      _contact: ct,
      _relatedName: relatedName,
      card_color: o.card_color,
      _opp: o,
    };
  });

  const getColCards = (col) => mappedCards.filter(c => (c._stage || cols[0]) === col);

  const onDragEnd = async (result) => {
    if (!result.destination) return;
    const { draggableId, destination, source } = result;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;
    const newStage = destination.droppableId;
    setOpportunities(prev => prev.map(o => o.id === draggableId ? { ...o, pipeline_stage: newStage } : o));
    try {
      await ws.update("Opportunity", draggableId, { pipeline_stage: newStage });
      if (board === "deals" && newStage === "Won") {
        const opp = opportunities.find(o => o.id === draggableId);
        const ct = opp?.contact_id ? contacts.find(c => c.id === opp.contact_id) : null;
        if (opp) { setShowWonSale(true); setWonSaleData({ opportunity: { ...opp, pipeline_stage: newStage }, contact: ct }); }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleNewOpp = async (form) => {
    const created = await base44.entities.Opportunity.create({
      name: form.name,
      lead_id: form.contact_id,
      contact_id: form.contact_id,
      board,
      contact_name: form.contact_name,
      contact_company: form.contact_company,
      pipeline_stage: form.pipeline_stage || cols[0],
      expected_revenue: form.expected_revenue ? Number(form.expected_revenue) : null,
      assigned_to: form.assigned_to || ""
    });
    setOpportunities(prev => [created, ...prev]);
    setShowNewOpp(false);
    setNewOppStage(null);
  };

  const handleCreateActivity = (card) => {
    if (card.contact_id) {
      navigate(`/add-lead?id=${card.contact_id}&opp=${card.id}`);
    }
  };

  const renameColumn = (index, newName) => {
    if (!newName.trim()) return;
    const oldName = cols[index];
    const updated = { ...columns, [board]: cols.map((c, i) => i === index ? newName.trim() : c) };
    setColumns(updated);
    saveColumns(updated);
    saveColumnsToDB(updated);
    opportunities.filter(o => (o.pipeline_stage || cols[0]) === oldName).forEach(o => {
      base44.entities.Opportunity.update(o.id, { pipeline_stage: newName.trim() });
    });
    setOpportunities(prev => prev.map(o => (o.pipeline_stage || cols[0]) === oldName ? { ...o, pipeline_stage: newName.trim() } : o));
    setEditingCol(null);
  };

  const deleteColumn = (index) => {
    const colName = cols[index];
    if (!confirm(`Delete phase "${colName}"? Opportunities in it will move to the first phase.`)) return;
    const remaining = cols.filter((_, i) => i !== index);
    const firstCol = remaining[0];
    const updated = { ...columns, [board]: remaining };
    setColumns(updated);
    saveColumns(updated);
    saveColumnsToDB(updated);
    if (firstCol) {
      opportunities.filter(o => (o.pipeline_stage || cols[0]) === colName).forEach(o => {
        base44.entities.Opportunity.update(o.id, { pipeline_stage: firstCol });
      });
      setOpportunities(prev => prev.map(o => (o.pipeline_stage || cols[0]) === colName ? { ...o, pipeline_stage: firstCol } : o));
    }
  };

  const addColumn = () => {
    if (!newColName.trim()) return;
    const updated = { ...columns, [board]: [...cols, newColName.trim()] };
    setColumns(updated);
    saveColumns(updated);
    saveColumnsToDB(updated);
    setNewColName("");
    setAddingCol(false);
  };

  const [detailCard, setDetailCard] = useState(null);
  const [editActivity, setEditActivity] = useState(null);
  const [activePopup, setActivePopup] = useState(null);

  const moveColumn = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= cols.length) return;
    const arr = [...cols];
    [arr[index], arr[newIndex]] = [arr[newIndex], arr[index]];
    const updated = { ...columns, [board]: arr };
    setColumns(updated);
    saveColumns(updated);
    saveColumnsToDB(updated);
  };

  const handleColorChange = async (cardId, color, label) => {
    await ws.update("Opportunity", cardId, { card_color: color || null });
    setOpportunities(prev => prev.map(o => o.id === cardId ? { ...o, card_color: color } : o));
  };

  const handleStageChange = async (oppId, newStage) => {
    setOpportunities(prev => prev.map(o => o.id === oppId ? { ...o, pipeline_stage: newStage } : o));
    await ws.update("Opportunity", oppId, { pipeline_stage: newStage });
    setDetailCard(prev => prev ? { ...prev, _stage: newStage } : prev);
  };

  const handleUpdateNotes = async (oppId, notes) => {
    await ws.update("Opportunity", oppId, { notes });
    setOpportunities(prev => prev.map(o => o.id === oppId ? { ...o, notes } : o));
    setDetailCard(prev => prev ? { ...prev, _opp: { ...prev._opp, notes } } : prev);
  };

  useEffect(() => {
    if (!detailCard) return;
    const o = opportunities.find(x => x.id === detailCard.id);
    if (!o) return;
    const cid = o.contact_id || o.lead_id;
    const ct = cid ? contacts.find(c => c.id === cid) : null;
    setDetailCard(prev => prev ? { ...prev, _stage: o.pipeline_stage, _contact: ct, _activities: activityMap[cid] || [] } : prev);
  }, [opportunities, contacts, activityMap]);

  const openNewOpp = (stage) => {
    setNewOppStage(stage || null);
    setShowNewOpp(true);
  };

  return (
    <div className="p-6 h-full flex flex-col gap-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Columns className="w-6 h-6 text-primary" />
          <div>
            <h1 className="text-3xl font-syne font-bold">Pipeline</h1>
            <p className="text-muted-foreground text-sm">{opportunities.length} opportunities · {contacts.length} contacts</p>
          </div>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          {allBoards.map(b => (
            <button key={b.key} onClick={() => setBoard(b.key)} className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${board === b.key ? "bg-primary text-white shadow-md shadow-primary/20" : "bg-card border border-border text-muted-foreground hover:bg-muted"}`}>{b.name}</button>
          ))}
          <button onClick={() => setShowPipelineManager(true)} className="p-2 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-all" title="Manage Pipelines">
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <button onClick={() => openNewOpp()} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-medium hover:bg-primary/90"><Plus className="w-4 h-4" /> New Opportunity</button>
      </div>

      {loading ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {cols.map(c => <div key={c} className="w-72 flex-shrink-0 h-48 bg-muted rounded-2xl animate-pulse" />)}
        </div>
      ) : (
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-4 overflow-x-auto pb-4 items-start">
            {cols.map((col, index) => (
              <div key={col} className="flex flex-col w-72 flex-shrink-0 group/col">
                <div className="flex items-center justify-between mb-3 px-1">
                  {editingCol?.index === index ? (
                    <div className="flex items-center gap-1 flex-1">
                      <input autoFocus value={editingCol.value} onChange={e => setEditingCol({ ...editingCol, value: e.target.value })} onKeyDown={e => { if (e.key === "Enter") renameColumn(index, editingCol.value); if (e.key === "Escape") setEditingCol(null); }} className="flex-1 text-sm font-semibold px-2 py-0.5 bg-background border border-primary rounded-lg focus:outline-none" />
                      <button onClick={() => renameColumn(index, editingCol.value)} className="p-1 text-green-600"><Check className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setEditingCol(null)} className="p-1 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className="font-semibold text-sm truncate">{col}</span>
                      <span className="text-xs bg-muted text-muted-foreground rounded-full px-2 py-0.5 font-medium flex-shrink-0">{getColCards(col).length}</span>
                      <div className="flex items-center gap-0.5 ml-auto flex-shrink-0 opacity-40 hover:opacity-100 transition-opacity" title="Edit this phase — rename, reorder, or delete. Changes save automatically and apply site-wide.">
                        <button onClick={() => moveColumn(index, -1)} disabled={index === 0} className="p-1 rounded hover:bg-muted text-muted-foreground disabled:opacity-30"><ChevronLeft className="w-3 h-3" /></button>
                        <button onClick={() => moveColumn(index, 1)} disabled={index === cols.length - 1} className="p-1 rounded hover:bg-muted text-muted-foreground disabled:opacity-30"><ChevronRight className="w-3 h-3" /></button>
                        <button onClick={() => setEditingCol({ index, value: col })} className="p-1 rounded hover:bg-muted text-muted-foreground"><Pencil className="w-3 h-3" /></button>
                        <button onClick={() => deleteColumn(index)} className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    </div>
                  )}
                  {editingCol?.index !== index && (
                    <button onClick={() => openNewOpp(col)} className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground flex-shrink-0"><Plus className="w-4 h-4" /></button>
                  )}
                </div>
                <KanbanColumn column={col} cards={getColCards(col)} onAddCard={() => openNewOpp(col)} onCardClick={(card) => setDetailCard(card)} onDeleteCard={(card) => { if (confirm("Remove this opportunity from the pipeline? The contact will NOT be deleted.")) { base44.entities.Opportunity.delete(card.id); setOpportunities(prev => prev.filter(o => o.id !== card.id)); } }} onMarkDone={(card) => { const choice = prompt("Mark activity done. Type 'done' to just mark done, or 'new' to mark done and create a new activity:", "done"); if (choice?.toLowerCase() === "done") { if (card.contact_id) { base44.entities.Contact.update(card.contact_id, { last_activity: new Date().toISOString() }); setContacts(prev => prev.map(c => c.id === card.contact_id ? { ...c, last_activity: new Date().toISOString() } : c)); } } else if (choice?.toLowerCase() === "new") { if (card.contact_id) { base44.entities.Contact.update(card.contact_id, { last_activity: new Date().toISOString(), followup_date: new Date(Date.now() + 3 * 86400000).toISOString() }); setContacts(prev => prev.map(c => c.id === card.contact_id ? { ...c, last_activity: new Date().toISOString(), followup_date: new Date(Date.now() + 3 * 86400000).toISOString() } : c)); } } }} onContactClick={(card) => { if (card.contact_id) navigate(`/add-lead?id=${card.contact_id}&opp=${card.id}`); }} onColorChange={handleColorChange} activePopup={activePopup} onSetActivePopup={setActivePopup} onEditActivity={(act) => setEditActivity(act)} onCreateActivity={handleCreateActivity} onActivityClick={(act) => setEditActivity(act)} hideHeader />
              </div>
            ))}
            <div className="w-64 flex-shrink-0">
              {addingCol ? (
                <div className="bg-card border border-border rounded-xl p-3 space-y-2">
                  <input autoFocus value={newColName} onChange={e => setNewColName(e.target.value)} onKeyDown={e => { if (e.key === "Enter") addColumn(); if (e.key === "Escape") setAddingCol(false); }} placeholder="Phase name..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                  <div className="flex gap-2">
                    <button onClick={addColumn} className="flex-1 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Add</button>
                    <button onClick={() => { setAddingCol(false); setNewColName(""); }} className="flex-1 py-1.5 border border-border rounded-lg text-xs hover:bg-muted">Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setAddingCol(true)} className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-primary hover:bg-primary/5 transition-all text-sm"><Plus className="w-4 h-4" /> Add Phase</button>
              )}
            </div>
          </div>
        </DragDropContext>
      )}

      {showNewOpp && (
        <NewOpportunityModal contacts={contacts} columns={cols} initialStage={newOppStage} onSave={handleNewOpp} onClose={() => { setShowNewOpp(false); setNewOppStage(null); }} />
      )}
      {showWonSale && wonSaleData && (
        <WonSaleModal opportunity={wonSaleData.opportunity} contact={wonSaleData.contact} onClose={() => { setShowWonSale(false); setWonSaleData(null); }} onSaved={() => load()} />
      )}
      {createTodoFor && (
        <TodoModal
          contactId={createTodoFor.contactId}
          contactName={createTodoFor.contactName}
          opportunityId={createTodoFor.opportunityId}
          onClose={() => setCreateTodoFor(null)}
          onSave={() => { setCreateTodoFor(null); load(); }}
        />
      )}
      {detailCard && (
        <PipelineCardDetail
          card={detailCard}
          columns={cols}
          onClose={() => setDetailCard(null)}
          onStageChange={handleStageChange}
          onActivityComplete={(act) => setEditActivity(act)}
          onActivityEdit={(act) => setEditActivity(act)}
          onNavigateFull={(cid) => { setDetailCard(null); navigate(`/add-lead?id=${cid}`); }}
          onNavigatePipeline={(cid) => { setDetailCard(null); navigate(`/add-lead?id=${cid}`); }}
          onAddActivity={(card) => { setDetailCard(null); handleCreateActivity(card); }}
          onUpdateNotes={(notes) => handleUpdateNotes(detailCard.id, notes)}
        />
      )}
      {editActivity && (
        <ActivityDetailModal
          activity={editActivity}
          contactId={detailCard?.contact_id || editActivity.contact_id}
          contactName={detailCard?._contact?.name || editActivity.contact_name || detailCard?.title}
          onClose={() => setEditActivity(null)}
          onUpdated={() => { setEditActivity(null); load(); }}
        />
      )}
      {showPipelineManager && (
        <PipelineManagerModal onClose={() => setShowPipelineManager(false)} />
      )}
    </div>
  );
}