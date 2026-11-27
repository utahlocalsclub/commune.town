import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
  Phone, Mail, ChevronDown, Calendar, ListTodo,
  User, Building2, Zap, Voicemail, MessageSquare, Search, Edit2,
  MapPin, Globe, Upload, Plus, Briefcase, PhoneOff, PhoneCall, Settings, MessageCircle, AlertTriangle
} from "lucide-react";
import SendEmailModal from "./SendEmailModal";
import TaskModal from "../ActivityModals/TaskModal";
import CreateActivityModal from "../AddLead/CreateActivityModal";
import AccountHistoryModal from "../AccountHistoryModal";
import ContactSettingsModal from "../contacts/ContactSettingsModal";
import MediaPlayer from "../MediaPlayer";
import CommErrorModal from "./CommErrorModal";
import SocialMediaDropdown from "../SocialMediaDropdown";

import { getBoardColumns, DEFAULT_COLUMNS, BOARDS } from "@/lib/kanbanColumns";
import { getBusinessSettings, openGoogleSearch } from "@/lib/businessSettings";
import CommunicationActions from "@/components/comm/CommunicationActions";
import { logAction } from "@/lib/auditLog";
import { badInfoPatch } from "@/lib/badContactInfo";

const cleanPhone = (p) => (p || "").replace(/[^0-9+]/g, "");

const PRIORITIES = ["low", "medium", "high", "decision_maker"];

export default function CallCardFull({ contact, callSeconds, templates, todoCount, onUpdateContact, onLogAction, onNext, onBookMeeting, onNavigate, forceShowCreate }) {
  const navigate = useNavigate();
  const nav = onNavigate || navigate;
  const [phases, setPhases] = useState(() => getBoardColumns("deals"));
  const [expandedPriority, setExpandedPriority] = useState(false);
  const [expandedSequence, setExpandedSequence] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [showTask, setShowTask] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [newPipeline, setNewPipeline] = useState("deals");
  const [newPhase, setNewPhase] = useState("");
  const [creatingOpp, setCreatingOpp] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [sequences, setSequences] = useState(["Send Info"]);
  const [opportunities, setOpportunities] = useState([]);
  const [related, setRelated] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showMediaPlayer, setShowMediaPlayer] = useState(null);
  const [showCommError, setShowCommError] = useState(false);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const [nextUpcoming, setNextUpcoming] = useState(null);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    base44.entities.Automation.list("-updated_date", 50).then(data => {
      const names = (data || []).map(a => a.name).filter(Boolean);
      setSequences(["Send Info", ...names.filter(n => n !== "Send Info")]);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (contact?.id) {
      base44.entities.Opportunity.filter({ $or: [{ contact_id: contact.id }, { lead_id: contact.id }] }, "-updated_date", 50)
        .then(opps => setOpportunities(opps || [])).catch(() => {});
    } else { setOpportunities([]); }
  }, [contact?.id]);

  useEffect(() => {
    const ids = contact?.related_contact_ids || [];
    if (!ids.length) { setRelated([]); return; }
    let active = true;
    base44.entities.Contact.filter({ id: { $in: ids } }, "-updated_date", ids.length)
      .then(all => { if (active) setRelated(all || []); }).catch(() => {});
    return () => { active = false; };
  }, [JSON.stringify(contact?.related_contact_ids)]);

  const displayContact = related.find(c => c.id === contact?.display_contact_id) || null;

  useEffect(() => { setExpandedPriority(false); setExpandedSequence(false); setNewPipeline("deals"); setNewPhase(""); }, [contact?.id]);

  useEffect(() => { if (forceShowCreate) setShowCreate(true); }, [forceShowCreate]);

  useEffect(() => { setPhases(getBoardColumns(newPipeline)); setNewPhase(""); }, [newPipeline]);

  // Count upcoming activities for calendar badge
  useEffect(() => {
    if (!contact?.id) { setUpcomingCount(0); return; }
    let active = true;
    Promise.all([
      base44.entities.CalendarEvent.filter({ contact_id: contact.id }).catch(() => []),
      base44.entities.TodoItem.filter({ contact_id: contact.id }).catch(() => []),
    ]).then(([events, todos]) => {
      if (!active) return;
      const now = new Date();
      const upcomingEvents = (events || []).filter(e => e.status === "scheduled" && new Date(e.date) >= now);
      const upcomingTodos = (todos || []).filter(t => t.status !== "completed" && t.due_date && new Date(t.due_date) >= now);
      const upcoming = upcomingEvents.length + upcomingTodos.length + (contact?.followup_date && new Date(contact.followup_date) >= now ? 1 : 0);
      setUpcomingCount(upcoming);
      const allUpcoming = [
        ...upcomingEvents.map(e => ({ type: "meeting", title: e.title || "Meeting", date: e.time ? `${e.date}T${e.time}` : e.date })),
        ...upcomingTodos.map(t => ({ type: "task", title: t.title || "Task", date: t.due_date })),
      ];
      if (contact?.followup_date && new Date(contact.followup_date) >= now) {
        allUpcoming.push({ type: "callback", title: "Call Back", date: contact.followup_date });
      }
      allUpcoming.sort((a, b) => new Date(a.date) - new Date(b.date));
      setNextUpcoming(allUpcoming[0] || null);
    });
    return () => { active = false; };
  }, [contact?.id, contact?.followup_date, contact?.activity_log]);

  const formatTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  const set = (k, v) => onUpdateContact({ [k]: v });

  const saveActivity = async ({ type, note, countField, toCallHistory = false, phaseBefore, phaseAfter, priorityBefore, priorityAfter, extra = {}, sessionAction = null }) => {
    const now = new Date().toISOString();
    const entry = { type, timestamp: now, note };
    const log = [...(contact.activity_log || []), entry];
    const updates = { activity_log: log, last_activity: now, ...extra };
    if (countField) updates[countField] = (contact[countField] || 0) + 1;
    if (toCallHistory) {
      updates.call_history = [...(contact.call_history || []), { timestamp: now, note, duration_minutes: Math.round(callSeconds / 60), phase_before: phaseBefore, phase_after: phaseAfter, priority_before: priorityBefore, priority_after: priorityAfter }];
    }
    await onUpdateContact(updates);
    if (sessionAction) onLogAction?.(sessionAction);
  };

  const handlePriorityChange = async (newPriority) => {
    setIsSubmitting(true);
    try {
      await saveActivity({ type: "priority", note: `Priority changed from ${contact.priority} to ${newPriority}`, toCallHistory: true, phaseBefore: contact.pipeline_phase, phaseAfter: contact.pipeline_phase, priorityBefore: contact.priority, priorityAfter: newPriority, extra: { priority: newPriority }, sessionAction: { type: "priority", from: contact.priority, to: newPriority } });
      logAction("priority_change", "Contact", contact.id, contact.name, `Changed priority from ${contact.priority} to ${newPriority} for ${contact.name}`);
      setExpandedPriority(false);
    } finally { setIsSubmitting(false); }
  };

  const addTag = async (tag) => {
    const clean = tag.trim().replace(/^#/, "");
    if (!clean) return;
    const tags = contact.tags || [];
    if (tags.includes(clean)) return;
    const updated = [...tags, clean];
    const extra = { tags: updated };
    if (clean === "Not Interested" || clean === "Not a Good Fit") extra.pipeline_phase = "Lost";
    await saveActivity({ type: "tag", note: `Tagged: ${clean}`, extra, sessionAction: { type: "tag", tag: clean } });
  };

  const handleTagInput = (e) => {
    if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) { e.preventDefault(); addTag(tagInput); setTagInput(""); }
  };

  const handleSendEmail = (templateName) => saveActivity({ type: "email", note: `Sent email: ${templateName}`, countField: "emails_count", sessionAction: { type: "template", name: templateName } });
  const handleTaskSave = async (result) => {
    const { calendarEventId, title, method, datetime, note } = result;
    if (datetime) {
      await saveActivity({ type: "call_back", note: `Task: ${title} (${method}) scheduled${note ? " — " + note : ""}`, extra: { followup_date: new Date(datetime).toISOString(), followup_notes: note }, sessionAction: { type: "call_later", datetime } });
    } else {
      await saveActivity({ type: "todo", note: `Task: ${title}${note ? " — " + note : ""}`, sessionAction: { type: "todo" } });
    }
    setShowTask(false);
  };
  const handleEnrollSequence = async (name) => { await addTag(`sequence:${name}`); await saveActivity({ type: "sequence", note: `Enrolled in sequence: ${name}`, sessionAction: { type: "sequence", name } }); setExpandedSequence(false); };
  const handleLeftVM = async () => { setIsSubmitting(true); try { await saveActivity({ type: "left_vm", note: "Left voicemail", countField: "left_vm_count", sessionAction: { type: "left_vm" } }); } finally { setIsSubmitting(false); } };
  const handleLeftMessage = async () => { setIsSubmitting(true); try { await saveActivity({ type: "left_message", note: "Left message with person", countField: "left_message_count", sessionAction: { type: "left_message" } }); } finally { setIsSubmitting(false); } };
  const handleSpokeTo = async () => { setIsSubmitting(true); try { await saveActivity({ type: "call", note: "Spoke to contact", countField: "spoken_to_count", sessionAction: { type: "spoken_to" } }); } finally { setIsSubmitting(false); } };
  const handleSentText = async () => { setIsSubmitting(true); try { await saveActivity({ type: "text", note: "Sent text message", countField: "texts_sent_count", sessionAction: { type: "sent_text" } }); } finally { setIsSubmitting(false); } };
  const handleCommError = async ({ reason, badNumber, clear, badInfo = [] }) => {
    const now = new Date().toISOString();
    const tags = [...(contact.tags || [])];
    let updatedTags = tags.filter(t => t !== "Comm Error" && t !== "Bad #");
    const log = [...(contact.activity_log || [])];
    const extra = {};
    if (clear || !reason) {
      // Clear comm error
      log.push({ type: "comm_error", timestamp: now, note: "Communication error cleared" });
      extra.comm_errors_count = contact.comm_errors_count || 0;
    } else {
      // Set comm error with reason
      updatedTags = [...updatedTags, "Comm Error"];
      if (badNumber) updatedTags = [...updatedTags, "Bad #"];
      log.push({ type: "comm_error", timestamp: now, note: `Communication Error: ${reason}${badNumber ? " (Bad #)" : ""}`, details: reason });
      extra.comm_errors_count = (contact.comm_errors_count || 0) + 1;
    }
    extra.tags = updatedTags;
    if (!clear && reason) Object.assign(extra, badInfoPatch(contact, badInfo));
    await saveActivity({ type: "comm_error", note: clear ? "Communication error cleared" : `Communication Error: ${reason}${badNumber ? " (Bad #)" : ""}`, extra: { ...extra, activity_log: log }, sessionAction: { type: "comm_error" } });
    setShowCommError(false);
  };
  const toggleTag = async (tag) => {
    const tags = contact.tags || [];
    const has = tags.includes(tag);
    if (has) {
      const updated = tags.filter(t => t !== tag);
      await saveActivity({ type: "tag_removed", note: `Removed tag: ${tag}`, extra: { tags: updated }, sessionAction: { type: "tag_removed", tag } });
    } else {
      const updated = [...new Set([...tags, tag])];
      const extra = { tags: updated };
      if (tag === "Not Interested" || tag === "Not a Good Fit") extra.pipeline_phase = "Lost";
      await saveActivity({ type: "tag", note: `Tagged: ${tag}`, extra, sessionAction: { type: "tag", tag } });
    }
  };
  const handleSequenceFromModal = async (name) => { await addTag(`sequence:${name}`); await saveActivity({ type: "sequence", note: `Enrolled in sequence: ${name}`, sessionAction: { type: "sequence", name } }); };
  const handleCreateOpp = async () => {
    if (!contact?.id || !newPhase) return;
    setCreatingOpp(true);
    try {
      // Check if opportunity already exists for this contact on this board — update instead of duplicating
      const existingOpps = await base44.entities.Opportunity.filter({ contact_id: contact.id, board: newPipeline }).catch(() => []);
      if (existingOpps?.length > 0) {
        await base44.entities.Opportunity.update(existingOpps[0].id, { pipeline_stage: newPhase, status: "opportunity" });
      } else {
        await base44.entities.Opportunity.create({ name: `${contact.name} - ${newPhase}`, contact_id: contact.id, lead_id: contact.id, board: newPipeline, pipeline_stage: newPhase, status: "opportunity" });
      }
      // Also create/update KanbanCard so it shows in the Pipeline board
      const existingCards = await base44.entities.KanbanCard.filter({ contact_id: contact.id, board: newPipeline }).catch(() => []);
      if (existingCards?.length > 0) {
        await base44.entities.KanbanCard.update(existingCards[0].id, { column: newPhase, title: contact.name });
      } else {
        await base44.entities.KanbanCard.create({ board: newPipeline, column: newPhase, title: contact.name, contact_id: contact.id });
      }
      setOpportunities(prev => [...prev, { name: `${contact.name} - ${newPhase}`, board: newPipeline, pipeline_stage: newPhase }]);
      // Log to activity feed
      const now = new Date().toISOString();
      const log = [...(contact.activity_log || []), { type: "pipeline", timestamp: now, note: `Added to ${newPipeline} pipeline: ${newPhase}`, details: `${newPipeline}/${newPhase}` }];
      await onUpdateContact({ activity_log: log, last_activity: now });
      logAction("pipeline_add", "Contact", contact.id, contact.name, `Added ${contact.name} to ${newPipeline} pipeline (${newPhase})`);
      setNewPhase("");
    } catch (e) { console.error(e); } finally { setCreatingOpp(false); }
  };

  const handleNext = async () => {
    if (callSeconds > 0) {
      await saveActivity({ type: "call", note: "Call completed", toCallHistory: true, phaseBefore: contact.pipeline_phase, phaseAfter: contact.pipeline_phase, priorityBefore: contact.priority, priorityAfter: contact.priority, extra: { call_count: (contact.call_count || 0) + 1, last_call_date: new Date().toISOString() } });
      logAction("call_completed", "Contact", contact.id, contact.name, `Completed call (${Math.round(callSeconds / 60)}m ${callSeconds % 60}s) with ${contact.name}`);
    }
    onNext?.();
  };

  if (!contact) return null;

  const tags = contact.tags || [];
  const nextStep = (() => {
    // 1. Upcoming meetings/tasks take priority
    if (nextUpcoming) {
      const d = new Date(nextUpcoming.date);
      const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const icon = nextUpcoming.type === "meeting" ? "📅" : nextUpcoming.type === "task" ? "📋" : "📞";
      return `${icon} ${nextUpcoming.title} — ${dateStr}`;
    }
    // 2. Status tags
    if (tags.includes("Not Interested")) return "⛔ Not Interested";
    if (tags.includes("Not a Good Fit")) return "⛔ Not a Good Fit";
    if (tags.includes("Bad #")) return "📵 Bad Number";
    if (tags.includes("Comm Error")) {
      const lastErr = (contact.activity_log || []).filter(e => e.type === "comm_error" && e.details).pop();
      return `⚠️ Comm Error: ${lastErr?.details || "See notes"}`;
    }
    // 3. Followup date
    if (contact.followup_date) return `📞 Call Back: ${new Date(contact.followup_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    // 4. Sequences
    const seqs = tags.filter(t => t.startsWith("sequence:"));
    if (seqs.length) return `⚡ In Sequence: ${seqs.map(s => s.replace("sequence:", "")).join(", ")}`;
    // 5. Last activity
    const log = (contact.activity_log || []).filter(e => !e.removed);
    if (log.length > 0) {
      const last = log[log.length - 1];
      const dateStr = new Date(last.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const labels = { call: "📞 Called", left_vm: "📭 Left VM", left_message: "💬 Left Msg", meeting: "📅 Meeting", email: "📧 Email", text: "💬 Text", comm_error: "⚠️ Comm Error", note: "📝 Note", todo: "📋 Task", sequence: "⚡ Sequence", tag: "🏷️ Tag" };
      return `${labels[last.type] || "📝"} ${last.note?.slice(0, 30)} — ${dateStr}`;
    }
    return "✨ New — no next step yet";
  })();

  const currentSeqs = tags.filter(t => t.startsWith("sequence:")).map(t => t.replace("sequence:", ""));
  const oldSeqs = [...new Set((contact.activity_log || []).filter(e => e.type === "sequence").map(e => (e.note || "").replace("Enrolled in sequence: ", "")).filter(n => n && !currentSeqs.includes(n)))];

  const searchLocation = contact.city || getBusinessSettings().default_search_city;

  const borderColor = tags.includes("Not a Good Fit") ? "border-black border-[3px]" : tags.includes("Not Interested") ? "border-red-500 border-[3px]" : opportunities.length > 0 ? "border-primary border-[3px]" : "border-border";

  const stats = [
    { label: "Calls", value: contact.call_count || 0, icon: Phone, color: "text-primary" },
    { label: "Spoken", value: contact.spoken_to_count || 0, icon: PhoneCall, color: "text-emerald-600" },
    { label: "VMs", value: contact.left_vm_count || 0, icon: Voicemail, color: "text-slate-600" },
    { label: "Msgs", value: contact.left_message_count || 0, icon: MessageSquare, color: "text-teal-600" },
    { label: "Texts", value: contact.texts_sent_count || 0, icon: MessageCircle, color: "text-cyan-600" },
    { label: "Errors", value: contact.comm_errors_count || 0, icon: AlertTriangle, color: "text-red-500" },
    { label: "Meetings", value: contact.meetings_count || 0, icon: Calendar, color: "text-green-600" },
    { label: "Emails", value: contact.emails_count || 0, icon: Mail, color: "text-blue-600" },
    { label: "Tasks", value: todoCount || 0, icon: ListTodo, color: "text-purple-600" },
  ];

  return (
    <div className={`bg-card rounded-2xl border ${borderColor} p-5 shadow-lg space-y-4 contact-form`}>
      {/* Hero */}
      <div className="flex items-start gap-4 pb-4 border-b border-border">
        <div className="w-20 h-20 rounded-xl bg-muted border border-border flex items-center justify-center flex-shrink-0 overflow-hidden">
          {contact.photo_url ? <img src={contact.photo_url} alt={contact.name} className="w-full h-full object-cover" /> : contact.is_company ? <Building2 className="w-10 h-10 text-muted-foreground" /> : <User className="w-10 h-10 text-muted-foreground" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <h2 className="text-xl font-syne font-bold truncate"><button onClick={() => nav(`/add-lead?id=${contact.id}`)} className="hover:text-primary hover:underline">{contact.name}</button></h2>
              <button onClick={() => setShowSettings(true)} className="p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded flex-shrink-0" title="Contact Settings"><Settings className="w-4 h-4" /></button>
              <button onClick={() => setShowHistory(true)} className="relative p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded flex-shrink-0" title="Account History">
                <Calendar className="w-4 h-4" />
                {upcomingCount > 0 && <span className="absolute -top-1 -right-1 w-4 h-4 bg-amber-500 text-white text-[9px] font-bold rounded-full flex items-center justify-center">{upcomingCount}</span>}
              </button>
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-xs text-muted-foreground">Time on Call</p>
              <p className="text-base font-semibold text-primary">{formatTime(callSeconds)}</p>
            </div>
          </div>
          {displayContact && <button onClick={() => nav(`/add-lead?id=${displayContact.id}`)} className="text-xs text-primary flex items-center gap-1 hover:underline"><Building2 className="w-3 h-3" /> {displayContact.name}</button>}
          {contact.job_position && <p className="text-xs text-muted-foreground">{contact.job_position}</p>}
          <div className="flex flex-wrap gap-3 mt-1.5 text-xs items-center">
            {contact.phone && <CommunicationActions size="xs" contact={contact} sourcePage="CallSession" />}
            {contact.email && <a href={`mailto:${contact.email}`} className="flex items-center gap-1 text-primary hover:underline truncate"><Mail className="w-3 h-3" /> {contact.email}</a>}
            {contact.website && <a href={contact.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-primary hover:underline truncate"><Globe className="w-3 h-3" /> {contact.website}</a>}
            <SocialMediaDropdown contact={contact} />
          </div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {stats.map(s => <span key={s.label} className="text-xs px-2 py-1 bg-muted rounded-lg flex items-center gap-1"><s.icon className={`w-3 h-3 ${s.color}`} /> {s.value} {s.label}</span>)}
            {currentSeqs.map(s => <span key={s} className="text-xs px-2 py-1 bg-pink-100 text-pink-700 rounded-lg flex items-center gap-1"><Zap className="w-3 h-3" /> {s}</span>)}
            {oldSeqs.map(s => <span key={s} className="text-xs px-2 py-1 bg-gray-200 text-gray-600 rounded-lg flex items-center gap-1 line-through"><Zap className="w-3 h-3" /> {s}</span>)}
            {contact.media_files?.length > 0 && <button onClick={() => setShowMediaPlayer({ index: 0 })} className="text-xs px-2 py-1 bg-primary/10 text-primary rounded-lg flex items-center gap-1 hover:bg-primary/20"><Upload className="w-3 h-3" /> Media ({contact.media_files.length})</button>}
            <button onClick={() => { if (window.opener && !window.opener.closed) { window.opener.postMessage({ type: "call_session_navigate", url: `/add-lead?id=${contact.id}` }, "*"); } else { nav(`/add-lead?id=${contact.id}`); } }} className="text-xs px-2 py-1 bg-muted text-muted-foreground rounded-lg flex items-center gap-1 hover:bg-muted/80"><Edit2 className="w-3 h-3" /> Edit Full Card</button>
          </div>
        </div>
      </div>

      {/* Call button - native phone dialer (red if Bad #) */}
      {contact.phone && <CommunicationActions contact={contact} size="md" sourcePage="CallSession" className="w-full" />}

      {/* Contact Status action buttons */}
      <div className="flex gap-1.5 flex-wrap">
        <button onClick={handleSpokeTo} disabled={isSubmitting} className="px-2.5 py-1.5 border border-border text-muted-foreground rounded-lg text-xs font-medium hover:bg-emerald-50 hover:text-emerald-600 disabled:opacity-50 flex items-center gap-1"><PhoneCall className="w-3 h-3" /> Spoke To</button>
        <button onClick={handleLeftVM} disabled={isSubmitting} className="px-2.5 py-1.5 border border-border text-muted-foreground rounded-lg text-xs font-medium hover:bg-muted disabled:opacity-50 flex items-center gap-1"><Voicemail className="w-3 h-3" /> Left VM</button>
        <button onClick={handleLeftMessage} disabled={isSubmitting} className="px-2.5 py-1.5 border border-border text-muted-foreground rounded-lg text-xs font-medium hover:bg-muted disabled:opacity-50 flex items-center gap-1"><MessageSquare className="w-3 h-3" /> Left Msg</button>
        <button onClick={handleSentText} disabled={isSubmitting} className="px-2.5 py-1.5 border border-border text-muted-foreground rounded-lg text-xs font-medium hover:bg-cyan-50 hover:text-cyan-600 disabled:opacity-50 flex items-center gap-1"><MessageCircle className="w-3 h-3" /> Sent Text</button>
        <button onClick={() => setShowCommError(true)} disabled={isSubmitting} className={`px-2.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 flex items-center gap-1 ${(contact.tags || []).includes("Comm Error") ? "bg-red-600 text-white hover:bg-red-700" : "border border-border bg-transparent text-red-600 hover:bg-red-50"}`}><AlertTriangle className="w-3 h-3" /> Communication Error</button>
        <button onClick={() => toggleTag("Not Interested")} disabled={isSubmitting} className={"px-2.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 " + (tags.includes("Not Interested") ? "bg-red-100 text-red-700" : "border border-border text-muted-foreground hover:bg-muted")}>Not Interested</button>
        <button onClick={() => toggleTag("Not a Good Fit")} disabled={isSubmitting} className={"px-2.5 py-1.5 rounded-lg text-xs font-medium disabled:opacity-50 " + (tags.includes("Not a Good Fit") ? "bg-gray-800 text-white" : "border border-border text-muted-foreground hover:bg-muted")}>Not a Good Fit</button>
      </div>

      {/* Contact Status Tags */}
      <div className="border border-border rounded-xl p-3">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-2">Contact Status</h3>
        <div className="px-2 py-1.5 bg-muted/40 border border-border rounded-lg text-xs text-foreground mb-2">{nextStep}</div>
        <div className="flex flex-wrap gap-1.5">
          {tags.filter(t => ["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"].includes(t) || t.startsWith("sequence:")).map(t => (
            <span key={t} className={`text-xs px-2 py-0.5 rounded-full ${t === "Not Interested" || t === "Bad #" || t === "Comm Error" ? "bg-red-100 text-red-700" : t === "Not a Good Fit" ? "bg-gray-800 text-white" : t.startsWith("sequence:") ? "bg-pink-100 text-pink-700" : "bg-primary/10 text-primary"}`}>#{t}</span>
          ))}
          {tags.filter(t => ["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"].includes(t) || t.startsWith("sequence:")).length === 0 && <span className="text-xs text-muted-foreground">No status tags</span>}
        </div>
      </div>

      {/* Associated contacts */}
      {related.length > 0 && (
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-xs font-semibold text-muted-foreground uppercase">Associated:</span>
          {related.map(r => (
            <button key={r.id} onClick={() => nav(`/add-lead?id=${r.id}`)} className="text-xs px-2 py-1 bg-primary/10 text-primary rounded-lg flex items-center gap-1 hover:bg-primary/20">
              {r.is_company ? <Building2 className="w-3 h-3" /> : <User className="w-3 h-3" />}
              {r.name}{r.is_company ? " · Co" : ""}
            </button>
          ))}
        </div>
      )}

      {/* Secondary Email & Phone */}
      {(contact.email_secondary || contact.phone_secondary) && (
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>{contact.email_secondary && <p className="text-muted-foreground flex items-center gap-1"><Mail className="w-3 h-3" /> {contact.email_secondary}</p>}</div>
          <div>{contact.phone_secondary && <p className="text-muted-foreground flex items-center gap-1"><Phone className="w-3 h-3" /> {contact.phone_secondary}</p>}</div>
        </div>
      )}

      {/* Address */}
      {(contact.street || contact.city || contact.state) && (
        <div className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <MapPin className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <p>{[contact.street, contact.street2, contact.city, contact.state, contact.zip, contact.country].filter(Boolean).join(", ")}</p>
        </div>
      )}

      {/* 3-column: Opp & Phase | Tags | Status + Priority + Relationship */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="border border-border rounded-xl p-3">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-2">Pipeline</h3>
          <div className="space-y-1.5 mb-2">
            {opportunities.length === 0 ? <p className="text-xs text-muted-foreground italic">No pipeline entries</p> : opportunities.map(o => (
              <button key={o.id} onClick={() => nav(`/add-lead?id=${contact.id}&opp=${o.id}`)} className="w-full flex items-center gap-1.5 p-1.5 rounded-lg bg-muted/30 border border-border hover:bg-muted text-left">
                <span className="text-xs font-medium flex-1 truncate">{o.name}</span>
                <span className="text-xs px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded capitalize">{o.board || "deals"}</span>
                <span className="text-xs px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">{o.pipeline_stage || "—"}</span>
              </button>
            ))}
          </div>
          <div className="mt-2 pt-2 border-t border-border space-y-1.5">
            <p className="text-xs font-semibold text-muted-foreground uppercase">Add to Pipeline</p>
            <div className="flex gap-1">
              {BOARDS.map(b => <button key={b} onClick={() => setNewPipeline(b)} className={`flex-1 px-2 py-1 rounded text-xs font-medium capitalize ${newPipeline === b ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>{b}</button>)}
            </div>
            <div className="flex gap-1.5">
              <select value={newPhase} onChange={e => setNewPhase(e.target.value)} className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20">
                <option value="">Select phase...</option>
                {phases.map(ph => <option key={ph} value={ph}>{ph}</option>)}
              </select>
              <button onClick={handleCreateOpp} disabled={!newPhase || creatingOpp} className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1"><Plus className="w-3 h-3" /> Add</button>
            </div>
          </div>
        </div>

        <div className="border border-border rounded-xl p-3">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-2">Contact Tags</h3>
          <div className="flex flex-wrap gap-1 mb-2">
            {tags.filter(t => !["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"].includes(t) && !t.startsWith("sequence:")).length === 0 && <span className="text-xs text-muted-foreground italic">No tags</span>}
            {tags.filter(t => !["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"].includes(t) && !t.startsWith("sequence:")).map(t => <span key={t} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full">#{t}</span>)}
          </div>
          <input value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={handleTagInput} placeholder="Type tag..." className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20" />
        </div>

        <div className="border border-border rounded-xl p-3">
          <div className="relative mb-2">
            <button onClick={() => setExpandedPriority(!expandedPriority)} disabled={isSubmitting} className="w-full px-3 py-2 rounded-lg bg-amber-100/50 text-amber-700 font-medium text-xs flex items-center justify-between hover:bg-amber-100 disabled:opacity-50 capitalize">
              <span>Priority: {contact.priority}</span><ChevronDown className="w-4 h-4" />
            </button>
            {expandedPriority && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-card border border-border rounded-lg shadow-lg z-20">
                {PRIORITIES.map(priority => <button key={priority} onClick={() => handlePriorityChange(priority)} disabled={isSubmitting} className={`w-full text-left px-3 py-2 text-xs border-b border-border last:border-b-0 hover:bg-muted disabled:opacity-50 capitalize ${contact.priority === priority ? "bg-primary/10 font-semibold" : ""}`}>{priority}</button>)}
              </div>
            )}
          </div>
          <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Relationship Tags</p>
          <div className="flex flex-wrap gap-1">
            {["Member", "Business", "Sponsor", "Partner", "Volunteer", "Vendor", "Photographer", "Media", "Other"].map(type => (
              <button key={type} onClick={() => { const updated = contact.relationship_types?.includes(type) ? contact.relationship_types.filter(t => t !== type) : [...(contact.relationship_types || []), type]; set("relationship_types", updated); }} className={`px-1.5 py-0.5 rounded text-xs font-medium border ${contact.relationship_types?.includes(type) ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:text-foreground"}`}>{type}</button>
            ))}
          </div>
          <input value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={handleTagInput} placeholder="Add custom relationship tag..." className="w-full mt-2 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20" />
        </div>
      </div>

      {/* Collapsible Full Details */}
      <button onClick={() => setShowDetails(!showDetails)} className="flex items-center justify-between w-full px-3 py-2 bg-muted/50 rounded-lg text-xs font-semibold text-muted-foreground uppercase hover:bg-muted transition-colors">
        <span>Full Contact Details</span>
        <ChevronDown className={`w-4 h-4 transition-transform ${showDetails ? "rotate-180" : ""}`} />
      </button>

      {showDetails && (
      <div className="space-y-4 contact-form">
      {/* Source / Job / Industry */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
        {contact.job_position && <div><p className="text-muted-foreground uppercase font-semibold">Job</p><p>{contact.job_position}</p></div>}
        {contact.source && <div><p className="text-muted-foreground uppercase font-semibold">Source</p><p>{contact.source}</p></div>}
        {contact.category && !contact.is_company && <div><p className="text-muted-foreground uppercase font-semibold">Category</p><p>{contact.category}</p></div>}
        {contact.is_company && (contact.call_list_industry || contact.industries?.length > 0) && (
          <div className={contact.sub_industry ? "" : "col-span-2"}>
            <p className="text-muted-foreground uppercase font-semibold">Industry</p>
            <p className="font-medium">{contact.call_list_industry || (contact.industries?.length > 0 ? contact.industries.join(", ") : "—")}</p>
          </div>
        )}
        {contact.is_company && contact.sub_industry && (
          <div className="col-span-2">
            <p className="text-muted-foreground uppercase font-semibold">Sub Industry</p>
            <p className="font-medium">{contact.sub_industry}</p>
          </div>
        )}
        {contact.is_company && !contact.call_list_industry && (contact.industries?.length > 0) && !contact.sub_industry && (
          <div className="col-span-2">
            <p className="text-muted-foreground uppercase font-semibold">Industries</p>
            <div className="flex flex-wrap gap-1 mt-1">{contact.industries.map(i => <span key={i} className="px-2 py-0.5 bg-primary/10 text-primary rounded-full">{i}</span>)}</div>
          </div>
        )}
      </div>

      {/* Deal & Revenue */}
      {(contact.expected_revenue || contact.expected_value || contact.probability || contact.assigned_to) && (
        <div className="border-t border-border pt-3">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-2">Deal & Revenue</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            {contact.expected_revenue != null && <div><p className="text-muted-foreground">Revenue</p><p className="font-medium">${Number(contact.expected_revenue).toLocaleString()}</p></div>}
            {contact.expected_value != null && <div><p className="text-muted-foreground">Expected Value</p><p className="font-medium">${Number(contact.expected_value).toLocaleString()}</p></div>}
            {contact.probability != null && <div><p className="text-muted-foreground">Probability</p><p className="font-medium">{contact.probability}%</p></div>}
            {contact.assigned_to && <div><p className="text-muted-foreground">Assigned To</p><p className="font-medium">{contact.assigned_to}</p></div>}
          </div>
        </div>
      )}

      {/* Company fields */}
      {contact.is_company && (contact.business_description || contact.star_rating) && (
        <div className="border-t border-border pt-3 space-y-2 text-xs">
          {contact.business_description && <p className="text-muted-foreground">{contact.business_description}</p>}
          {contact.star_rating ? <p className="flex items-center gap-1">{"⭐".repeat(Math.floor(contact.star_rating))} <span className="text-muted-foreground">({contact.star_rating})</span></p> : null}
        </div>
      )}

      <button onClick={() => openGoogleSearch(contact)} className="flex items-center justify-center gap-2 w-full py-2.5 bg-blue-600 text-white rounded-xl text-sm font-bold hover:bg-blue-700 transition-colors shadow-sm"><Search className="w-4 h-4" /> Google Search: {contact.company || contact.name} · {searchLocation}</button>
      </div>
      )}

      {/* Modals */}
      {showCreate && <CreateActivityModal mode="call" contactId={contact.id} onClose={() => setShowCreate(false)} emailDisabled={!contact.email} onMeeting={() => { setShowCreate(false); onBookMeeting(); }} onEmail={() => { setShowCreate(false); setShowEmail(true); }} onTask={() => { setShowCreate(false); setShowTask(true); }} onSequence={() => { setShowCreate(false); handleSequenceFromModal("Send Info"); }} />}
      {showEmail && <SendEmailModal contact={contact} templates={templates} onClose={() => setShowEmail(false)} onSent={handleSendEmail} />}
      {showTask && <TaskModal contact={contact} onClose={() => setShowTask(false)} onSave={handleTaskSave} />}
      {showHistory && <AccountHistoryModal contact={contact} onClose={() => setShowHistory(false)} />}
      {showSettings && <ContactSettingsModal contact={contact} onUpdate={onUpdateContact} onClose={() => setShowSettings(false)} />}
      {showCommError && <CommErrorModal contact={contact} onClose={() => setShowCommError(false)} onSave={handleCommError} />}
      {showMediaPlayer && contact.media_files?.length > 0 && (
        <MediaPlayer
          files={contact.media_files}
          initialIndex={showMediaPlayer.index || 0}
          onClose={() => setShowMediaPlayer(null)}
          onUpdateFile={async (idx, updatedFile) => {
            const media = [...(contact.media_files || [])];
            media[idx] = updatedFile;
            await onUpdateContact({ media_files: media });
          }}
          contextLabel={`${contact.name} media`}
        />
      )}
    </div>
  );
}