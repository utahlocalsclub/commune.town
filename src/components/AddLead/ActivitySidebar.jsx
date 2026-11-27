import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Calendar, Mail, ListTodo, Clock, Send, Phone, Voicemail,
  MessageSquare, Zap, Tag, CheckSquare, FileText, Plus, Briefcase, Trash2, ChevronDown, Activity,
  MessageCircle, AlertTriangle, CheckCircle2, Ban, Pencil, Upload, Loader2
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import CreateActivityModal from "./CreateActivityModal";
import ActivityDetailModal from "../ActivityDetailModal";
import PlannedActivities from "./PlannedActivities";
import VoiceInput from "../VoiceInput";
import { getBoardColumns } from "@/lib/kanbanColumns";
import TextMessageModal from "./TextMessageModal";
import TextComposer from "./TextComposer";
import AIAssistBar from "@/components/ai/AIAssistBar";

const TYPE_CONFIG = {
  meeting: { icon: Calendar, color: "text-green-600", label: "Meeting" },
  email: { icon: Mail, color: "text-blue-600", label: "Email" },
  todo: { icon: ListTodo, color: "text-purple-600", label: "Task" },
  call_back: { icon: Clock, color: "text-amber-600", label: "Follow-Up" },
  sequence: { icon: Zap, color: "text-pink-600", label: "Sequence" },
  left_vm: { icon: Voicemail, color: "text-slate-600", label: "Left VM" },
  left_message: { icon: MessageSquare, color: "text-teal-600", label: "Left Message" },
  call: { icon: Phone, color: "text-primary", label: "Call" },
  text: { icon: MessageCircle, color: "text-cyan-600", label: "Text" },
  comm_error: { icon: AlertTriangle, color: "text-red-500", label: "Comm Error" },
  phase: { icon: CheckSquare, color: "text-indigo-600", label: "Phase" },
  priority: { icon: Tag, color: "text-orange-600", label: "Priority" },
  tag: { icon: Tag, color: "text-muted-foreground", label: "Tag" },
  tag_removed: { icon: Tag, color: "text-muted-foreground", label: "Tag Removed" },
  pipeline: { icon: Briefcase, color: "text-indigo-600", label: "Pipeline" },
  media: { icon: FileText, color: "text-cyan-600", label: "Media" },
  note: { icon: FileText, color: "text-muted-foreground", label: "Note" },
};

const NOTE_TYPES = ["note", "call_back"];
// Feed type filter — a compact toggle row next to the "All Activity" title
// (replaces the old second dropdown).
const FEED_TABS = [
  { k: "all", l: "All" },
  { k: "notes", l: "Notes" },
  { k: "activities", l: "Activity" },
  { k: "texting", l: "Texts" },
  { k: "emails", l: "Emails" },
];
const BOARDS = ["deals", "projects", "events"];

// Fetch all Gmail emails (sent + received) for a contact's email address
async function fetchContactEmails(email) {
  if (!email) return [];
  try {
    const res = await base44.functions.invoke("gmailInbox", { action: "contact", email, maxResults: 20 });
    return res?.data?.messages || [];
  } catch { return []; }
}

export default function ActivitySidebar({ topSlot, statusSlot, form, set, logActivity, editId, hasTodo, contactName, onMeeting, onEmail, onTodo, onCallLater,   onRemoveActivity, onOpportunityCreated, opportunities = [], onSequence, oppId, opp, onUpdateOpp, compact = false, collapsible = false, createSignal = 0, wideAtLg = false }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState("all");
  const [noteInput, setNoteInput] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  // Create Activity now lives at the top of the Pipeline section — the card
  // raises this counter to open the same modal from there.
  useEffect(() => { if (createSignal > 0) setShowCreate(true); }, [createSignal]);
  // A call session advances to the next person while this card stays mounted:
  // an open Create Activity window used to follow the user through the list.
  useEffect(() => { setShowCreate(false); }, [editId]);
  const [showText, setShowText] = useState(false);
  const [editActivity, setEditActivity] = useState(null);
  const [creating, setCreating] = useState(false);
  const [oppActivityLogs, setOppActivityLogs] = useState({});
  const [scope, setScope] = useState("all");
  const [dueDateMap, setDueDateMap] = useState({});
  const [editingEntry, setEditingEntry] = useState(null);
  const [editText, setEditText] = useState("");
  const [gmailEmails, setGmailEmails] = useState([]);
  const [gmailLoading, setGmailLoading] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pendingItems, setPendingItems] = useState([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  // Expandable details per feed entry (keyed by entry._key) + live dictation
  // preview so the user sees the words as the mic hears them.
  const [expanded, setExpanded] = useState({});
  const [liveNote, setLiveNote] = useState("");

  // Upload photos/documents from the note composer — lands in this contact's
  // Media box automatically and logs a feed entry.
  const handleActivityUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingMedia(true);
    try {
      const me = await base44.auth.me().catch(() => null);
      const uploaded = [];
      for (const file of files) {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        uploaded.push({ url: file_url, name: file.name, type: file.type, uploaded_at: new Date().toISOString(), uploaded_by: me?.full_name || me?.email || "", uploaded_by_id: me?.id, tags: [] });
      }
      const media = [...(form.media_files || []), ...uploaded];
      const gallery = [...new Set([...(form.gallery_photos || []), ...uploaded.filter(u => (u.type || "").startsWith("image")).map(u => u.url)])];
      set("media_files", media);
      set("gallery_photos", gallery);
      // media_files isn't part of the card autosave payload — persist directly
      if (editId) base44.entities.Contact.update(editId, { media_files: media, gallery_photos: gallery }).catch(() => {});
      logActivity({ type: "media", note: `Uploaded: ${uploaded.map(u => u.name).join(", ")}` });
    } catch (err) {
      console.error("Media upload error:", err);
    } finally {
      setUploadingMedia(false);
      e.target.value = "";
    }
  };

  // Load due dates for activity feed entries (CalendarEvents + TodoItems)
  useEffect(() => {
    if (!editId) { setDueDateMap({}); return; }
    let active = true;
    Promise.all([
      base44.entities.CalendarEvent.filter({ contact_id: editId }).catch(() => []),
      base44.entities.TodoItem.filter({ contact_id: editId }).catch(() => []),
    ]).then(([events, todos]) => {
      if (!active) return;
      const filterByOpp = (list) => opp?.id ? (list || []).filter(r => r.opportunity_id === opp.id) : (list || []);
      const fEvents = filterByOpp(events);
      const fTodos = filterByOpp(todos);
      const map = {};
      fEvents.forEach(e => { if (e.id) { const dt = e.time ? `${e.date}T${e.time}` : (e.date ? `${e.date}T00:00:00` : e.date); map[e.id] = dt || e.date; } });
      fTodos.forEach(t => { if (t.id && t.due_date) map[t.id] = t.due_date; });
      setDueDateMap(map);
      // Store ALL pending items (meetings + tasks, including overdue) for pinning at top of activity feed
      const allPending = [
        ...fEvents.filter(e => e.status === "scheduled").map(e => ({ id: e.id, type: "meeting", title: e.title || "Meeting", date: e.time ? `${e.date}T${e.time}` : e.date, entity: e, entityType: "CalendarEvent" })),
        ...fTodos.filter(t => t.status !== "completed" && t.status !== "cancelled").map(t => ({ id: t.id, type: "task", title: t.title || "Task", date: t.due_date, entity: t, entityType: "TodoItem" })),
      ].sort((a, b) => {
        const aDate = a.date ? new Date(a.date) : new Date(8640000000000000);
        const bDate = b.date ? new Date(b.date) : new Date(8640000000000000);
        return aDate - bDate;
      });
      setPendingItems(allPending);
    });
    return () => { active = false; };
  }, [editId, form.activity_log, form.followup_date, opp?.id, opp?.activity_log]);

  // Load opportunity activity logs
  useEffect(() => {
    if (!opportunities?.length) { setOppActivityLogs({}); return; }
    let active = true;
    const logs = {};
    Promise.all(opportunities.map(o => base44.entities.Opportunity.filter({ id: o.id }).then(r => { if (r?.[0]) logs[o.id] = r[0].activity_log || []; }))).then(() => { if (active) setOppActivityLogs(logs); }).catch(() => {});
    return () => { active = false; };
  }, [JSON.stringify(opportunities?.map(o => o.id)), JSON.stringify(opportunities?.map(o => o.activity_log)), opp?.activity_log]);

  // Reset scope if selected opportunity no longer exists
  useEffect(() => {
    if (scope !== "contact" && scope !== "all" && !opportunities?.find(o => o.id === scope)) setScope("all");
  }, [JSON.stringify(opportunities?.map(o => o.id)), scope]);

  // Fetch Gmail emails (sent + received) for this contact
  useEffect(() => {
    if (!form.email) { setGmailEmails([]); return; }
    let active = true;
    setGmailLoading(true);
    fetchContactEmails(form.email).then(emails => {
      if (active) setGmailEmails(emails);
    }).finally(() => { if (active) setGmailLoading(false); });
    return () => { active = false; };
  }, [form.email, editId, tab === "emails"]);

  // Scope defaults to "all" on every contact card (main, opportunity, pipeline)

  const handleFeedClick = async (entry) => {
    if (!editId || entry.removed) return;
    const oppScope = entry._oppId || (scope !== "contact" ? scope : null);

    // If we have a direct entity reference, use it
    if (entry.entity_id && entry.entity_type) {
      try {
        let entity = null;
        if (entry.entity_type === "CalendarEvent") {
          entity = await base44.entities.CalendarEvent.get(entry.entity_id).catch(() => null);
          if (entity) { setEditActivity({ ...entity, _type: "meeting", _entity: "CalendarEvent" }); return; }
        } else if (entry.entity_type === "TodoItem") {
          entity = await base44.entities.TodoItem.get(entry.entity_id).catch(() => null);
          if (entity) { setEditActivity({ ...entity, _type: "task", _entity: "TodoItem" }); return; }
        } else if (entry.entity_type === "Activity") {
          entity = await base44.entities.Activity.get(entry.entity_id).catch(() => null);
          if (entity) {
            const _type = entity.type === "email" ? "email" : entity.type === "call" ? "call" : "task";
            setEditActivity({ ...entity, _type, _entity: "Activity" }); return;
          }
        }
      } catch (e) { console.error("Entity fetch error:", e); }
    }

    // Fallback: search by timestamp, scoped to contact or opportunity
    try {
      const filterParam = oppScope ? { opportunity_id: oppScope } : { contact_id: editId };
      let entity = null, entityType = "Activity", _type = "task";
      if (entry.type === "meeting" || entry.type === "call_back") {
        const events = await base44.entities.CalendarEvent.filter(oppScope ? { contact_id: editId } : filterParam).catch(() => []);
        entity = events.find(e => (oppScope ? e.opportunity_id === oppScope : true) && Math.abs(new Date(e.created_date) - new Date(entry.timestamp)) < 300000) || events.find(e => oppScope ? e.opportunity_id === oppScope : true);
        entityType = "CalendarEvent"; _type = "meeting";
      } else if (entry.type === "todo") {
        const todos = await base44.entities.TodoItem.filter(filterParam).catch(() => []);
        entity = todos.find(t => Math.abs(new Date(t.created_date) - new Date(entry.timestamp)) < 300000) || todos[0];
        entityType = "TodoItem"; _type = "task";
      } else if (entry.type === "call" || entry.type === "email") {
        const activities = await base44.entities.Activity.filter(filterParam).catch(() => []);
        const targetType = entry.type === "call" ? "call" : "email";
        entity = activities.find(a => a.type === targetType && Math.abs(new Date(a.created_date) - new Date(entry.timestamp)) < 300000);
        if (!entity) entity = activities.find(a => a.type === targetType);
        _type = targetType;
      } else {
        return;
      }
      if (entity) setEditActivity({ ...entity, _type, _entity: entityType });
    } catch (e) { console.error("Feed click error:", e); }
  };

  // After completing/cancelling an activity in a detail modal, the contact's
  // activity_log in the DB changed — pull it back into the card so the feed
  // shows the finished box immediately instead of after a reload.
  const refreshContactLog = async () => {
    if (!editId) return;
    try {
      const c = await base44.entities.Contact.get(editId).catch(() => null);
      if (c) set("activity_log", c.activity_log || []);
    } catch {}
  };

  const addNote = async () => {
    if (!noteInput.trim()) return;
    // Notes always go to the current context: opportunity (if opp active) or contact
    const targetOppId = opp?.id || null;
    if (targetOppId) {
      try {
        const o = opportunities.find(x => x.id === targetOppId);
        const logs = (opp?.id === targetOppId ? opp.activity_log : null) || oppActivityLogs[targetOppId] || o?.activity_log || [];
        const newLog = [...logs, { type: "note", timestamp: new Date().toISOString(), note: noteInput.trim() }];
        await base44.entities.Opportunity.update(targetOppId, { activity_log: newLog });
        setOppActivityLogs(prev => ({ ...prev, [targetOppId]: newLog }));
        if (opp?.id === targetOppId && onUpdateOpp) onUpdateOpp({ activity_log: newLog });
      } catch (e) { console.error(e); }
    } else {
      logActivity({ type: "note", note: noteInput.trim() });
    }
    setNoteInput("");
  };

  const handleEditStart = (entry) => {
    setEditingEntry({ source: entry._source, idx: entry._idx });
    setEditText(entry.note || "");
  };

  const handleEditSave = () => {
    if (!editingEntry) return;
    const { source, idx } = editingEntry;
    if (source === "log") {
      const log = [...(form.activity_log || [])];
      if (log[idx]) {
        log[idx] = { ...log[idx], note: editText.trim() };
        set("activity_log", log);
        if (editId) base44.entities.Contact.update(editId, { activity_log: log }).catch(() => {});
      }
    } else if (source === "ch") {
      const ch = [...(form.call_history || [])];
      if (ch[idx]) {
        ch[idx] = { ...ch[idx], note: editText.trim() };
        set("call_history", ch);
        if (editId) base44.entities.Contact.update(editId, { call_history: ch }).catch(() => {});
      }
    } else if (source === "opp") {
      // Edit opportunity activity_log entry
      const oppId = editingEntry.oppId;
      if (oppId) {
        const logs = [...(getOppLogs(oppId))];
        if (logs[idx]) {
          logs[idx] = { ...logs[idx], note: editText.trim() };
          base44.entities.Opportunity.update(oppId, { activity_log: logs }).catch(() => {});
          setOppActivityLogs(prev => ({ ...prev, [oppId]: logs }));
          if (opp?.id === oppId && onUpdateOpp) onUpdateOpp({ activity_log: logs });
        }
      }
    }
    setEditingEntry(null);
    setEditText("");
  };

  const handleRemoveOppActivity = async (entry) => {
    if (!entry._oppId) return;
    try {
      const logs = getOppLogs(entry._oppId);
      const newLog = logs.map((e, i) => i === entry._idx ? { ...e, removed: true } : e);
      await base44.entities.Opportunity.update(entry._oppId, { activity_log: newLog });
      setOppActivityLogs(prev => ({ ...prev, [entry._oppId]: newLog }));
      if (opp?.id === entry._oppId && onUpdateOpp) onUpdateOpp({ activity_log: newLog });
    } catch (e) { console.error(e); }
  };

  const getOppLogs = (oppId) => {
    if (opp?.id === oppId) return opp.activity_log || [];
    const o = opportunities.find(x => x.id === oppId);
    return oppActivityLogs[oppId] || o?.activity_log || [];
  };

  const feed = (() => {
    const items = [];
    if (scope === "all") {
      // Merge contact logs + all opportunity logs
      (form.activity_log || []).forEach((e, i) => items.push({ ...e, _key: `log-${i}`, _source: "log", _idx: i }));
      (form.call_history || []).forEach((e, i) => {
        const isNote = e.note && (form.activity_log || []).some(al => al.note === e.note && al.timestamp === e.timestamp);
        if (!isNote) items.push({ ...e, type: "call", note: e.note || "Call logged", _key: `ch-${i}`, _source: "ch", _idx: i });
      });
      (opportunities || []).forEach(o => {
        const logs = getOppLogs(o.id);
        logs.forEach((e, i) => items.push({ ...e, _key: `opp-${o.id}-${i}`, _source: "opp", _idx: i, _oppId: o.id }));
      });
    } else if (scope !== "contact") {
      const logs = getOppLogs(scope);
      logs.forEach((e, i) => items.push({ ...e, _key: `opp-${i}`, _source: "opp", _idx: i, _oppId: scope }));
    } else {
      (form.activity_log || []).forEach((e, i) => items.push({ ...e, _key: `log-${i}`, _source: "log", _idx: i }));
      (form.call_history || []).forEach((e, i) => {
        const isNote = e.note && (form.activity_log || []).some(al => al.note === e.note && al.timestamp === e.timestamp);
        if (!isNote) items.push({ ...e, type: "call", note: e.note || "Call logged", _key: `ch-${i}`, _source: "ch", _idx: i });
      });
    }
    return items.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  })();

  // ONE box per activity: still-pending meetings/tasks already live in the
  // "In Progress" section — don't ALSO render their feed entry (that was the
  // duplicate-card bug). Match by entity link, or — for older contacts whose
  // log entries predate entity links — by creation moment.
  const pendingEntityIds = new Set(pendingItems.map(p => p.id));
  const isPendingDupe = (entry) => {
    if (!["meeting", "call_back", "todo"].includes(entry.type)) return false;
    if (entry.completed || entry.cancelled || entry.removed) return false;
    if (entry.entity_id) return pendingEntityIds.has(entry.entity_id);
    return pendingItems.some(p => p.entity?.created_date && entry.timestamp && Math.abs(new Date(p.entity.created_date) - new Date(entry.timestamp)) < 300000);
  };
  const dedupedFeed = feed.filter(e => !e.removed && !isPendingDupe(e));
  const notesFeed = dedupedFeed.filter(e => NOTE_TYPES.includes(e.type));
  const activitiesFeed = dedupedFeed.filter(e => !NOTE_TYPES.includes(e.type));
  const scopeLabel = scope === "all" ? "All" : scope === "contact" ? "Main Contact Card" : (opportunities.find(o => o.id === scope)?.name || "Pipeline");

  const fmtTs = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const getEntryDueDate = (entry) => {
    if (entry.due_date) return entry.due_date;
    if (entry.entity_id) return dueDateMap[entry.entity_id] || null;
    return null;
  };

  const getDueColor = (dueDate) => {
    if (!dueDate) return null;
    const due = new Date(dueDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    if (due < today) return { cls: "border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/20", text: "text-red-600 dark:text-red-400", dot: "bg-red-500" };
    if (due.getTime() === today.getTime()) return { cls: "border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/20", text: "text-amber-600 dark:text-amber-400", dot: "bg-amber-500" };
    return { cls: "border-green-300 dark:border-green-800 bg-green-50 dark:bg-green-950/20", text: "text-green-600 dark:text-green-400", dot: "bg-green-500" };
  };

  // Expandable details — the feed shows the summary; the little chevron pulls
  // the full notes/description for that activity so users don't have to open
  // the detail modal to know what happened in that meeting or why they said no.
  const toggleExpand = async (entry) => {
    const key = entry._key;
    if (expanded[key]) { setExpanded(e => { const n = { ...e }; delete n[key]; return n; }); return; }
    let details = entry.details || "";
    if (!details && entry.entity_id && entry.entity_type) {
      setExpanded(e => ({ ...e, [key]: { details: "", loading: true } }));
      try {
        const ent = await base44.entities[entry.entity_type].get(entry.entity_id).catch(() => null);
        details = [
          ent?.description,
          ent?.location ? `Location: ${ent.location}` : "",
          ent?.objection_type ? `Objection: ${ent.objection_type}` : "",
          ent?.objection_notes,
          ent?.outcome_notes,
        ].filter(Boolean).join("\n").trim();
      } catch {}
    }
    setExpanded(e => ({ ...e, [key]: { details, loading: false } }));
  };

  const renderEntry = (entry) => {
    const cfg = TYPE_CONFIG[entry.type] || { icon: FileText, color: "text-muted-foreground", label: entry.type };
    const Ic = cfg.icon;
    const isOppEntry = entry._source === "opp";
    const isDone = entry.completed || entry.cancelled;
    const statusIcon = entry.completed ? <CheckCircle2 className="w-3 h-3 text-green-600" /> : entry.cancelled ? <Ban className="w-3 h-3 text-red-500" /> : null;
    const dueDate = getEntryDueDate(entry);
    const dueColor = getDueColor(dueDate);
    const hasDueDate = !isDone && dueDate && (entry.type === "meeting" || entry.type === "call_back" || entry.type === "todo");
    const expState = expanded[entry._key];
    const canExpand = !!(entry.details || (entry.entity_id && entry.entity_type));
    return (
      <div key={entry._key} onClick={() => editingEntry?._source === entry._source && editingEntry?._idx === entry._idx ? null : handleFeedClick(entry)} className={`flex items-start gap-2 text-xs p-2 rounded-lg border ${entry.removed ? "bg-muted/20 border-border/50 opacity-60" : isDone ? "bg-muted/10 border-border/30 opacity-50" : hasDueDate ? `${dueColor.cls} hover:border-primary/40 cursor-pointer` : "bg-muted/30 border-border/50 hover:border-primary/30 cursor-pointer"}`}>
        <Ic className={`w-3.5 h-3.5 ${isDone ? "text-muted-foreground" : cfg.color} flex-shrink-0 mt-0.5`} />
        <div className="flex-1 min-w-0">
          {editingEntry?._source === entry._source && editingEntry?._idx === entry._idx ? (
            <div className="flex gap-1" onClick={e => e.stopPropagation()}>
              <input value={editText} onChange={e => setEditText(e.target.value)} className="flex-1 px-2 py-1 bg-background border border-border rounded text-xs focus:outline-none focus:ring-2 focus:ring-primary/20" autoFocus onKeyDown={e => { if (e.key === "Enter") handleEditSave(); if (e.key === "Escape") setEditingEntry(null); }} />
              <button onClick={handleEditSave} className="px-2 py-1 bg-primary text-white rounded text-xs font-medium">Save</button>
              <button onClick={() => setEditingEntry(null)} className="px-2 py-1 border border-border rounded text-xs">Cancel</button>
            </div>
          ) : (
            <>
              <p className="text-[9px] text-muted-foreground/70 leading-none mb-0.5">{fmtTs(entry.timestamp)}</p>
              <p className={`text-foreground ${entry.removed || isDone ? "line-through" : ""}`}>{entry.note}</p>
            </>
          )}
          <p className="text-muted-foreground text-xs mt-0.5 flex items-center gap-1">
            {statusIcon}
            {entry.removed ? "Removed · " : entry.completed ? "Completed · " : entry.cancelled ? "Cancelled · " : ""}{cfg.label} · {dueDate && !isDone ? `Due: ${new Date(dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })} ${new Date(dueDate).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}` : entry.completed && entry.completed_date ? fmtTs(entry.completed_date) : ""}
          </p>
          {hasDueDate && (
            <div className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded ${dueColor.text} text-xs font-medium`}>
              <span className={`w-1.5 h-1.5 rounded-full ${dueColor.dot}`} />
              Due: {new Date(dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}{entry.type !== "todo" ? ` ${new Date(dueDate).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}` : ""}
            </div>
          )}
          {canExpand && (expState?.loading ? (
            <p className="text-[10px] text-muted-foreground mt-1 flex items-center gap-1"><Loader2 className="w-2.5 h-2.5 animate-spin" /> Loading details…</p>
          ) : expState?.details ? (
            <div className="mt-1.5 p-2 bg-background/60 border border-border/70 rounded-lg text-[11px] text-muted-foreground whitespace-pre-wrap break-words" onClick={e => e.stopPropagation()}>{expState.details}</div>
          ) : null)}
        </div>
        {entry.completed && (
          <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 rounded-full flex-shrink-0">Completed</span>
        )}
        {canExpand && !editingEntry && (
          <button onClick={(e) => { e.stopPropagation(); toggleExpand(entry); }} className="p-0.5 text-muted-foreground hover:text-primary flex-shrink-0" title={expanded[entry._key] ? "Hide details" : "Show details — the full notes for this activity"}><ChevronDown className={`w-3 h-3 transition-transform ${expanded[entry._key] ? "rotate-180" : ""}`} /></button>
        )}
        {!entry.removed && entry._source && !editingEntry && (
          <button onClick={(e) => { e.stopPropagation(); setEditingEntry({ source: entry._source, idx: entry._idx, oppId: entry._oppId }); setEditText(entry.note || ""); }} className="p-0.5 text-muted-foreground hover:text-primary flex-shrink-0" title="Edit"><Pencil className="w-3 h-3" /></button>
        )}
        {!entry.removed && entry._source && (isOppEntry
          ? <button onClick={(e) => { e.stopPropagation(); handleRemoveOppActivity(entry); }} className="p-0.5 text-muted-foreground hover:text-destructive flex-shrink-0" title="Remove"><Trash2 className="w-3 h-3" /></button>
          : <button onClick={(e) => { e.stopPropagation(); onRemoveActivity?.(entry._source, entry._idx); }} className="p-0.5 text-muted-foreground hover:text-destructive flex-shrink-0" title="Remove"><Trash2 className="w-3 h-3" /></button>
        )}
      </div>
    );
  };

  if (collapsed && collapsible) {
    return (
      <div className={`${compact ? "w-full border-t" : "w-full md:w-80 border-t md:border-l"} border-border bg-card flex flex-col flex-shrink-0`}>
        <button onClick={() => setCollapsed(false)} className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-muted transition-colors">
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5"><Activity className="w-3.5 h-3.5" /> Activity</span>
          <ChevronDown className="w-4 h-4 text-muted-foreground" />
        </button>
      </div>
    );
  }

  return (
    <div className={`${compact ? "w-full border-t" : wideAtLg ? "w-full lg:w-80 lg:h-auto border-t lg:border-t-0 lg:border-l" : "w-full md:w-80 md:h-auto border-t md:border-t-0 md:border-l"} border-border bg-card flex flex-col flex-shrink-0 ${compact ? "" : "overflow-hidden"}`}>
      {/* Create Activity moved to the top of the Pipeline section on the card. */}
      {collapsible && (
        <div className="p-2 border-b border-border flex justify-end">
          <button onClick={() => setCollapsed(true)} className="p-2 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg border border-border" title="Minimize activity section">
            <ChevronDown className="w-4 h-4 rotate-180" />
          </button>
        </div>
      )}

      {topSlot}

      <div className={`${compact ? "" : "flex-1 overflow-y-auto"} p-3 space-y-3`}>
        {/* Feed header — the type filter is a toggle row right next to the
            activity title (no more second dropdown). */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1"><Activity className="w-3 h-3" /> {scopeLabel} Activity</p>
          <div className="flex gap-1 flex-wrap">
            {FEED_TABS.map(t => (
              <button key={t.k} onClick={() => setTab(t.k)} className={`px-2 py-0.5 rounded-full text-[10px] font-semibold transition-colors ${tab === t.k ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{t.l}</button>
            ))}
          </div>
        </div>
        {/* Create Activity + Pipeline, then Contact Status — above the notes */}
        {statusSlot}

        {/* Always-on note composer — visible on every tab. id="notes" is the
            deep-link target for the "Notes" link in calendar descriptions. */}
        <div className="space-y-2" id="notes">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Add Note</p>
          <textarea value={noteInput} onChange={e => setNoteInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && e.ctrlKey) addNote(); }} placeholder="Type a note... (Ctrl+Enter to save)" rows={3} className="w-full px-2 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-y" />
          <div className="flex items-center gap-2">
            <label className={`px-2.5 py-1.5 bg-muted border border-border rounded-lg cursor-pointer hover:bg-muted/80 flex items-center ${uploadingMedia ? "opacity-50 pointer-events-none" : ""}`} title="Upload photos, documents, or media — they'll appear in this contact's Media box">
              {uploadingMedia ? <Clock className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
              <input type="file" multiple className="hidden" onChange={handleActivityUpload} disabled={uploadingMedia} />
            </label>
            <button onClick={addNote} disabled={!noteInput.trim()} className="flex-1 px-2 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1"><Send className="w-3 h-3" /> Add Note</button>
            <VoiceInput onTranscript={t => setNoteInput(n => (n ? n + " " : "") + t)} onInterim={setLiveNote} className="p-1.5 border border-border rounded-lg" />
            <AIAssistBar value={noteInput} onApply={t => setNoteInput(t)} context={form} format="plain" kind="note" compact />
          </div>
          {liveNote && <p className="text-[11px] italic text-primary/80 truncate" title={liveNote}>… {liveNote}</p>}
        </div>
        {tab !== "opportunities" && tab !== "texting" && opportunities.length > 0 && (
          <div className="relative">
            <select value={scope} onChange={e => setScope(e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs appearance-none pr-7 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20">
              <option value="all">ALL</option>
              <option value="contact">Main Contact Card</option>
              {opportunities.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>
        )}
        <PlannedActivities contactId={editId} contactName={contactName} opportunityId={scope !== "contact" && scope !== "all" ? scope : null} refreshKey={`${(form.activity_log || []).length}-${(opp?.activity_log || []).length}-${(form.activity_log || []).filter(e => e.completed).length}-${(opp?.activity_log || []).filter(e => e.completed).length}`} onActivityStatusChange={(entityId, status, item) => {
          const now = new Date().toISOString();
          const isCompleted = status === "completed";
          const isCancelled = status === "cancelled";
          // ONE box per activity: mark the EXISTING feed entry for this entity
          // (or, for older unlinked entries, the one written at the same
          // moment) instead of appending a duplicate "Completed Activity"
          // card underneath it.
          const matchesEntity = (e) => !!(e && !e.removed && (e.entity_id === entityId || (item?.created_date && e.timestamp && Math.abs(new Date(e.timestamp) - new Date(item.created_date)) < 300000 && ["meeting", "call_back", "todo"].includes(e.type))));
          if (opp?.id) {
            let logs = (opp.activity_log || []).map(e => matchesEntity(e) ? { ...e, completed: isCompleted, cancelled: isCancelled, completed_date: isCompleted ? now : undefined } : e);
            if (isCompleted && item && !logs.some(matchesEntity)) {
              logs = [...logs, { type: "call", timestamp: now, note: `Completed Activity: ${item.title || item.subject || "Activity"}${item.description || item.notes ? " — " + String(item.description || item.notes).slice(0, 200) : ""}`, entity_id: entityId, entity_type: item._entity, completed: true, completed_date: now }];
            }
            if (onUpdateOpp) onUpdateOpp({ activity_log: logs });
            base44.entities.Opportunity.update(opp.id, { activity_log: logs }).catch(() => {});
          } else {
            let log = (form.activity_log || []).map(e => matchesEntity(e) ? { ...e, completed: isCompleted, cancelled: isCancelled, completed_date: isCompleted ? now : undefined } : e);
            if (isCompleted && item && !log.some(matchesEntity)) {
              log = [...log, { type: "call", timestamp: now, note: `Completed Activity: ${item.title || item.subject || "Activity"}${item.description || item.notes ? " — " + String(item.description || item.notes).slice(0, 200) : ""}`, entity_id: entityId, entity_type: item._entity, completed: true, completed_date: now }];
            }
            set("activity_log", log);
            if (editId) base44.entities.Contact.update(editId, { activity_log: log }).catch(() => {});
          }
        }} onFeedRefresh={refreshContactLog} onNoAnswer={(item, newDue) => logActivity({ type: "no_answer", note: `Called, no answer — moved to ${new Date(newDue).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}`, countField: "no_answer_count", entity_id: item.id, entity_type: item._entity })} />

        {tab === "all" && (
          <div className="space-y-1.5">
            {/* Pending activities live ONLY in the "In Progress" section above —
                one box per activity, no duplicate pinned list. */}
            {dedupedFeed.length === 0 ? <p className="text-xs text-muted-foreground italic text-center py-4">No activity yet</p> : dedupedFeed.map(renderEntry)}
          </div>
        )}

        {tab === "notes" && (
          <div className="space-y-1.5">
            {notesFeed.length === 0 ? <p className="text-xs text-muted-foreground italic text-center py-4">No notes yet</p> : notesFeed.map(renderEntry)}
          </div>
        )}

        {tab === "activities" && (
          <div className="space-y-1.5">
            {activitiesFeed.length === 0 ? <p className="text-xs text-muted-foreground italic text-center py-4">No activities yet</p> : activitiesFeed.map(renderEntry)}
          </div>
        )}

        {tab === "texting" && (
          <div className="space-y-2">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1"><MessageCircle className="w-3 h-3" /> Text {contactName || ""}</p>
            {editId ? <TextComposer contact={{ ...form, id: editId }} /> : <p className="text-xs text-muted-foreground italic text-center py-4">Save the contact first to send a text.</p>}
          </div>
        )}

        {tab === "emails" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1"><Mail className="w-3 h-3" /> All Emails {form.email ? `· ${form.email}` : ""}</p>
              {form.email && editId && (
                <button onClick={() => onEmail?.()} className="text-xs px-2 py-1 bg-primary/10 text-primary rounded-lg flex items-center gap-1 hover:bg-primary/20"><Plus className="w-3 h-3" /> Compose</button>
              )}
            </div>
            {!form.email ? (
              <div className="text-center py-4 space-y-2">
                <p className="text-xs text-muted-foreground italic">No email address on this contact.</p>
                <button onClick={() => onEmail?.()} className="text-xs px-2 py-1 bg-primary text-white rounded-lg hover:bg-primary/90">Compose Email</button>
              </div>
            ) : gmailLoading ? (
              <div className="flex items-center justify-center py-4 gap-2"><Clock className="w-4 h-4 animate-spin text-primary" /><span className="text-xs text-muted-foreground">Loading emails...</span></div>
            ) : gmailEmails.length === 0 ? (
              <div className="text-center py-4 space-y-2">
                <p className="text-xs text-muted-foreground italic">No emails found yet.</p>
                <button onClick={() => onEmail?.()} className="text-xs px-2 py-1 bg-primary text-white rounded-lg hover:bg-primary/90">Send First Email</button>
              </div>
            ) : (
              gmailEmails.map(m => (
                <div key={m.id} className={`flex items-start gap-2 text-xs p-2 rounded-lg border border-border/50 hover:border-primary/30 cursor-pointer bg-muted/30`} onClick={() => onEmail?.(m)}>
                  <Mail className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${m.direction === "received" ? "text-blue-600" : "text-emerald-600"}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[9px] text-muted-foreground/70 leading-none mb-0.5">{m.date ? new Date(m.date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ""}</p>
                    <p className="text-foreground font-medium truncate">{m.subject || "(no subject)"}</p>
                    <p className="text-muted-foreground truncate">{m.direction === "received" ? `From: ${m.from}` : `To: ${m.to}`}</p>
                    <p className="text-muted-foreground truncate">{m.snippet}</p>
                  </div>
                  <span className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full flex-shrink-0 ${m.direction === "received" ? "bg-blue-100 text-blue-700" : "bg-emerald-100 text-emerald-700"}`}>{m.direction === "received" ? "In" : "Out"}</span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {editActivity && (
        <ActivityDetailModal
          activity={editActivity}
          contactId={editId}
          contactName={contactName}
          onClose={() => setEditActivity(null)}
          onUpdated={() => { setEditActivity(null); refreshContactLog(); }}
        />
      )}
      {showCreate && <CreateActivityModal mode={opp ? "opportunity" : "contact"} opportunities={opportunities} contactId={editId} onClose={() => setShowCreate(false)} emailDisabled={!form.name} onOpportunitySelected={(oppId) => setScope(oppId)} onPipelineAdded={onOpportunityCreated} onMeeting={() => { setShowCreate(false); onMeeting(); }} onEmail={() => { setShowCreate(false); onEmail(); }} onTask={() => { setShowCreate(false); onCallLater(); }} onText={() => { setShowCreate(false); setShowText(true); }} onSequence={() => { setShowCreate(false); onSequence?.(); }} />}
      {showText && <TextMessageModal contact={{ ...form, id: editId }} onClose={() => setShowText(false)} onSent={() => setShowText(false)} />}
    </div>
  );
}