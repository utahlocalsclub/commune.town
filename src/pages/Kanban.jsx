import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { DragDropContext } from "@hello-pangea/dnd";
import { Plus, Pencil, Trash2, Check, X, Columns, ChevronLeft, ChevronRight, Settings } from "lucide-react";
import { useNavigate } from "react-router-dom";
import KanbanColumn from "../components/kanban/KanbanColumn";
import KanbanCardModal from "../components/kanban/KanbanCardModal";
import ColorLegend from "../components/kanban/ColorLegend";
import TodoModal from "../components/ActivityModals/TodoModal";
import ActivityDetailModal from "../components/ActivityDetailModal";
import { DEFAULT_COLUMNS, loadColumns, saveColumns, loadColumnsFromDB, saveColumnsToDB, loadPhaseDescriptions, savePhaseDescriptions, ensureBoardPhases, useAllBoards } from "@/lib/kanbanColumns";
import PipelineManagerModal from "../components/kanban/PipelineManagerModal";
import PhaseInfoPopover from "../components/kanban/PhaseInfoPopover";
import LostPhaseConfirmModal from "../components/kanban/LostPhaseConfirmModal";

const COLOR_LEGEND_KEY = "kanban_color_legend_v1";
function loadColorLegend(board) {
  try { const d = JSON.parse(localStorage.getItem(COLOR_LEGEND_KEY)) || {}; return d[board] || {}; } catch { return {}; }
}
function saveColorLegend(board, legend) {
  try { const d = JSON.parse(localStorage.getItem(COLOR_LEGEND_KEY)) || {}; d[board] = legend; localStorage.setItem(COLOR_LEGEND_KEY, JSON.stringify(d)); } catch {}
}

export default function Kanban() {
  const ws = useWorkspaceEntities();
  const navigate = useNavigate();
  const [board, setBoard] = useState("deals");
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(null);
  const [columns, setColumns] = useState(loadColumns);
  const allBoards = useAllBoards();
  const [showPipelineManager, setShowPipelineManager] = useState(false);
  const dbLoadedRef = useRef(false);
  // Phases added during THIS session — merged back on DB load so a phase
  // added right before the read resolves is never lost. NOTHING else from
  // localStorage is merged: stale local lists were re-adding phases the user
  // deleted long ago, which is why old pipeline layouts kept resurrecting.
  const sessionAddedRef = useRef({});

  // Load columns from database (syncs across Base44 editor + published site).
  useEffect(() => {
    loadColumnsFromDB().then(dbCols => {
      if (dbCols) {
        setColumns(prev => {
          const merged = { ...dbCols };
          Object.keys(prev).forEach(b => {
            const dbList = dbCols[b] || [];
            const extras = (sessionAddedRef.current[b] || []).filter(p => p && !dbList.includes(p));
            if (dbList.length || extras.length) merged[b] = [...dbList, ...extras];
          });
          saveColumns(merged);
          return merged;
        });
      }
      dbLoadedRef.current = true;
    });
  }, []);

  // Save columns to database whenever they change (after initial DB load)
  useEffect(() => {
    if (dbLoadedRef.current) saveColumnsToDB(columns);
  }, [columns]);
  const [editingCol, setEditingCol] = useState(null);
  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [colorLegend, setColorLegend] = useState(() => loadColorLegend(board));
  const [phaseDescs, setPhaseDescs] = useState(() => loadPhaseDescriptions(board));
  const [createTodoFor, setCreateTodoFor] = useState(null);
  const [activePopup, setActivePopup] = useState(null);
  const [editActivity, setEditActivity] = useState(null);
  const [lostModal, setLostModal] = useState(null);

  const cols = columns[board] || DEFAULT_COLUMNS[board];

  const load = async () => {
    setLoading(true);
    let data = await ws.filter("KanbanCard", { board });
    // Sync: ensure every Opportunity on this board has a KanbanCard so all pipeline contacts appear
    try {
      const opps = await ws.filter("Opportunity", { board }).catch(() => []);
      const existingByContact = {};
      data.forEach(c => { if (c.contact_id) existingByContact[c.contact_id] = c; });
      const toCreate = [];
      for (const opp of (opps || [])) {
        if (!opp.contact_id) continue;
        const existing = existingByContact[opp.contact_id];
        if (!existing) {
          toCreate.push(ws.create("KanbanCard", {
            board, column: opp.pipeline_stage || cols[0] || "New",
            title: opp.contact_name || opp.name || "Opportunity", contact_id: opp.contact_id,
          }));
        } else if (opp.pipeline_stage && existing.column !== opp.pipeline_stage) {
          await ws.update("KanbanCard", existing.id, { column: opp.pipeline_stage }).catch(() => {});
          existing.column = opp.pipeline_stage;
        }
      }
      if (toCreate.length) {
        const created = await Promise.all(toCreate);
        data = [...data, ...created.filter(Boolean)];
      }
      // Self-heal: any phase that opportunities are actually in but isn't a
      // saved column (e.g. "Lost"/"Mining" set from a contact card) becomes a
      // permanent column so those contacts are never invisible on the board.
      const usedStages = (opps || []).map(o => o.pipeline_stage).filter(Boolean);
      const missingStages = [...new Set(usedStages)].filter(s => !cols.includes(s));
      if (missingStages.length) {
        const updatedCols = { ...columns, [board]: [...cols, ...missingStages] };
        setColumns(updatedCols);
        saveColumns(updatedCols);
        ensureBoardPhases(board, missingStages);
      }
      } catch (e) { console.error("Opp sync error:", e); }
    // Fetch activities for all contacts on this board
    const contactIds = data.filter(c => c.contact_id).map(c => c.contact_id);
    let events = [], activities = [], todos = [], contacts = [];
    if (contactIds.length) {
      [events, activities, todos, contacts] = await Promise.all([
        ws.list("CalendarEvent", "-updated_date", 2000).catch(() => []),
        ws.filter("Activity", {}).catch(() => []),
        ws.list("TodoItem", "-updated_date", 2000).catch(() => []),
        ws.list("Contact", "-updated_date", 10000).catch(() => []),
      ]);
    }
    const activityMap = {};
    const addAct = (cid, item) => { if (!cid) return; if (!activityMap[cid]) activityMap[cid] = []; activityMap[cid].push(item); };
    (events || []).forEach(e => { if (e.status !== "cancelled" && e.contact_id) addAct(e.contact_id, { ...e, _type: e.type === "Task" ? "task" : "meeting", _entity: "CalendarEvent" }); });
    (activities || []).forEach(a => { if (a.status !== "cancelled" && a.contact_id) addAct(a.contact_id, { ...a, _type: a.type === "email" ? "email" : a.type === "call" ? "call" : "task", _entity: "Activity" }); });
    (todos || []).forEach(t => { if (t.status !== "cancelled" && t.contact_id) addAct(t.contact_id, { ...t, _type: "task", _entity: "TodoItem" }); });
    (contacts || []).forEach(c => { if (c.followup_date && c.id) addAct(c.id, { ...c, _type: "followup", _entity: "Contact" }); });
    const contactMap = {};
    (contacts || []).forEach(c => { contactMap[c.id] = c; });
    const cardsWithActivities = data.map(card => {
      const contact = contactMap[card.contact_id] || null;
      let relatedName = "";
      if (contact) {
        if (contact.is_company) {
          const relatedPerson = (contact.related_contact_ids || []).map(id => contactMap[id]).find(c => c && !c.is_company);
          relatedName = relatedPerson?.name || "";
        } else {
          relatedName = contact.company || "";
        }
      }
      return { ...card, _activities: activityMap[card.contact_id] || [], _contact: contact, _relatedName: relatedName };
    });
    setCards(cardsWithActivities);
    setLoading(false);
  };

  useEffect(() => { load(); }, [board, ws.isTeamMode]);
  useEffect(() => { setColorLegend(loadColorLegend(board)); setPhaseDescs(loadPhaseDescriptions(board)); }, [board]);

  const handleColorChange = async (cardId, color, label) => {
    await ws.update("KanbanCard", cardId, { card_color: color || null });
    setCards(prev => prev.map(c => c.id === cardId ? { ...c, card_color: color } : c));
    if (color && label) {
      const newLegend = { ...colorLegend, [color]: label };
      setColorLegend(newLegend);
      saveColorLegend(board, newLegend);
    }
  };

  const moveColumn = (index, direction) => {
    const newIndex = index + direction;
    if (newIndex < 0 || newIndex >= cols.length) return;
    const arr = [...cols];
    [arr[index], arr[newIndex]] = [arr[newIndex], arr[index]];
    const updated = { ...columns, [board]: arr };
    setColumns(updated);
    saveColumns(updated);
    saveColumnsToDB(updated); // persist order immediately — don't wait for the useEffect
  };

  const handleCreateActivity = async (card) => {
    if (card.contact_id) {
      const opps = await ws.filter("Opportunity", { contact_id: card.contact_id, board: card.board || board }).catch(() => []);
      navigate(opps?.[0] ? `/add-lead?id=${card.contact_id}&opp=${opps[0].id}` : `/add-lead?id=${card.contact_id}`);
    }
  };

  const onDragEnd = async (result) => {
    if (!result.destination) return;
    const { draggableId, destination, source } = result;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    const card = cards.find(c => c.id === draggableId);
    if (!card) return;

    const newColumn = destination.droppableId;
    const updatedCard = { ...card, column: newColumn, order: destination.index };

    setCards(prev => prev.map(c => c.id === draggableId ? updatedCard : c));
    await ws.update("KanbanCard", draggableId, { column: newColumn, order: destination.index });

    // Sync the linked Opportunity's pipeline_stage when a card is moved
    if (card.contact_id) {
      try {
        const opps = await ws.filter("Opportunity", { contact_id: card.contact_id, board }).catch(() => []);
        if (opps?.length > 0) {
          const isWon = newColumn.toLowerCase() === "won";
          const isLost = newColumn.toLowerCase() === "lost";
          await ws.update("Opportunity", opps[0].id, {
            pipeline_stage: newColumn,
            status: isWon ? "won" : isLost ? "lost" : "opportunity",
            probability: isWon ? 100 : isLost ? 0 : opps[0].probability,
          });
        }
      } catch (e) { console.error("Opportunity sync error:", e); }

      // Lost phase: check for open items and ask user if they want to close everything
      if (newColumn.toLowerCase() === "lost") {
        try {
          const [events, activities, todos, enrollments] = await Promise.all([
            ws.filter("CalendarEvent", { contact_id: card.contact_id, status: "scheduled" }).catch(() => []),
            ws.filter("Activity", { contact_id: card.contact_id, status: { $in: ["planned", "overdue"] } }).catch(() => []),
            ws.filter("TodoItem", { contact_id: card.contact_id, status: { $in: ["pending", "planned", "overdue"] } }).catch(() => []),
            ws.filter("WorkflowEnrollment", { contact_id: card.contact_id, status: "active" }).catch(() => []),
          ]);
          if ((events?.length || 0) + (activities?.length || 0) + (todos?.length || 0) + (enrollments?.length || 0) > 0) {
            setLostModal({
              contactId: card.contact_id,
              contactName: card._contact?.name || card.title || "Contact",
              openItems: { events: events || [], activities: activities || [], todos: todos || [], enrollments: enrollments || [] },
            });
          }
        } catch (e) { console.error("Lost phase check error:", e); }
      }
    }
  };

  const handleSave = async (form) => {
    // Check for duplicates by contact_id across all columns on this board (prevents same company in multiple phases)
    if (!form.id && form.contact_id) {
      const existingCard = cards.find(c => c.contact_id === form.contact_id && c.board === board);
      if (existingCard) {
        // Move existing card to new column instead of creating a duplicate
        const updated = await ws.update("KanbanCard", existingCard.id, { ...form, id: existingCard.id, column: form.column, board });
        setCards(prev => prev.map(c => c.id === existingCard.id ? { ...updated, _activities: c._activities, _contact: c._contact, _relatedName: c._relatedName } : c));
        // Also sync opportunity stage
        if (form.contact_id) {
          const opps = await ws.filter("Opportunity", { contact_id: form.contact_id, board }).catch(() => []);
          if (opps?.length > 0) {
            const isWon = form.column.toLowerCase() === "won";
            const isLost = form.column.toLowerCase() === "lost";
            await ws.update("Opportunity", opps[0].id, { pipeline_stage: form.column, status: isWon ? "won" : isLost ? "lost" : "opportunity", probability: isWon ? 100 : isLost ? 0 : opps[0].probability });
          }
        }
        setModal(null);
        return;
      }
    }
    // Also check by title+column+board (original check for manual cards without contact)
    if (!form.id && !form.contact_id) {
      const isDuplicate = cards.some(c => c.title === form.title && c.column === form.column && c.board === board);
      if (isDuplicate) {
        alert(`A card with the title "${form.title}" already exists in the "${form.column}" column.`);
        return;
      }
    }

    if (form.id) {
      const updated = await ws.update("KanbanCard", form.id, form);
      setCards(prev => prev.map(c => c.id === form.id ? updated : c));
    } else {
      const created = await ws.create("KanbanCard", { ...form, board, order: 0 });
      setCards(prev => [created, ...prev]);
    }
    setModal(null);
  };

  const handleDelete = async (id) => {
    await ws.delete("KanbanCard", id);
    setCards(prev => prev.filter(c => c.id !== id));
    setModal(null);
  };

  const getColCards = (col) =>
    cards.filter(c => c.column === col).sort((a, b) => (a.order || 0) - (b.order || 0));

  const renameColumn = (index, newName) => {
    if (!newName.trim()) return;
    const oldName = cols[index];
    const trimmed = newName.trim();
    const updated = { ...columns, [board]: cols.map((c, i) => i === index ? trimmed : c) };
    setColumns(updated);
    saveColumns(updated);
    // Sync the linked Opportunity's pipeline_stage too — otherwise load() sees the
    // card on the new column but the opp still on the old name and resets the card
    // back, making the renamed phase "come back" or the card disappear.
    const affected = cards.filter(c => c.column === oldName);
    affected.forEach(c => {
      ws.update("KanbanCard", c.id, { column: trimmed }).catch(() => {});
      if (c.contact_id) {
        ws.filter("Opportunity", { contact_id: c.contact_id, board }).then(opps => {
          const match = (opps || []).find(o => o.pipeline_stage === oldName);
          if (match) ws.update("Opportunity", match.id, { pipeline_stage: trimmed }).catch(() => {});
        }).catch(() => {});
      }
    });
    setCards(prev => prev.map(c => c.column === oldName ? { ...c, column: trimmed } : c));
    setEditingCol(null);
  };

  const deleteColumn = (index) => {
    const colName = cols[index];
    if (!confirm(`Delete column "${colName}"? Cards in it will be moved to the first column.`)) return;
    const firstCol = cols.find((_, i) => i !== index);
    const updated = { ...columns, [board]: cols.filter((_, i) => i !== index) };
    setColumns(updated);
    saveColumns(updated);
    if (firstCol) {
      // Move cards to the first remaining column AND update the linked Opportunity
      // pipeline_stage so load() doesn't move the card back to the deleted phase.
      const affected = cards.filter(c => c.column === colName);
      affected.forEach(c => {
        ws.update("KanbanCard", c.id, { column: firstCol }).catch(() => {});
        if (c.contact_id) {
          ws.filter("Opportunity", { contact_id: c.contact_id, board }).then(opps => {
            const match = (opps || []).find(o => o.pipeline_stage === colName);
            if (match) ws.update("Opportunity", match.id, { pipeline_stage: firstCol }).catch(() => {});
          }).catch(() => {});
        }
      });
      setCards(prev => prev.map(c => c.column === colName ? { ...c, column: firstCol } : c));
    }
  };

  const addColumn = () => {
    if (!newColName.trim()) return;
    const name = newColName.trim();
    sessionAddedRef.current[board] = [...(sessionAddedRef.current[board] || []), name];
    const updated = { ...columns, [board]: [...cols, name] };
    setColumns(updated);
    saveColumns(updated);
    saveColumnsToDB(updated); // persist new phase immediately
    setNewColName("");
    setAddingCol(false);
  };

  return (
    <div className="p-6 h-full flex flex-col gap-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Columns className="w-6 h-6 text-primary" />
          <h1 className="text-3xl font-syne font-bold">Kanban</h1>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          {allBoards.map(b => (
            <button key={b.key} onClick={() => setBoard(b.key)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${board === b.key ? "bg-primary text-white shadow-md shadow-primary/20" : "bg-card border border-border text-muted-foreground hover:bg-muted"}`}>
              {b.name}
            </button>
          ))}
          <button onClick={() => setShowPipelineManager(true)} className="p-2 rounded-xl border border-border text-muted-foreground hover:text-foreground hover:bg-muted transition-all" title="Manage Pipelines">
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ColorLegend colors={colorLegend} />
      {loading ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {cols.map(c => <div key={c} className="w-60 flex-shrink-0 h-48 bg-muted rounded-2xl animate-pulse" />)}
        </div>
      ) : (
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-2 overflow-x-auto pb-4 items-start">
            {cols.map((col, index) => (
              <div key={col} className="flex flex-col w-64 flex-shrink-0 group/col">
                <div className="flex items-center justify-between mb-3 px-1">
                  {editingCol?.index === index ? (
                    <div className="flex items-center gap-1 flex-1">
                      <input
                        autoFocus
                        value={editingCol.value}
                        onChange={e => setEditingCol({ ...editingCol, value: e.target.value })}
                        onKeyDown={e => { if (e.key === "Enter") renameColumn(index, editingCol.value); if (e.key === "Escape") setEditingCol(null); }}
                        className="flex-1 text-sm font-semibold px-2 py-0.5 bg-background border border-primary rounded-lg focus:outline-none"
                      />
                      <button onClick={() => renameColumn(index, editingCol.value)} className="p-1 text-green-600 hover:text-green-700"><Check className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setEditingCol(null)} className="p-1 text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <span className="font-semibold text-sm truncate">{col}</span>
                      <span className="text-xs bg-muted text-muted-foreground rounded-full px-2 py-0.5 font-medium flex-shrink-0">{getColCards(col).length}</span>
                      <div className="hidden group-hover/col:flex items-center gap-0.5 ml-auto flex-shrink-0">
                        <button onClick={() => moveColumn(index, -1)} disabled={index === 0} className="p-1 rounded hover:bg-muted text-muted-foreground disabled:opacity-30"><ChevronLeft className="w-3 h-3" /></button>
                        <button onClick={() => moveColumn(index, 1)} disabled={index === cols.length - 1} className="p-1 rounded hover:bg-muted text-muted-foreground disabled:opacity-30"><ChevronRight className="w-3 h-3" /></button>
                        <PhaseInfoPopover phase={col} description={phaseDescs[col] || ""} onSave={(text) => { const m = { ...phaseDescs, [col]: text }; setPhaseDescs(m); savePhaseDescriptions(board, m); }} />
                        <button onClick={() => setEditingCol({ index, value: col })} className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"><Pencil className="w-3 h-3" /></button>
                        <button onClick={() => deleteColumn(index)} className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                      </div>
                    </div>
                  )}
                  {editingCol?.index !== index && (
                    <button onClick={() => setModal({ column: col })} className="p-1 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors flex-shrink-0">
                      <Plus className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <KanbanColumn
                  column={col}
                  cards={getColCards(col)}
                  onAddCard={() => setModal({ column: col })}
                  onCardClick={setModal}
                  onContactClick={async (card) => { if (card.contact_id) { const opps = await ws.filter("Opportunity", { contact_id: card.contact_id, board: card.board || board }).catch(() => []); navigate(opps?.[0] ? `/add-lead?id=${card.contact_id}&opp=${opps[0].id}` : `/add-lead?id=${card.contact_id}`); } }}
                  onEditActivity={(act) => setEditActivity(act)}
                  onActivityClick={(act) => setEditActivity(act)}
                  onActivityCompleteAndNew={(act) => setEditActivity(act)}
                  onDeleteCard={(card) => handleDelete(card.id)}
                  onColorChange={handleColorChange}
                  onCreateActivity={handleCreateActivity}
                  activePopup={activePopup}
                  onSetActivePopup={setActivePopup}
                  hideHeader
                />
              </div>
            ))}

            <div className="w-64 flex-shrink-0">
              {addingCol ? (
                <div className="bg-card border border-border rounded-xl p-3 space-y-2">
                  <input
                    autoFocus
                    value={newColName}
                    onChange={e => setNewColName(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") addColumn(); if (e.key === "Escape") setAddingCol(false); }}
                    placeholder="Column name..."
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                  <div className="flex gap-2">
                    <button onClick={addColumn} className="flex-1 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Add</button>
                    <button onClick={() => { setAddingCol(false); setNewColName(""); }} className="flex-1 py-1.5 border border-border rounded-lg text-xs hover:bg-muted">Cancel</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => setAddingCol(true)}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-border text-muted-foreground hover:text-foreground hover:border-primary hover:bg-primary/5 transition-all text-sm">
                  <Plus className="w-4 h-4" /> Add Phase
                </button>
              )}
            </div>
          </div>
        </DragDropContext>
      )}

      {modal !== null && (
        <KanbanCardModal
          card={modal?.id ? modal : null}
          columns={cols}
          onSave={handleSave}
          onDelete={handleDelete}
          onClose={() => setModal(null)}
        />
      )}

      {createTodoFor && (
        <TodoModal
          contactId={createTodoFor.contactId}
          contactName={createTodoFor.contactName}
          onClose={() => setCreateTodoFor(null)}
          onSave={() => { setCreateTodoFor(null); load(); }}
        />
      )}
      {editActivity && (
        <ActivityDetailModal
          activity={editActivity}
          contactId={editActivity.contact_id}
          contactName={editActivity.contact_name}
          onClose={() => setEditActivity(null)}
          onUpdated={() => { setEditActivity(null); load(); }}
        />
      )}

      {lostModal && (
        <LostPhaseConfirmModal
          contactId={lostModal.contactId}
          contactName={lostModal.contactName}
          openItems={lostModal.openItems}
          onConfirm={() => { setLostModal(null); load(); }}
          onClose={() => setLostModal(null)}
        />
      )}

      {showPipelineManager && (
        <PipelineManagerModal onClose={() => setShowPipelineManager(false)} />
      )}
    </div>
  );
}