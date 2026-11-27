import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, AlertTriangle, Calendar, CheckCircle, ListTodo, Zap, Loader2, Trash2, Mail } from "lucide-react";

export default function LostPhaseConfirmModal({ contactId, contactName, openItems, onConfirm, onClose }) {
  const ws = useWorkspaceEntities();
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState({
    events: true,
    activities: true,
    todos: true,
    workflows: true,
    heldEmails: true,
  });
  const [pendingMsgs, setPendingMsgs] = useState([]);
  useEffect(() => {
    if (!contactId) return;
    base44.entities.PendingMessage.filter({ contact_id: contactId, status: "pending" }, "-created_date", 200)
      .then(setPendingMsgs).catch(() => {});
  }, [contactId]);

  const { events = [], activities = [], todos = [], enrollments = [] } = openItems || {};
  const totalOpen = events.length + activities.length + todos.length + enrollments.length + pendingMsgs.length;

  const handleConfirm = async () => {
    setLoading(true);
    try {
      const tasks = [];

      // Cancel calendar events and delete from Google Calendar
      if (selected.events) {
        for (const ev of events) {
          if (ev.google_event_id) {
            tasks.push(
              base44.functions.invoke("googleCalendar", { action: "delete", eventId: ev.google_event_id })
                .catch(e => console.error("GC delete failed:", e))
            );
          }
          tasks.push(ws.update("CalendarEvent", ev.id, { status: "cancelled", outcome: "other", outcome_notes: "Cancelled — contact moved to Lost" }).catch(() => {}));
        }
      }

      // Cancel planned activities
      if (selected.activities) {
        for (const act of activities) {
          tasks.push(ws.update("Activity", act.id, { status: "cancelled" }).catch(() => {}));
        }
      }

      // Cancel open todos
      if (selected.todos) {
        for (const todo of todos) {
          tasks.push(ws.update("TodoItem", todo.id, { status: "cancelled" }).catch(() => {}));
        }
      }

      // Stop active workflow enrollments
      if (selected.workflows) {
        for (const enr of enrollments) {
          tasks.push(ws.update("WorkflowEnrollment", enr.id, { status: "stopped", stop_reason: "Contact moved to Lost phase" }).catch(() => {}));
        }
      }

      // Skip held-for-review emails so they never send to this lost contact
      if (selected.heldEmails) {
        for (const pm of pendingMsgs) {
          tasks.push(base44.entities.PendingMessage.update(pm.id, { status: "skipped" }).catch(() => {}));
        }
      }

      await Promise.all(tasks);
      onConfirm?.();
    } catch (e) {
      console.error("Lost phase cleanup error:", e);
      alert("Some items could not be closed. Check console for details.");
    } finally {
      setLoading(false);
    }
  };

  const toggle = (key) => setSelected(prev => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="fixed inset-0 bg-black/70 z-[60] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border">
        <div className="flex items-center justify-between p-5 border-b border-border bg-red-50 dark:bg-red-950/20">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-600" />
            <div>
              <h3 className="font-syne font-bold text-red-700 dark:text-red-400">Moved to Lost Phase</h3>
              <p className="text-xs text-muted-foreground">{contactName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm text-muted-foreground">
            This contact has <span className="font-bold text-foreground">{totalOpen} open item{totalOpen !== 1 ? "s" : ""}</span> that may generate emails or calendar reminders. Close them all to stop bothering this lost lead?
          </p>

          <div className="space-y-2">
            {events.length > 0 && (
              <ToggleRow
                icon={Calendar} color="text-purple-500" bg="bg-purple-50 dark:bg-purple-950/30"
                label="Calendar Events" count={events.length}
                checked={selected.events} onToggle={() => toggle("events")}
                detail={events.map(e => `${e.title} (${e.date})`).join(", ")}
              />
            )}
            {activities.length > 0 && (
              <ToggleRow
                icon={CheckCircle} color="text-blue-500" bg="bg-blue-50 dark:bg-blue-950/30"
                label="Planned Activities" count={activities.length}
                checked={selected.activities} onToggle={() => toggle("activities")}
                detail={activities.map(a => a.subject).join(", ")}
              />
            )}
            {todos.length > 0 && (
              <ToggleRow
                icon={ListTodo} color="text-orange-500" bg="bg-orange-50 dark:bg-orange-950/30"
                label="Open Tasks" count={todos.length}
                checked={selected.todos} onToggle={() => toggle("todos")}
                detail={todos.map(t => t.title).join(", ")}
              />
            )}
            {enrollments.length > 0 && (
              <ToggleRow
                icon={Zap} color="text-pink-500" bg="bg-pink-50 dark:bg-pink-950/30"
                label="Active Workflows" count={enrollments.length}
                checked={selected.workflows} onToggle={() => toggle("workflows")}
                detail={enrollments.map(e => e.automation_name).join(", ")}
              />
            )}
            {pendingMsgs.length > 0 && (
              <ToggleRow
                icon={Mail} color="text-cyan-500" bg="bg-cyan-50 dark:bg-cyan-950/30"
                label="Held Emails (Review Queue)" count={pendingMsgs.length}
                checked={selected.heldEmails} onToggle={() => toggle("heldEmails")}
                detail={pendingMsgs.map(m => m.subject || "(no subject)").join(", ")}
              />
            )}
            {totalOpen === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">No open items found for this contact.</p>
            )}
          </div>

          {totalOpen > 0 && (
            <div className="p-3 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-lg">
              <p className="text-xs text-amber-700 dark:text-amber-400">
                <strong>What happens:</strong> Calendar events are deleted from Google Calendar, activities and tasks are marked cancelled, and workflow automations are stopped. This prevents any future emails or reminders from going to this contact.
              </p>
            </div>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-border rounded-xl text-sm hover:bg-muted">Keep Open</button>
          <button
            onClick={handleConfirm}
            disabled={loading || totalOpen === 0}
            className="flex-1 px-4 py-2.5 bg-red-600 text-white rounded-xl text-sm font-medium hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />} Close All & Stop
          </button>
        </div>
      </div>
    </div>
  );
}

function ToggleRow({ icon: Icon, color, bg, label, count, checked, onToggle, detail }) {
  return (
    <div className={`p-3 rounded-xl border transition-colors ${checked ? "border-primary/40 bg-primary/5" : "border-border"}`}>
      <label className="flex items-center gap-3 cursor-pointer">
        <input type="checkbox" checked={checked} onChange={onToggle} className="w-4 h-4 rounded" />
        <div className={`w-8 h-8 rounded-lg ${bg} flex items-center justify-center flex-shrink-0`}>
          <Icon className={`w-4 h-4 ${color}`} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium">{label} <span className="text-muted-foreground">({count})</span></p>
          <p className="text-xs text-muted-foreground truncate">{detail}</p>
        </div>
      </label>
    </div>
  );
}