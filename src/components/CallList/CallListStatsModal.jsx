import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, Calendar, Clock, Phone, Mail, Zap, Calendar as CalIcon, ListTodo, Voicemail, MessageSquare, PhoneCall, CheckCircle2, Trash2, Eye, ChevronDown, ChevronRight, ExternalLink, AlertTriangle, MessageCircle, FileText, Tag, Briefcase, Download, FileBarChart } from "lucide-react";
import CallReport from "./CallReport";
import CallTimingInsights from "./CallTimingInsights";

const ACT_ICONS = {
  call: { Icon: PhoneCall, color: "text-primary" },
  left_vm: { Icon: Voicemail, color: "text-slate-600" },
  left_message: { Icon: MessageSquare, color: "text-teal-600" },
  text: { Icon: MessageCircle, color: "text-cyan-600" },
  email: { Icon: Mail, color: "text-indigo-600" },
  meeting: { Icon: Calendar, color: "text-green-600" },
  todo: { Icon: ListTodo, color: "text-purple-600" },
  call_back: { Icon: Clock, color: "text-amber-600" },
  comm_error: { Icon: AlertTriangle, color: "text-red-500" },
  note: { Icon: FileText, color: "text-muted-foreground" },
  tag: { Icon: Tag, color: "text-muted-foreground" },
  sequence: { Icon: Zap, color: "text-pink-600" },
  pipeline: { Icon: Briefcase, color: "text-indigo-600" },
};

const fmt = (s) => `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
const fmtDate = (d) => d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export default function CallListStatsModal({ list, onClose }) {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [sessions, setSessions] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedSession, setExpandedSession] = useState(null);
  const [expandedContact, setExpandedContact] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const [sessionData, allContacts] = await Promise.all([
          ws.filter("CallSession", { list_id: list.id }, "-completed_at", 50),
          ws.list("Contact", "-updated_date", 10000)
        ]);
        setSessions(sessionData || []);
        const listContacts = (allContacts || []).filter(c => (list.contact_ids || []).includes(c.id));
        setContacts(listContacts);
        const active = (sessionData || []).find(s => s.is_active !== false && !s.completed_at);
        setActiveSession(active || null);
      } catch (err) {
        console.error("Error loading list stats:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [list.id]);

  const sessionEntries = sessions.reduce((a, s) => a + (s.session_log?.length || 0), 0);
  const totalTime = sessions.reduce((a, s) => a + (s.total_seconds || 0), 0);
  const combinedLog = sessions.flatMap(s => (s.session_log || []).map(e => ({ ...e, _sessionId: s.id, _sessionRun: s.completion_number })));
  // Calls actually made = Call button was pressed (callMade), even when no one
  // spoke / no VM was left. Distinct from sessionEntries (contacts advanced through).
  const sessionCallsMade = combinedLog.filter(c => (c.callMade ?? c.call_made)).length;
  // Cumulative call count from contact records (authoritative for total calls
  // ever made to these contacts, including outside of sessions)
  const cumulativeCallCount = contacts.reduce((a, c) => a + (c.call_count || 0), 0);
  const downloadCSV = () => {
    const rows = [["Name", "Company", "Phone", "Email", "Calls", "Spoken To", "Meetings", "Emails", "Left VM", "Left Msg", "Texts", "Comm Errors", "Tags", "Notes"]];
    contacts.forEach(c => {
      rows.push([c.name || "", c.company || "", c.phone || "", c.email || "", c.call_count || 0, c.spoken_to_count || 0, c.meetings_count || 0, c.emails_count || 0, c.left_vm_count || 0, c.left_message_count || 0, c.texts_sent_count || 0, c.comm_errors_count || 0, (c.tags || []).join("; "), (c.call_notes || "").replace(/[\r\n]+/g, " ")].map(v => `"${String(v).replace(/"/g, '""')}"`).join(","));
    });
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = `${(list.name || "call_list").replace(/[^a-z0-9]/gi, "_")}_stats.csv`; a.click(); URL.revokeObjectURL(url);
  };
  const meetings = contacts.reduce((a, c) => a + (c.meetings_count || 0), 0);
  const sessionEmails = combinedLog.reduce((a, c) => a + ((c.templatesUsed || c.templates_used || []).length), 0);
  const emails = Math.max(contacts.reduce((a, c) => a + (c.emails_count || 0), 0), sessionEmails);
  const spokenTo = contacts.reduce((a, c) => a + (c.spoken_to_count || 0), 0);
  const leftVMs = contacts.reduce((a, c) => a + (c.left_vm_count || 0), 0);
  const leftMsgs = contacts.reduce((a, c) => a + (c.left_message_count || 0), 0);
  // Per-session action counts from session logs (button pushes during sessions)
  const sessionSpokenTo = combinedLog.filter(c => (c.spokenTo ?? c.spoken_to)).length;
  const sessionLeftVM = combinedLog.filter(c => (c.leftVM ?? c.left_vm)).length;
  const sessionLeftMsg = combinedLog.filter(c => (c.leftMessage ?? c.left_message)).length;
  const sessionSentText = combinedLog.filter(c => (c.sentText ?? c.sent_text)).length;
  const sessionCommErrors = combinedLog.filter(c => (c.commError ?? c.comm_error)).length;
  const sessionMeetings = combinedLog.filter(c => (c.meetingBooked ?? c.meeting_booked)).length;
  const sessionTodos = combinedLog.filter(c => (c.todoAdded ?? c.todo_added)).length;
  const sessionAutomations = combinedLog.reduce((a, c) => a + ((c.automations || []).length), 0);
  const sessionTemplates = combinedLog.reduce((a, c) => a + ((c.templatesUsed || c.templates_used || []).length), 0);
  const sessionTags = combinedLog.reduce((a, c) => a + ((c.tagsAdded || c.tags_added || []).length), 0);
  // Time split: accounts you actually CALLED vs accounts you skipped / researched
  // without dialing. The call average only counts accounts where a call was made.
  const calledTime = combinedLog.filter(c => (c.callMade ?? c.call_made)).reduce((a, c) => a + ((c.timeOnPage ?? c.time_on_page) || 0), 0);
  const skippedTime = totalTime - calledTime;
  // Breakdown shows ONLY accounts with a real recorded activity (something the
  // user or an AI actually did) — not untouched contacts.
  const activeContacts = contacts.filter(c =>
    (c.call_count > 0) || (c.spoken_to_count > 0) || (c.meetings_count > 0) || (c.emails_count > 0) ||
    (c.left_vm_count > 0) || (c.left_message_count > 0) || (c.texts_sent_count > 0) || (c.comm_errors_count > 0) ||
    (c.activity_log || []).some(e => !e.removed)
  );

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-card rounded-xl shadow-2xl max-w-4xl w-full border border-border my-8">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="min-w-0">
            <h2 className="text-xl font-syne font-bold truncate">{list.name}</h2>
            <div className="flex flex-wrap gap-3 mt-1 text-xs text-muted-foreground">
              <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> Created {fmtDate(list.created_date)}</span>
              <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Last active {fmtDate(list.last_active_date || list.updated_date)}</span>
              {list.is_trashed && <span className="flex items-center gap-1 text-red-600"><Trash2 className="w-3 h-3" /> Trashed: {list.trashed_stage || 'Unknown stage'}</span>}
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded flex-shrink-0"><X className="w-5 h-5" /></button>
        </div>

        {loading ? (
          <div className="p-12 text-center"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin mx-auto" /></div>
        ) : (
          <div className="p-5 space-y-5 overflow-y-auto max-h-[70vh]">
            {/* Completion badge */}
            <div className="flex items-center gap-3 flex-wrap">
              <div className={`px-3 py-1.5 rounded-lg text-sm font-medium ${list.completion_count >= 3 ? "bg-green-100 text-green-700" : list.is_trashed ? "bg-red-100 text-red-700" : "bg-primary/10 text-primary"}`}>
                {list.is_trashed ? "🗑️ Trashed" : `Completed ${list.completion_count || 0}x`}
              </div>
              {activeSession && !list.is_trashed && (
                <div className="px-3 py-1.5 bg-amber-100 text-amber-700 rounded-lg text-sm font-medium flex items-center gap-1">
                  <Clock className="w-3 h-3" /> In Progress: {new Set((activeSession.session_log || []).map(e => e.contactId || e.contact_id).filter(Boolean)).size}/{activeSession.contacts_total || 0}
                </div>
              )}
              <div className="px-3 py-1.5 bg-muted rounded-lg text-sm font-medium">
                {contacts.length} contacts
              </div>
            </div>

            {/* Stats grid — session actions (button pushes during call sessions) */}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">All Sessions Combined ({sessionCallsMade} calls made · {sessionEntries} contacts)</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Stat icon={Phone} label="Calls Made" value={sessionCallsMade} color="text-primary" />
                <Stat icon={PhoneCall} label="Spoke To" value={sessionSpokenTo} color="text-emerald-600" />
                <Stat icon={Voicemail} label="Left VMs" value={sessionLeftVM} color="text-slate-600" />
                <Stat icon={MessageSquare} label="Left Msgs" value={sessionLeftMsg} color="text-teal-600" />
                <Stat icon={MessageCircle} label="Sent Texts" value={sessionSentText} color="text-cyan-600" />
                <Stat icon={AlertTriangle} label="Comm Errors" value={sessionCommErrors} color="text-red-500" />
                <Stat icon={CalIcon} label="Meetings Booked" value={sessionMeetings} color="text-green-600" />
                <Stat icon={ListTodo} label="Tasks Added" value={sessionTodos} color="text-purple-600" />
                <Stat icon={Mail} label="Emails Sent" value={sessionTemplates} color="text-indigo-600" />
                <Stat icon={Zap} label="Workflows Run" value={sessionAutomations} color="text-pink-600" />
                <Stat icon={Tag} label="Tags Added" value={sessionTags} color="text-amber-600" />
                <Stat icon={Clock} label="Total Session Time" value={fmt(totalTime)} color="text-blue-600" />
                <Stat icon={PhoneCall} label="Time on Called Accts" value={fmt(calledTime)} color="text-emerald-600" />
                <Stat icon={Clock} label="Time on Skipped Accts" value={fmt(skippedTime)} color="text-muted-foreground" />
              </div>
            </div>

            {/* Cumulative stats from contact records */}
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Cumulative (All-Time on Contact Records)</p>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Stat icon={Phone} label="Total Calls (All-Time)" value={cumulativeCallCount} color="text-primary" />
                <Stat icon={PhoneCall} label="Spoken To (All-Time)" value={spokenTo} color="text-emerald-600" />
                <Stat icon={CalIcon} label="Meetings (All-Time)" value={meetings} color="text-green-600" />
                <Stat icon={Mail} label="Emails (All-Time)" value={emails} color="text-indigo-600" />
                <Stat icon={Voicemail} label="Left VMs (All-Time)" value={leftVMs} color="text-slate-600" />
                <Stat icon={MessageSquare} label="Left Msgs (All-Time)" value={leftMsgs} color="text-teal-600" />
                <Stat icon={CheckCircle2} label="Run-Throughs" value={list.completion_count || 0} color="text-purple-600" />
              </div>
            </div>

            {/* Call timing insights — when you call most + which times/industries connect */}
            <CallTimingInsights sessionLog={combinedLog} contacts={contacts} />

            {/* Sessions */}
            <div>
              <h3 className="text-sm font-syne font-bold mb-2">Sessions ({sessions.length})</h3>
              {sessions.length === 0 ? (
                <p className="text-sm text-muted-foreground italic">No sessions yet.</p>
              ) : (
                <div className="space-y-2">
                  {sessions.map((s, i) => (
                    <div key={s.id || i} className="border border-border rounded-lg overflow-hidden">
                      <button onClick={() => setExpandedSession(expandedSession === s.id ? null : s.id)} className="w-full flex items-center justify-between p-3 hover:bg-muted/50">
                        <div className="flex items-center gap-2 text-left">
                          {expandedSession === s.id ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          <span className="text-sm font-medium">Run #{s.completion_number || (i + 1)}</span>
                          {s.is_active !== false && !s.completed_at ? (
                            <span className="text-xs px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded">In Progress</span>
                          ) : (
                            <span className="text-xs px-1.5 py-0.5 bg-green-100 text-green-700 rounded">Completed</span>
                          )}
                        </div>
                        <span className="text-xs text-muted-foreground">{s.contacts_called || 0}/{s.contacts_total || 0} called · {fmt(s.total_seconds || 0)} · {fmtDate(s.completed_at || s.started_at)}</span>
                      </button>
                      {expandedSession === s.id && (
                        <div className="p-3 bg-muted/30 border-t border-border space-y-2">
                          {/* Per-session mini-stats bar */}
                          <SessionMiniBar log={s.session_log || []} totalTime={s.total_seconds || 0} />
                          {/* Per-session report button */}
                          <button
                            onClick={() => { setActiveSession(s); setShowReport(true); }}
                            disabled={!s.session_log || s.session_log.length === 0}
                            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50"
                          >
                            <FileBarChart className="w-3.5 h-3.5" /> View This Session's Report
                          </button>
                          {/* Contact entries */}
                          <div className="space-y-1.5 max-h-60 overflow-y-auto">
                          {(s.session_log || []).map((raw, ci) => {
                            const c = { ...raw, contactId: raw.contactId ?? raw.contact_id, contactName: raw.contactName ?? raw.contact_name, phaseBefore: raw.phaseBefore ?? raw.phase_before, phaseAfter: raw.phaseAfter ?? raw.phase_after, timeOnPage: raw.timeOnPage ?? raw.time_on_page, spokenTo: raw.spokenTo ?? raw.spoken_to, leftVM: raw.leftVM ?? raw.left_vm, leftMessage: raw.leftMessage ?? raw.left_message, sentText: raw.sentText ?? raw.sent_text, commError: raw.commError ?? raw.comm_error, meetingBooked: raw.meetingBooked ?? raw.meeting_booked, todoAdded: raw.todoAdded ?? raw.todo_added, callLater: raw.callLater ?? raw.call_later, templatesUsed: raw.templatesUsed ?? raw.templates_used, tagsAdded: raw.tagsAdded ?? raw.tags_added, automations: raw.automations };
                            const hasChanges = (c.phaseAfter !== c.phaseBefore) || c.meetingBooked || c.todoAdded || c.callLater || c.leftVM || c.leftMessage || c.sentText || c.commError || c.spokenTo || (c.templatesUsed?.length > 0) || (c.automations?.length > 0) || (c.tagsAdded?.length > 0);
                            return (
                              <div key={ci} className="p-2 bg-card rounded-lg border border-border text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <button onClick={() => c.contactId && navigate(`/add-lead?id=${c.contactId}`)} className="font-medium truncate hover:text-primary flex items-center gap-1">
                                    {c.contactName}
                                    {c.contactId && <ExternalLink className="w-3 h-3 opacity-50" />}
                                  </button>
                                  <span className="text-muted-foreground flex-shrink-0">{fmt(c.timeOnPage || 0)}</span>
                                </div>
                                {hasChanges && (
                                  <div className="flex flex-wrap gap-1 mt-1">
                                    {c.spokenTo && <span className="text-emerald-600 bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded">📞 Spoke</span>}
                                    {c.phaseAfter !== c.phaseBefore && <span className="text-primary bg-primary/10 px-1.5 py-0.5 rounded">{c.phaseBefore} → {c.phaseAfter}</span>}
                                    {c.meetingBooked && <span className="text-green-600 bg-green-50 dark:bg-green-950/30 px-1.5 py-0.5 rounded">📅 Meeting</span>}
                                    {c.todoAdded && <span className="text-purple-600 bg-purple-50 dark:bg-purple-950/30 px-1.5 py-0.5 rounded">✓ Task</span>}
                                    {c.callLater && <span className="text-orange-600 bg-orange-50 dark:bg-orange-950/30 px-1.5 py-0.5 rounded">⏰ Later</span>}
                                    {c.leftVM && <span className="text-slate-600 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">📞 VM</span>}
                                    {c.leftMessage && <span className="text-teal-600 bg-teal-50 dark:bg-teal-950/30 px-1.5 py-0.5 rounded">💬 Msg</span>}
                                    {c.sentText && <span className="text-cyan-600 bg-cyan-50 dark:bg-cyan-950/30 px-1.5 py-0.5 rounded">📱 Text</span>}
                                    {c.commError && <span className="text-red-600 bg-red-50 dark:bg-red-950/30 px-1.5 py-0.5 rounded">⚠ Error</span>}
                                    {c.templatesUsed?.map(t => <span key={t} className="text-blue-600 bg-blue-50 dark:bg-blue-950/30 px-1.5 py-0.5 rounded">✉ {t}</span>)}
                                    {c.automations?.map(a => <span key={a} className="text-pink-600 bg-pink-50 dark:bg-pink-950/30 px-1.5 py-0.5 rounded">⚡ {a}</span>)}
                                    {c.tagsAdded?.map(t => <span key={t} className="text-muted-foreground bg-muted px-1.5 py-0.5 rounded">#{t}</span>)}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                          {(!s.session_log || s.session_log.length === 0) && <p className="text-xs text-muted-foreground italic">No calls logged in this session.</p>}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Contact breakdown — expandable with full note timeline */}
            <div>
              <h3 className="text-sm font-syne font-bold mb-2">Accounts with Activity ({activeContacts.length}) — click a row to see notes</h3>
              <div className="space-y-1.5 max-h-[45vh] overflow-y-auto">
                {activeContacts.length === 0 && <p className="text-xs text-muted-foreground italic p-1">No activity recorded on any account yet.</p>}
                {activeContacts.map(c => {
                  const hasActivity = (c.call_count > 0) || (c.meetings_count > 0) || (c.emails_count > 0) || (c.spoken_to_count > 0) || (c.left_vm_count > 0) || (c.left_message_count > 0) || (c.texts_sent_count > 0) || (c.comm_errors_count > 0) || (c.call_notes) || (c.tags?.length > 0);
                  const log = (c.activity_log || []).filter(e => !e.removed).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
                  const isOpen = expandedContact === c.id;
                  return (
                    <div key={c.id} className={`bg-muted/20 rounded-lg border ${isOpen ? "border-primary/40" : "border-border"}`}>
                      <div className="flex items-center justify-between p-2">
                        <button onClick={() => setExpandedContact(isOpen ? null : c.id)} className="flex items-center gap-1.5 min-w-0 flex-1 text-left">
                          <ChevronRight className={`w-3.5 h-3.5 text-muted-foreground transition-transform flex-shrink-0 ${isOpen ? "rotate-90" : ""}`} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium truncate">{c.name}</p>
                            <p className="text-xs text-muted-foreground truncate">{c.company || c.phone || c.city || '—'}</p>
                          </div>
                        </button>
                        <div className="flex items-center gap-1.5 flex-shrink-0 text-xs">
                          {c.call_count > 0 && <span className="flex items-center gap-0.5 text-primary"><Phone className="w-3 h-3" />{c.call_count}</span>}
                          {c.spoken_to_count > 0 && <span className="flex items-center gap-0.5 text-emerald-600"><PhoneCall className="w-3 h-3" />{c.spoken_to_count}</span>}
                          {c.meetings_count > 0 && <span className="flex items-center gap-0.5 text-green-600"><CalIcon className="w-3 h-3" />{c.meetings_count}</span>}
                          {c.emails_count > 0 && <span className="flex items-center gap-0.5 text-indigo-600"><Mail className="w-3 h-3" />{c.emails_count}</span>}
                          {c.left_vm_count > 0 && <span className="flex items-center gap-0.5 text-slate-600"><Voicemail className="w-3 h-3" />{c.left_vm_count}</span>}
                          {c.left_message_count > 0 && <span className="flex items-center gap-0.5 text-teal-600"><MessageSquare className="w-3 h-3" />{c.left_message_count}</span>}
                          {c.texts_sent_count > 0 && <span className="flex items-center gap-0.5 text-cyan-600"><MessageCircle className="w-3 h-3" />{c.texts_sent_count}</span>}
                          {c.comm_errors_count > 0 && <span className="flex items-center gap-0.5 text-red-500"><AlertTriangle className="w-3 h-3" />{c.comm_errors_count}</span>}
                          {!hasActivity && <span className="text-muted-foreground">No activity</span>}
                          <button onClick={() => navigate(`/add-lead?id=${c.id}`)} className="ml-1 p-0.5 text-muted-foreground hover:text-primary" title="Open contact"><ExternalLink className="w-3 h-3" /></button>
                        </div>
                      </div>
                      {isOpen && (
                        <div className="px-2 pb-2 space-y-1">
                          {c.tags?.length > 0 && (
                            <div className="flex flex-wrap gap-1 pb-1">
                              {c.tags.map(t => <span key={t} className="text-[10px] px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">#{t}</span>)}
                            </div>
                          )}
                          {c.call_notes && (
                            <div className="p-1.5 bg-amber-50 dark:bg-amber-950/20 rounded text-xs border border-amber-200 dark:border-amber-900">
                              <span className="font-semibold text-amber-700">Call Notes: </span>{c.call_notes}
                            </div>
                          )}
                          {log.length === 0 ? <p className="text-xs text-muted-foreground italic px-1 py-1">No activity notes recorded.</p> : log.map((e, i) => {
                            const cfg = ACT_ICONS[e.type] || { Icon: ListTodo, color: "text-muted-foreground" };
                            return (
                              <button key={i} onClick={() => navigate(`/add-lead?id=${c.id}`)} className="w-full flex items-start gap-1.5 p-1.5 bg-card rounded-lg border border-border hover:border-primary/40 text-left">
                                <cfg.Icon className={`w-3 h-3 ${cfg.color} flex-shrink-0 mt-0.5`} />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs text-foreground break-words">{e.note || e.details || "—"}</p>
                                  <p className="text-[10px] text-muted-foreground">{fmtDate(e.timestamp)}</p>
                                </div>
                                <ExternalLink className="w-2.5 h-2.5 text-muted-foreground opacity-40 flex-shrink-0 mt-1" />
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <div className="p-5 border-t border-border flex flex-wrap gap-2">
          <button onClick={downloadCSV} className="flex-1 min-w-[140px] px-4 py-2.5 border border-border rounded-lg font-medium hover:bg-muted flex items-center justify-center gap-2"><Download className="w-4 h-4" /> Download CSV</button>
          <button onClick={() => { setActiveSession(null); setShowReport(true); }} disabled={combinedLog.length === 0} className="flex-1 min-w-[140px] px-4 py-2.5 bg-primary text-white rounded-lg font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"><FileBarChart className="w-4 h-4" /> View Combined Report</button>
          <button onClick={onClose} className="px-4 py-2.5 border border-border rounded-lg font-medium hover:bg-muted">Close</button>
        </div>

        {showReport && (
          <CallReport
            log={activeSession ? (activeSession.session_log || []) : combinedLog}
            listName={activeSession ? `${list.name} — Run #${activeSession.completion_number || (sessions.findIndex(s => s.id === activeSession.id) + 1)}` : `${list.name} — All Sessions`}
            sessionInfo={activeSession ? { runNumber: activeSession.completion_number, startedAt: activeSession.started_at, completedAt: activeSession.completed_at, totalTime: activeSession.total_seconds } : null}
            listStats={{ calls: activeSession ? (activeSession.session_log?.length || 0) : sessionEntries, totalSeconds: activeSession ? (activeSession.total_seconds || 0) : totalTime }}
            overallStats={{ calls: sessionEntries, totalSeconds: totalTime }}
            contacts={contacts}
            onContactClick={(id) => navigate(`/add-lead?id=${id}`)}
            onClose={() => { setShowReport(false); setActiveSession(null); }}
            onRestart={() => { setShowReport(false); setActiveSession(null); }}
          />
        )}
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, color }) {
  return (
    <div className="bg-muted/20 rounded-lg p-3 border border-border">
      <Icon className={`w-4 h-4 ${color} mb-1`} />
      <p className="text-xl font-syne font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

function SessionMiniBar({ log, totalTime }) {
  const L = (log || []).map(c => ({
    ...c,
    spokenTo: c.spokenTo ?? c.spoken_to,
    leftVM: c.leftVM ?? c.left_vm,
    leftMessage: c.leftMessage ?? c.left_message,
    sentText: c.sentText ?? c.sent_text,
    commError: c.commError ?? c.comm_error,
    meetingBooked: c.meetingBooked ?? c.meeting_booked,
    todoAdded: c.todoAdded ?? c.todo_added,
    templatesUsed: c.templatesUsed ?? c.templates_used,
    automations: c.automations,
    tagsAdded: c.tagsAdded ?? c.tags_added,
  }));
  const stats = [
    { label: "Calls", value: L.filter(c => c.callMade ?? c.call_made).length, color: "text-primary" },
    { label: "Spoke", value: L.filter(c => c.spokenTo).length, color: "text-emerald-600" },
    { label: "VM", value: L.filter(c => c.leftVM).length, color: "text-slate-600" },
    { label: "Msg", value: L.filter(c => c.leftMessage).length, color: "text-teal-600" },
    { label: "Text", value: L.filter(c => c.sentText).length, color: "text-cyan-600" },
    { label: "Error", value: L.filter(c => c.commError).length, color: "text-red-500" },
    { label: "Meet", value: L.filter(c => c.meetingBooked).length, color: "text-green-600" },
    { label: "Task", value: L.filter(c => c.todoAdded).length, color: "text-purple-600" },
    { label: "Email", value: L.reduce((a, c) => a + (c.templatesUsed?.length || 0), 0), color: "text-indigo-600" },
    { label: "Flow", value: L.reduce((a, c) => a + (c.automations?.length || 0), 0), color: "text-pink-600" },
    { label: "Time", value: fmt(totalTime), color: "text-blue-600" },
  ];
  return (
    <div className="flex flex-wrap gap-2">
      {stats.map(s => (
        <div key={s.label} className="flex items-center gap-1 px-2 py-1 bg-card rounded-lg border border-border">
          <span className={`text-sm font-bold ${s.color}`}>{s.value}</span>
          <span className="text-[9px] text-muted-foreground uppercase">{s.label}</span>
        </div>
      ))}
    </div>
  );
}