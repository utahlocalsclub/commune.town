import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { base44 } from "@/api/base44Client";
import { Phone, ListTodo, Calendar, Play, Loader2, CheckCircle2, Clock, ChevronRight, AlertCircle, RotateCcw } from "lucide-react";
import SendMessageModal from "@/components/SendMessageModal";
import ReviewQueue from "@/components/Today/ReviewQueue";
import BadEmailsPanel from "@/components/Today/BadEmailsPanel";
import TodayTasksPanel from "@/components/Today/TodayTasksPanel";
import TodayActivityRow from "@/components/Today/TodayActivityRow";
import { markContactTasksReplied } from "@/lib/taskReplied";

export default function Today() {
  const ws = useWorkspaceEntities();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [callbacks, setCallbacks] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [meetings, setMeetings] = useState([]);
  const [failed, setFailed] = useState([]);
  const [resend, setResend] = useState(null);
  const [creating, setCreating] = useState(false);
  const [oppByContact, setOppByContact] = useState({});

  const load = async () => {
    setLoading(true);
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59).toISOString();
    const todayDate = now.toISOString().split("T")[0];

    const [contacts, todos, events, failedActs, opps] = await Promise.all([
      ws.list("Contact", "-followup_date", 10000).catch(() => []),
      ws.list("TodoItem", "-due_date", 500).catch(() => []),
      ws.list("CalendarEvent", "-date", 500).catch(() => []),
      base44.entities.Activity.filter({ delivery_status: "failed" }, "-created_date", 200).catch(() => []),
      ws.list("Opportunity", "-updated_date", 1000).catch(() => []),
    ]);
    setFailed(failedActs || []);

    // Contacts with a deal in Closed Lost should never surface for follow-up.
    const lostContactIds = new Set(
      (opps || [])
        .filter(o => o.status === "lost" || /lost/i.test(o.pipeline_stage || "") || o.pipeline_phase === "Lost")
        .map(o => o.contact_id).filter(Boolean)
    );

    const cbs = (contacts || [])
      .filter(c => c.followup_date && new Date(c.followup_date) <= new Date(endOfToday) && !c.archived && !c.do_not_call && !lostContactIds.has(c.id))
      .sort((a, b) => new Date(a.followup_date) - new Date(b.followup_date));
    setCallbacks(cbs);

    const PR = { high: 0, medium: 1, low: 2 };
    const rank = (p) => (PR[p] ?? 1);
    setTasks((todos || []).filter(t => t.status !== "completed" && !lostContactIds.has(t.contact_id)));
    // Build a contact → opportunity lookup for navigating to the opportunity contact card
    const oppByContact = {};
    (opps || []).forEach(o => {
      if (o.status === "lost" || /lost/i.test(o.pipeline_stage || "")) return;
      if (!oppByContact[o.contact_id] || new Date(o.updated_date || 0) > new Date(oppByContact[o.contact_id].updated_date || 0)) {
        oppByContact[o.contact_id] = o;
      }
    });
    setOppByContact(oppByContact);

    const todaysMeetings = (events || []).filter(e => e.date === todayDate && e.status !== "cancelled" && e.type !== "Task" && !lostContactIds.has(e.contact_id)).sort((a, b) => (rank(a.priority) - rank(b.priority)) || ((a.time || "").localeCompare(b.time || "")));
    setMeetings(todaysMeetings);
    setLoading(false);
  };

  useEffect(() => { load(); }, [ws.isTeamMode]);

  const startCallList = async () => {
    if (!callbacks.length) return;
    setCreating(true);
    try {
      const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const list = await ws.create("CallListGroup", {
        name: `Today's Callbacks — ${today}`,
        contact_ids: callbacks.map(c => c.id),
        source: "crm_selection",
        total_contacts: callbacks.length,
        status: "active",
      });
      navigate(`/call-session/${list.id}`);
    } catch (e) {
      alert("Failed to create list: " + (e?.message || e));
    } finally {
      setCreating(false);
    }
  };

  const completeTask = async (t) => {
    await ws.update("TodoItem", t.id, { status: "completed" });
    setTasks(prev => prev.filter(x => x.id !== t.id));
  };

  const rebookTask = async (t, dt) => {
    await ws.update("TodoItem", t.id, { due_date: new Date(dt).toISOString() });
    load();
  };

  const completeCallback = async (c) => {
    await ws.update("Contact", c.id, { followup_date: null, last_activity: new Date().toISOString() });
    setCallbacks(prev => prev.filter(x => x.id !== c.id));
  };
  const rebookCallback = async (c, dt) => {
    await ws.update("Contact", c.id, { followup_date: new Date(dt).toISOString() });
    load();
  };

  const completeMeeting = async (m) => {
    await ws.update("CalendarEvent", m.id, { status: "completed" });
    setMeetings(prev => prev.filter(x => x.id !== m.id));
  };
  const rebookMeeting = async (m, dt) => {
    const iso = new Date(dt);
    await ws.update("CalendarEvent", m.id, { date: iso.toISOString().split("T")[0], time: iso.toTimeString().slice(0, 5) });
    load();
  };

  const handleResend = async (a) => {
    let contact = null;
    if (a.contact_id) { try { contact = await base44.entities.Contact.get(a.contact_id); } catch (e) {} }
    const pseudoEmail = (a.contact_name || "").includes("@") ? a.contact_name : "";
    setResend({ activity: a, contact: contact || (pseudoEmail ? { email: pseudoEmail, name: a.contact_name } : { name: a.contact_name || "" }) });
  };
  const onResendSent = async () => {
    if (resend?.activity) {
      try { await base44.entities.Activity.delete(resend.activity.id); } catch (e) {}
      if (resend.activity.contact_id) { try { await markContactTasksReplied(resend.activity.contact_id); } catch (e) {} }
      setResend(null);
      load();
    } else { setResend(null); }
  };

  const fmtTime = (iso) => new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  const fmtDate = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl md:text-3xl font-syne font-bold">Today</h1>
            <p className="text-muted-foreground text-sm mt-0.5">
              {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · {callbacks.length} callbacks · {tasks.length} tasks · {meetings.length} meetings
            </p>
          </div>
          <button onClick={startCallList} disabled={!callbacks.length || creating} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-medium hover:bg-primary/90 shadow-lg shadow-primary/20 disabled:opacity-50">
            {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Start today's call list
          </button>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
        ) : (
          <>
            <ReviewQueue />

            <BadEmailsPanel />

            {/* Failed communications */}
            <Section icon={AlertCircle} title="Failed Communications" count={failed.length} color="text-red-600">
              {failed.length === 0 ? <Empty text="No failed sends — everything went through ✓" /> : failed.map(a => (
                <TodayActivityRow key={a.id} icon={AlertCircle} iconClass="bg-red-100 text-red-700"
                  title={a.subject || "Untitled"}
                  subtitle={`${a.contact_name || "—"} · ${a.error_message ? a.error_message.slice(0, 80) : "Send failed"}`}
                  reason={a.error_message || "This email failed to deliver. Open it in the Communication Hub to reply, or resend below."}
                  contactId={a.contact_id} hubLabel="Open in Hub" onComplete={null} onRebook={null}>
                  <button onClick={() => handleResend(a)} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg bg-red-600 text-white hover:bg-red-700"><RotateCcw className="w-3 h-3" /> Resend</button>
                </TodayActivityRow>
              ))}
            </Section>

            {/* Meetings */}
            <Section icon={Calendar} title="Today's Meetings" count={meetings.length} color="text-green-600">
              {meetings.length === 0 ? <Empty text="No meetings scheduled today" /> : meetings.map(m => (
                <TodayActivityRow key={m.id} icon={Calendar} iconClass="bg-green-100 text-green-700"
                  title={m.title}
                  subtitle={`${m.time ? `${m.time} · ${m.duration_minutes || 60}min` : "All day"}${m.location ? ` · ${m.location}` : ""}`}
                  meta={<PriorityPill priority={m.priority} />}
                  reason={m.description || "Meeting scheduled — click Complete when done, or Reschedule."}
                  contactId={m.contact_id} oppId={oppByContact[m.contact_id]?.id} hubLabel="Open email in Hub"
                  onComplete={() => completeMeeting(m)}
                  onRebook={(dt) => rebookMeeting(m, dt)} rebookLabel="Reschedule" />
              ))}
            </Section>

            {/* Calls to make */}
            <Section icon={Phone} title="Calls to Make (Follow-ups)" count={callbacks.length} color="text-primary">
              {callbacks.length === 0 ? <Empty text="No callbacks due — you're all caught up! 🎉" /> : callbacks.map(c => {
                const lastLog = (c.activity_log || []).filter(e => !e.removed).slice(-1)[0];
                const reason = c.followup_notes || (lastLog ? `[${lastLog.type || "activity"}] ${lastLog.note || ""}` : "Scheduled follow-up call.");
                const overdue = new Date(c.followup_date) < new Date(new Date().setHours(0, 0, 0, 0));
                return (
                  <TodayActivityRow key={c.id} icon={Phone} iconClass="bg-primary/10 text-primary"
                    title={c.name || "Unknown"}
                    subtitle={`${c.phone || "No phone"}${c.company ? ` · ${c.company}` : ""}`}
                    meta={<div className="text-right"><p className={`text-xs font-medium ${overdue ? "text-red-600" : "text-amber-600"}`}>{fmtDate(c.followup_date)} {fmtTime(c.followup_date)}</p>{c.call_list_status && <p className="text-[10px] text-muted-foreground capitalize">{c.call_list_status.replace(/_/g, " ")}</p>}</div>}
                    reason={reason}
                    contactId={c.id} oppId={oppByContact[c.id]?.id} hubLabel="Open email in Hub"
                    onComplete={() => completeCallback(c)}
                    onRebook={(dt) => rebookCallback(c, dt)} />
                );
              })}
            </Section>

            {/* Tasks */}
            <TodayTasksPanel tasks={tasks} completeTask={completeTask} rebookTask={rebookTask} fmtDate={fmtDate} fmtTime={fmtTime} oppByContact={oppByContact} />
          </>
        )}

        {resend && (
          <SendMessageModal
            contact={resend.contact}
            initialSubject={resend.activity.subject || "Resend"}
            initialBody={resend.activity.description || ""}
            onClose={() => setResend(null)}
            onSent={onResendSent}
          />
        )}
      </div>
    </div>
  );
}

function Section({ icon: Icon, title, count, color, children }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 px-1">
        <Icon className={`w-4 h-4 ${color}`} />
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-xs font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full">{count}</span>
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}

function Empty({ text }) {
  return <div className="text-center py-6 text-sm text-muted-foreground bg-card border border-dashed border-border rounded-xl">{text}</div>;
}

function PriorityPill({ priority }) {
  if (!priority) return null;
  const cls = priority === "high" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
    : priority === "medium" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
    : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
  return <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded-full ${cls}`}>{priority}</span>;
}