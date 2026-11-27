import { useState, useCallback, useRef, useLayoutEffect, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { ChevronLeft, Mail, Clock, GitBranch, Tag as TagIcon, Clipboard, Trash2, Play, Zap, Check, Plus, Sparkles, Calendar, ListTodo, MessageSquareReply } from "lucide-react";
import WorkflowNodeBody from "@/components/workflows/WorkflowNodeBody";
import WorkflowGlossary from "@/components/workflows/WorkflowGlossary";
import IfThenActivityPanel from "@/components/workflows/IfThenActivityPanel";

const TRIGGERS = [
  { value: "manual", label: "Manual / On Demand" },
  { value: "new_contact", label: "New Contact Added" },
  { value: "pipeline_stage_change", label: "Pipeline Stage Change" },
  { value: "meeting_completed", label: "Meeting Completed" },
  { value: "task_completed", label: "Task Completed" },
  { value: "call_no_answer", label: "Call Session — No Answer (Next without Spoke To)" },
  { value: "call_voicemail", label: "Call Session — Voicemail Left (Next after VM)" },
  { value: "call_spoke_to", label: "Call Session — Spoke To" },
  { value: "call_made", label: "Call Session — Any Call Made (Next Call)" },
  { value: "deck_viewed", label: "Deck is Viewed" },
  { value: "deck_completed", label: "Deck is Completed" },
  { value: "lead_captured", label: "Lead is Captured" },
  { value: "form_submitted", label: "Form is Submitted" },
  { value: "schedule", label: "Scheduled" },
];
const CATEGORIES = [
  { value: "crm", label: "CRM" }, { value: "website", label: "Website" },
  { value: "publication", label: "Publication" }, { value: "scheduled", label: "Scheduled" }, { value: "custom", label: "Custom" },
];
const STEP_TYPES = [
  { type: "email", icon: Mail, label: "Send Email", color: "text-blue-600 bg-blue-50", accent: "border-l-blue-400" },
  { type: "wait", icon: Clock, label: "Wait", color: "text-orange-600 bg-orange-50", accent: "border-l-orange-400" },
  { type: "if_then", icon: GitBranch, label: "If / Then", color: "text-purple-600 bg-purple-50", accent: "border-l-purple-400" },
  { type: "tag", icon: TagIcon, label: "Add Tag", color: "text-emerald-600 bg-emerald-50", accent: "border-l-emerald-400" },
  { type: "internal", icon: Clipboard, label: "Internal Note", color: "text-gray-600 bg-gray-50", accent: "border-l-gray-400" },
  { type: "review_request", icon: Clipboard, label: "Review Request", color: "text-amber-600 bg-amber-50", accent: "border-l-amber-400" },
  { type: "ai", icon: Sparkles, label: "AI Action", color: "text-purple-600 bg-purple-50 dark:bg-purple-950/30", accent: "border-l-purple-400" },
  { type: "calendar_event", icon: Calendar, label: "Calendar Event", color: "text-teal-600 bg-teal-50 dark:bg-teal-950/30", accent: "border-l-teal-400" },
  { type: "task", icon: ListTodo, label: "Create Task", color: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/30", accent: "border-l-indigo-400" },
  { type: "ai_reply", icon: MessageSquareReply, label: "AI Reply + Rank", color: "text-pink-600 bg-pink-50 dark:bg-pink-950/30", accent: "border-l-pink-400" },
];
const TRIGGER_ID = "__trigger__";
const NODE_W = 240;
const NODE_H = 96; // approximate; real height measured at runtime

const newStep = (type, pos) => {
  const ns = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, pos: pos, next_ids: [] };
  if (type === "email") Object.assign(ns, { template_id: "", template_name: "", subject: "", body: "" });
  if (type === "wait") Object.assign(ns, { delay_hours: 24, delay_label: "" });
  if (type === "if_then") Object.assign(ns, { condition_type: "", condition_value: "", then_action: "", then_template_id: "", then_tag: "", then_wait_hours: 24, then_note: "" });
  if (type === "tag") ns.tag_name = "";
  if (type === "internal") ns.note = "";
  if (type === "review_request") Object.assign(ns, { listing_id: "", listing_name: "", platform: "google", method: "email", subject: "How did we do?", body: "" });
  if (type === "ai") Object.assign(ns, { ai_action: "generate_email", ai_prompt: "", subject: "", body: "" });
  if (type === "calendar_event") Object.assign(ns, { calendar_title: "", calendar_type: "Task", calendar_offset_hours: 24, calendar_duration: 30, calendar_note: "" });
  if (type === "task") Object.assign(ns, { task_title: "", task_due_hours: 24, task_priority: "medium", task_note: "" });
  if (type === "ai_reply") Object.assign(ns, { ai_reply_action: "both", ai_reply_prompt: "" });
  return ns;
};

// Assign a position to any step missing one (layered vertical layout, no overlap).
function ensureLayout(steps) {
  const ids = new Set(steps.map(s => s.id));
  const incoming = new Set();
  steps.forEach(s => (s.next_ids || []).forEach(id => { if (ids.has(id)) incoming.add(id); }));
  const roots = steps.filter(s => !incoming.has(s.id));
  const placed = new Set();
  const out = steps.map(s => ({ ...s, pos: s.pos ? { ...s.pos } : null, next_ids: [...(s.next_ids || [])] }));
  const byId = new Map(out.map(s => [s.id, s]));
  const place = (list, depth) => {
    list.forEach((s, i) => {
      if (placed.has(s.id)) return;
      s.pos = { x: 60 + i * (NODE_W + 60), y: 200 + depth * 170 };
      placed.add(s.id);
    });
  };
  place(roots, 0);
  let frontier = roots.flatMap(r => (r.next_ids || []).map(id => byId.get(id)).filter(Boolean));
  let depth = 1;
  while (frontier.length) {
    place(frontier, depth);
    const next = frontier.flatMap(r => (r.next_ids || []).map(id => byId.get(id)).filter(Boolean).filter(x => !placed.has(x.id)));
    frontier = next; depth++;
  }
  out.forEach((s, i) => { if (!placed.has(s.id)) s.pos = s.pos || { x: 60 + i * 40, y: 200 + depth * 170 }; });
  return out;
}

const triggerPosKey = (id) => `wf_triggerpos_${id || "new"}`;
const loadTriggerPos = (id) => {
  try { const v = JSON.parse(localStorage.getItem(triggerPosKey(id))); if (v && typeof v.x === "number") return v; } catch {}
  return { x: 60, y: 20 };
};

export default function WorkflowEditor({ automation, templates, user, onSave, onBack, onRun, onToggle, isApproved }) {
  const [name, setName] = useState(automation?.name || "");
  const [trigger, setTrigger] = useState(automation?.trigger || "manual");
  const [category, setCategory] = useState(automation?.category || "custom");
  const [steps, setSteps] = useState(() => ensureLayout((automation?.steps || []).map(s => ({ ...s, pos: s.pos || null, next_ids: [...(s.next_ids || [])] }))));
  const [triggerPos, setTriggerPos] = useState(() => loadTriggerPos(automation?.id));
  const [replyBehavior, setReplyBehavior] = useState(automation?.reply_behavior || "stop_and_review");
  const [stopConditions, setStopConditions] = useState(automation?.stop_conditions || ["lost", "not_interested", "not_good_fit"]);
  const [running, setRunning] = useState(false);
  const [drag, setDrag] = useState(null); // {id, startClientX, startClientY, startX, startY}
  const [connecting, setConnecting] = useState(null); // {fromId, fromSide}
  const [mouse, setMouse] = useState(null);
  const [anchors, setAnchors] = useState({});
  const [listings, setListings] = useState([]);
  const innerRef = useRef(null);

  const triggerLabel = TRIGGERS.find(t => t.value === trigger)?.label || trigger;

  const measure = useCallback(() => {
    const inner = innerRef.current;
    if (!inner) return;
    const iRect = inner.getBoundingClientRect();
    const at = (el) => {
      const r = el.getBoundingClientRect();
      return {
        top: { x: r.left - iRect.left + r.width / 2, y: r.top - iRect.top },
        bottom: { x: r.left - iRect.left + r.width / 2, y: r.bottom - iRect.top },
        left: { x: r.left - iRect.left, y: r.top - iRect.top + r.height / 2 },
        right: { x: r.right - iRect.left, y: r.top - iRect.top + r.height / 2 },
        w: r.width, h: r.height,
      };
    };
    const next = {};
    const tEl = inner.querySelector(`[data-node-id="${TRIGGER_ID}"]`);
    if (tEl) next[TRIGGER_ID] = at(tEl);
    steps.forEach(s => {
      const el = inner.querySelector(`[data-node-id="${CSS.escape(s.id)}"]`);
      if (el) next[s.id] = at(el);
    });
    setAnchors(next);
  }, [steps]);

  useLayoutEffect(() => { measure(); }, [steps, measure, drag, connecting, mouse, triggerPos]);

  useEffect(() => { base44.entities.BusinessListing.list("-updated_date", 200).then(setListings).catch(() => {}); }, []);

  // Edges: trigger → rootless actions; plus each step's next_ids.
  const incomingIds = new Set();
  steps.forEach(s => (s.next_ids || []).forEach(id => incomingIds.add(id)));
  const rootless = steps.filter(s => !incomingIds.has(s.id));
  const edges = [];
  rootless.forEach(s => edges.push({ from: TRIGGER_ID, to: s.id, auto: true }));
  steps.forEach(s => (s.next_ids || []).forEach(to => edges.push({ from: s.id, to })));

  // Drag (trigger or any action card by its header)
  useEffect(() => {
    if (!drag) return;
    const move = (e) => {
      const nx = Math.max(0, drag.startX + (e.clientX - drag.startClientX));
      const ny = Math.max(0, drag.startY + (e.clientY - drag.startClientY));
      if (drag.id === TRIGGER_ID) setTriggerPos({ x: nx, y: ny });
      else setSteps(prev => prev.map(s => s.id === drag.id ? { ...s, pos: { x: nx, y: ny } } : s));
    };
    const up = () => {
      if (drag.id === TRIGGER_ID) localStorage.setItem(triggerPosKey(automation?.id), JSON.stringify({ x: Math.round(drag.startX + 0), y: Math.round(drag.startY + 0) }));
      setDrag(null);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
  }, [drag, automation?.id]);

  // Connecting: track pointer, finish on pointerup over a target node
  useEffect(() => {
    if (!connecting) { setMouse(null); return; }
    const move = (e) => {
      const inner = innerRef.current; if (!inner) return;
      const r = inner.getBoundingClientRect();
      setMouse({ x: e.clientX - r.left, y: e.clientY - r.top });
    };
    const up = (e) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const nodeEl = el?.closest("[data-node-id]");
      const targetId = nodeEl?.getAttribute("data-node-id");
      if (targetId && targetId !== connecting.fromId) {
        if (connecting.fromId === TRIGGER_ID) {
          // Make target a start node: strip its incoming edges so it becomes rootless (trigger→it).
          if (targetId !== TRIGGER_ID) {
            setSteps(prev => prev.map(s => ({ ...s, next_ids: (s.next_ids || []).filter(id => id !== targetId) })));
          }
        } else if (targetId !== TRIGGER_ID) {
          // Re-parent: target keeps a SINGLE incoming edge (from `from`). Remove it from every other parent
          // so dragging a card to a new parent cleanly moves it instead of leaving dangling wires.
          setSteps(prev => prev.map(s => {
            if (s.id === connecting.fromId) {
              return { ...s, next_ids: [...new Set([...(s.next_ids || []), targetId])] };
            }
            if (s.id !== targetId && (s.next_ids || []).includes(targetId)) {
              return { ...s, next_ids: (s.next_ids || []).filter(id => id !== targetId) };
            }
            return s;
          }));
        }
      }
      setConnecting(null);
    };
    const esc = (e) => { if (e.key === "Escape") setConnecting(null); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("keydown", esc); };
  }, [connecting]);

  const startDrag = (e, id, pos) => {
    e.stopPropagation();
    setDrag({ id, startClientX: e.clientX, startClientY: e.clientY, startX: pos.x, startY: pos.y });
  };
  const startConnect = (e, id, side) => {
    e.stopPropagation();
    e.preventDefault();
    setConnecting({ fromId: id, fromSide: side });
  };
  const cancelConnect = () => setConnecting(null);
  const removeEdge = (e, fromId, toId) => {
    e.stopPropagation();
    if (fromId === TRIGGER_ID) return; // auto edge (trigger→start) isn't deletable; re-parent the card to detach it
    // Deleting a wire makes the downstream card rootless, so it auto-reattaches to the trigger (never lost).
    setSteps(prev => prev.map(s => s.id === fromId ? { ...s, next_ids: (s.next_ids || []).filter(id => id !== toId) } : s));
  };

  const addStep = (type) => {
    setSteps(prev => {
      // Chain the new card after the most recent leaf (a card with no outgoing wires),
      // so adding cards in order builds a linear sequence automatically.
      const leaf = [...prev].reverse().find(s => (s.next_ids || []).length === 0) || prev[prev.length - 1];
      const parentPos = leaf?.pos || { x: 60, y: 200 };
      const pos = { x: parentPos.x, y: parentPos.y + 170 };
      const ns = newStep(type, pos);
      const updated = [...prev];
      if (leaf) {
        const idx = updated.findIndex(s => s.id === leaf.id);
        updated[idx] = { ...updated[idx], next_ids: [...new Set([...(updated[idx].next_ids || []), ns.id])] };
      }
      updated.push(ns);
      return updated;
    });
  };
  const updateStep = (id, u) => setSteps(prev => prev.map(s => s.id === id ? u : s));
  const removeStep = (id) => {
    // Splice: the removed card's parent adopts its children, so the chain stays connected.
    setSteps(prev => {
      const target = prev.find(s => s.id === id);
      const children = target?.next_ids || [];
      return prev
        .filter(s => s.id !== id)
        .map(s => ((s.next_ids || []).includes(id))
          ? { ...s, next_ids: [...new Set([...(s.next_ids || []).filter(x => x !== id), ...children])] }
          : s);
    });
  };

  const save = () => {
    if (!name.trim()) return;
    onSave({ ...automation, name, trigger, category, steps, reply_behavior: replyBehavior, stop_conditions: stopConditions, status: automation?.status || "paused", review_status: automation?.review_status || "pending" });
  };

  const isActive = automation?.status === "active" && isApproved;

  const maxX = Math.max(NODE_W * 2, triggerPos.x + NODE_W, ...steps.map(s => (s.pos?.x || 0) + NODE_W));
  const maxY = Math.max(360, triggerPos.y + 120, ...steps.map(s => (s.pos?.y || 0) + 200));
  const innerW = Math.min(3200, maxX + 200);
  const innerH = Math.min(2200, maxY + 200);

  const edgePath = (from, to) => {
    const a = anchors[from], b = anchors[to];
    if (!a || !b) return "";
    // pick anchors based on relative position
    const aBottom = a.bottom, bTop = b.top;
    const sx = aBottom.x, sy = aBottom.y, tx = bTop.x, ty = bTop.y;
    const dy = Math.max(28, Math.abs(ty - sy) / 2);
    return `M ${sx} ${sy} C ${sx} ${sy + dy} ${tx} ${ty - dy} ${tx} ${ty}`;
  };
  const pendingPath = () => {
    if (!connecting || !mouse) return "";
    const a = anchors[connecting.fromId];
    if (!a) return "";
    const s = a[connecting.fromSide] || a.bottom;
    const tx = mouse.x, ty = mouse.y;
    const dy = Math.max(28, Math.abs(ty - s.y) / 2);
    return `M ${s.x} ${s.y} C ${s.x} ${s.y + dy} ${tx} ${ty - dy} ${tx} ${ty}`;
  };

  return (
    <div className="h-screen bg-muted/30 flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border bg-card flex-shrink-0">
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"><ChevronLeft className="w-4 h-4" /> Back to Workflows</button>
        <div className="flex items-center gap-2">
          {connecting && <span className="text-xs text-muted-foreground hidden sm:block">Release on a card to connect · Esc to cancel</span>}
          <button onClick={save} disabled={!name.trim()} className="flex items-center gap-1.5 px-4 py-1.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50"><Check className="w-4 h-4" /> Save</button>
        </div>
      </div>

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Canvas */}
        <div
          className="flex-1 overflow-auto relative"
          style={{ backgroundImage: "radial-gradient(circle, hsl(var(--border)) 1px, transparent 1px)", backgroundSize: "20px 20px" }}
          onPointerDown={(e) => { if (e.target === e.currentTarget) cancelConnect(); }}
          tabIndex={0}
        >
          {/* Add-action palette */}
          <div className="sticky top-3 left-3 z-20 inline-flex flex-wrap gap-1.5 bg-card/90 backdrop-blur border border-border rounded-xl p-1.5 shadow-sm m-3 w-fit">
            <span className="text-[10px] font-semibold text-muted-foreground uppercase self-center px-1">Add</span>
            {STEP_TYPES.map(({ type, icon: Icon, label }) => (
              <button key={type} onClick={() => addStep(type)} className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-border rounded-lg bg-card hover:bg-muted transition-colors">
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>

          <div ref={innerRef} className="relative" style={{ width: innerW, height: innerH }} onPointerDown={(e) => { if (e.target === e.currentTarget) cancelConnect(); }}>
            {/* Edges */}
            <svg className="absolute inset-0 pointer-events-none" style={{ width: innerW, height: innerH }}>
              <defs>
                <marker id="arrow" markerWidth="10" markerHeight="10" refX="6" refY="5" orient="auto">
                  <path d="M0,0 L10,5 L0,10 z" fill="hsl(var(--primary))" />
                </marker>
              </defs>
              {edges.map((ed, i) => (
                <Edge key={i} d={edgePath(ed.from, ed.to)} auto={ed.auto} onDelete={(e) => removeEdge(e, ed.from, ed.to)} />
              ))}
              {connecting && <path d={pendingPath()} fill="none" stroke="hsl(var(--primary))" strokeWidth={2} strokeDasharray="5 4" opacity={0.8} />}
            </svg>

            {/* Trigger node */}
            <div
              data-node-id={TRIGGER_ID}
              className="absolute"
              style={{ left: triggerPos.x, top: triggerPos.y, width: NODE_W }}
            >
              <div className="rounded-xl border-2 border-primary/40 bg-card shadow-sm overflow-hidden">
                <div
                  onPointerDown={(e) => startDrag(e, TRIGGER_ID, triggerPos)}
                  className="px-3 py-1.5 bg-primary/10 flex items-center justify-between cursor-grab active:cursor-grabbing"
                >
                  <span className="text-[10px] font-bold text-primary uppercase tracking-wide">Trigger</span>
                  <Zap className="w-3.5 h-3.5 text-primary" />
                </div>
                <div className="flex items-center gap-2.5 px-3 py-2.5">
                  <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0"><Zap className="w-4 h-4 text-white" /></div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold truncate">{triggerLabel}</p>
                    <select value={trigger} onChange={e => setTrigger(e.target.value)} className="text-[11px] text-muted-foreground bg-transparent border-none p-0 m-0 focus:outline-none cursor-pointer -mt-0.5 w-full">
                      {TRIGGERS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </div>
                </div>
              </div>
              <Handle side="bottom" onPointerDown={(e) => startConnect(e, TRIGGER_ID, "bottom")} title="Drag to a card to start it from the trigger" />
            </div>

            {/* Action nodes */}
            {steps.map((s, i) => {
              const st = STEP_TYPES.find(x => x.type === s.type);
              const Icon = st?.icon || Clipboard;
              const pos = s.pos || { x: 60, y: 200 };
              const isConnectTarget = connecting && connecting.fromId !== s.id;
              return (
                <div
                  key={s.id}
                  data-node-id={s.id}
                  className="absolute"
                  style={{ left: pos.x, top: pos.y, width: NODE_W }}
                >
                  <div className={`rounded-xl border border-border bg-card shadow-md border-l-4 ${st?.accent || ""} overflow-hidden ${isConnectTarget ? "ring-2 ring-primary/50" : ""}`}>
                    <div
                      onPointerDown={(e) => { if (!connecting) startDrag(e, s.id, pos); }}
                      className="flex items-center gap-2 px-3 py-2 bg-muted/30 border-b border-border cursor-grab active:cursor-grabbing"
                    >
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${st?.color || "bg-muted"}`}><Icon className="w-3.5 h-3.5" /></div>
                      <span className="text-xs font-semibold flex-1 truncate">{st?.label || s.type}</span>
                      <span className="text-[10px] text-muted-foreground">#{i + 1}</span>
                      <button onClick={(e) => { e.stopPropagation(); removeStep(s.id); }} className="p-1 rounded hover:bg-destructive/10"><Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" /></button>
                    </div>
                    <div className="p-3 pb-4">
                      <WorkflowNodeBody step={s} templates={templates} listings={listings} automationName={name} onChange={(u) => updateStep(s.id, u)} />
                    </div>
                  </div>
                  <Handle side="top" onPointerDown={(e) => startConnect(e, s.id, "top")} title="Connection target — drag from another card's bottom dot to connect here" />
                  <Handle side="bottom" onPointerDown={(e) => startConnect(e, s.id, "bottom")} title="Drag to another card's top dot to chain in sequence" />
                  <Handle side="left" onPointerDown={(e) => startConnect(e, s.id, "left")} title="Connection target — drag from another card's right dot to branch sideways" />
                  <Handle side="right" onPointerDown={(e) => startConnect(e, s.id, "right")} title="Drag to another card's left dot to branch sideways" />
                </div>
              );
            })}
          </div>
        </div>

        {/* Right sidebar */}
        <div className="lg:w-80 border-t lg:border-t-0 lg:border-l border-border bg-card flex-shrink-0 overflow-y-auto">
          <div className="p-4 space-y-4">
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Name</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Workflow name" className="w-full mt-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-semibold text-muted-foreground uppercase">Category</label>
                <select value={category} onChange={e => setCategory(e.target.value)} className="w-full mt-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
                  {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-muted-foreground uppercase">Created by</label>
                <p className="text-xs text-muted-foreground mt-1.5 truncate">{user?.email || "you"}</p>
              </div>
            </div>

            <div className="flex items-center justify-between p-2.5 bg-muted/40 rounded-lg">
              <span className="text-xs font-medium">Active</span>
              {isApproved ? (
                <button onClick={() => onToggle({ ...automation, name, trigger, category, steps })} className={`relative w-9 h-5 rounded-full transition-colors ${isActive ? "bg-primary" : "bg-muted"}`}>
                  <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${isActive ? "translate-x-4" : ""}`} />
                </button>
              ) : (
                <span className="text-[10px] text-amber-600 font-medium px-2 py-0.5 bg-amber-50 rounded">Pending review</span>
              )}
            </div>

            <button onClick={async () => { setRunning(true); await onRun({ ...automation, name, trigger, category, steps }); setRunning(false); }} disabled={running} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted disabled:opacity-50">
              {running ? <Clock className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />} Run now
            </button>

            <div className="grid grid-cols-2 gap-2">
              <div className="border border-border rounded-lg p-2.5">
                <p className="text-[10px] text-muted-foreground uppercase">Success rate</p>
                <p className="text-sm font-semibold mt-0.5">{automation?.completed_count || automation?.enrolled_count ? `${Math.round(((automation.completed_count || 0) / Math.max(automation.enrolled_count || 1, 1)) * 100)}%` : "—"}</p>
              </div>
              <div className="border border-border rounded-lg p-2.5">
                <p className="text-[10px] text-muted-foreground uppercase">Avg. runtime</p>
                <p className="text-sm font-semibold mt-0.5">—</p>
              </div>
            </div>

            <div>
              <p className="font-semibold text-xs mb-1.5">Run history</p>
              <div className="text-center py-6 text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                {automation?.last_sent ? `Last run ${new Date(automation.last_sent).toLocaleString()}` : "No runs yet"}
              </div>
            </div>

            {/* Reply Behavior */}
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">When Contact Replies</label>
              <select value={replyBehavior} onChange={e => setReplyBehavior(e.target.value)} className="w-full mt-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
                <option value="stop_and_review">Stop & create activity (default)</option>
                <option value="stop_silently">Stop silently</option>
                <option value="continue">Continue running</option>
                <option value="notify_only">Notify but don't stop</option>
              </select>
            </div>

            {/* Stop Conditions */}
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide">Stop Conditions</label>
              <p className="text-[10px] text-muted-foreground mt-0.5">Halt the workflow before each step if any of these happen:</p>
              <div className="space-y-1 mt-1">
                {[{ key: "lost", label: "Moved to Lost phase" }, { key: "not_interested", label: "Not Interested button clicked" }, { key: "not_good_fit", label: "Not a Good Fit button clicked" }, { key: "do_not_call", label: "Flagged Do Not Call" }].map(c => (
                  <label key={c.key} className="flex items-center gap-1.5 text-xs cursor-pointer">
                    <input type="checkbox" checked={stopConditions.includes(c.key)} onChange={e => {
                      if (e.target.checked) setStopConditions([...stopConditions, c.key]);
                      else setStopConditions(stopConditions.filter(x => x !== c.key));
                    }} className="w-3.5 h-3.5" />
                    <span>{c.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <IfThenActivityPanel automationId={automation?.id} automationName={name} />
            <WorkflowGlossary />
          </div>
        </div>
      </div>
    </div>
  );
}

function Handle({ side, onPointerDown, title }) {
  const pos = {
    top: "left-1/2 -translate-x-1/2 -top-2",
    bottom: "left-1/2 -translate-x-1/2 -bottom-2",
    left: "top-1/2 -translate-y-1/2 -left-2",
    right: "top-1/2 -translate-y-1/2 -right-2",
  }[side];
  return (
    <div
      onPointerDown={onPointerDown}
      className={`absolute ${pos} w-4 h-4 rounded-full bg-card border-2 border-primary shadow-sm transition-transform cursor-crosshair hover:scale-125 hover:ring-4 hover:ring-primary/25`}
      title={title || "Drag to another card to connect"}
    />
  );
}

function Edge({ d, auto, onDelete }) {
  const [hover, setHover] = useState(false);
  return (
    <g className="pointer-events-auto" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <path d={d} fill="none" stroke={hover && !auto ? "hsl(var(--destructive))" : "hsl(var(--primary))"} strokeWidth={hover && !auto ? 3 : 2} markerEnd="url(#arrow)" opacity={auto ? 0.6 : hover ? 1 : 0.75} />
      {!auto && <path d={d} fill="none" stroke="transparent" strokeWidth={16} style={{ cursor: "pointer" }} onClick={onDelete} />}
    </g>
  );
}