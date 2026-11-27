import { useState, useEffect } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, Loader2, Users, CheckCircle2, Clock, AlertCircle, PlayCircle, StopCircle, ListOrdered, Eye, MessageCircleReply } from "lucide-react";
import { useNavigate } from "react-router-dom";
import WorkflowQueueModal from "./WorkflowQueueModal";

const STATUS_META = {
  active: { label: "Active", icon: PlayCircle, color: "text-blue-600", bg: "bg-blue-100 dark:bg-blue-900/30" },
  paused: { label: "Paused", icon: Clock, color: "text-amber-600", bg: "bg-amber-100 dark:bg-amber-900/30" },
  completed: { label: "Completed", icon: CheckCircle2, color: "text-green-600", bg: "bg-green-100 dark:bg-green-900/30" },
  stopped: { label: "Stopped", icon: StopCircle, color: "text-red-600", bg: "bg-red-100 dark:bg-red-900/30" },
  failed: { label: "Failed", icon: AlertCircle, color: "text-red-600", bg: "bg-red-100 dark:bg-red-900/30" },
};

export default function WorkflowContactsModal({ automation, onClose }) {
  const ws = useWorkspaceEntities();
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("active");
  const [showQueue, setShowQueue] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const load = async () => {
      try {
        const [enrs, allContacts] = await Promise.all([
          ws.filter("WorkflowEnrollment", { automation_id: automation.id }),
          ws.list("Contact", "-updated_date", 10000).catch(() => []),
        ]);
        setEnrollments(enrs || []);
        setContacts(allContacts || []);
      } catch (e) { console.error("Load enrollments error:", e); }
      finally { setLoading(false); }
    };
    load();
  }, [automation.id, ws.isTeamMode, reloadKey]);

  const contactMap = new Map(contacts.map(c => [c.id, c]));
  const active = enrollments.filter(e => e.status === "active" || e.status === "paused");
  const completed = enrollments.filter(e => e.status === "completed");
  const stopped = enrollments.filter(e => e.status === "stopped" || e.status === "failed");

  const tabData = { active, completed, stopped };
  const displayed = tabData[tab] || [];
  const openedCount = enrollments.filter(e => (e.opens || 0) > 0).length;
  const repliedCount = enrollments.filter(e => !!e.last_reply_at).length;

  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border max-h-[85vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div>
            <h3 className="font-syne font-bold text-lg flex items-center gap-2">
              <Users className="w-5 h-5 text-primary" />
              {automation.name}
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {enrollments.length} total enrollment{enrollments.length !== 1 ? "s" : ""} · {active.length} active · {completed.length} completed
              {openedCount > 0 ? ` · ${openedCount} opened` : ""}
              {repliedCount > 0 ? ` · ${repliedCount} replied` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setShowQueue(true)} className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex items-center gap-1.5">
              <ListOrdered className="w-3.5 h-3.5" /> Queue People
            </button>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
          </div>
        </div>

        <div className="flex gap-1 p-3 border-b border-border">
          {[
            { key: "active", label: "Active", count: active.length, color: "text-blue-600" },
            { key: "completed", label: "Completed", count: completed.length, color: "text-green-600" },
            { key: "stopped", label: "Stopped", count: stopped.length, color: "text-red-600" },
          ].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all ${tab === t.key ? "bg-primary text-white" : "hover:bg-muted text-muted-foreground"}`}>
              {t.label}
              <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${tab === t.key ? "bg-white/20 text-white" : "bg-muted"}`}>{t.count}</span>
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : displayed.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No {tab} enrollments</p>
            </div>
          ) : (
            <div className="space-y-2">
              {displayed.map(enr => {
                const contact = contactMap.get(enr.contact_id);
                const meta = STATUS_META[enr.status] || STATUS_META.active;
                const Icon = meta.icon;
                return (
                  <div key={enr.id} className="flex items-center gap-3 p-3 bg-muted/30 rounded-xl border border-border hover:bg-muted/50 transition-colors">
                    <div className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 bg-muted">
                      {contact?.photo_url ? (
                        <img src={contact.photo_url} alt="" className="w-9 h-9 rounded-lg object-cover" />
                      ) : (
                        <span className="text-sm font-bold text-muted-foreground">{(enr.contact_name || "?")[0]?.toUpperCase()}</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <button onClick={() => { navigate(`/add-lead?id=${enr.contact_id}`); onClose(); }}
                        className="text-sm font-medium text-left hover:text-primary truncate block">
                        {enr.contact_name || contact?.name || "Unknown"}
                      </button>
                      <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        {contact?.company && <span className="text-xs text-muted-foreground truncate">{contact.company}</span>}
                        <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full flex items-center gap-0.5 ${meta.bg} ${meta.color}`}>
                          <Icon className="w-2.5 h-2.5" /> {meta.label}
                        </span>
                        {enr.current_step_index != null && enr.status === "active" && (
                          <span className="text-[10px] text-muted-foreground">Step {enr.current_step_index + 1}</span>
                        )}
                        {(enr.opens || 0) > 0 && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300 flex items-center gap-0.5">
                            <Eye className="w-2.5 h-2.5" /> Opened{enr.opens > 1 ? ` ${enr.opens}×` : ""}
                          </span>
                        )}
                        {enr.last_reply_at && (
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 flex items-center gap-0.5">
                            <MessageCircleReply className="w-2.5 h-2.5" /> Replied
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      {enr.started_at && <p className="text-[10px] text-muted-foreground">Started {new Date(enr.started_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>}
                      {enr.completed_at && <p className="text-[10px] text-green-600">Done {new Date(enr.completed_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>}
                      {enr.last_sent_at && <p className="text-[10px] text-muted-foreground">Last sent {new Date(enr.last_sent_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      {showQueue && (
        <WorkflowQueueModal
          automation={automation}
          onClose={() => setShowQueue(false)}
          onQueued={() => setReloadKey(k => k + 1)}
        />
      )}
    </div>
  );
}