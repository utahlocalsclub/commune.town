import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Calendar, ListTodo, Zap, Mail, Clock, AlertCircle, ChevronRight } from "lucide-react";

/**
 * Shows a prominent notification bar at the top of the contact card listing
 * all pending items: meetings, tasks, active workflows, pending emails, and
 * planned activities. Each badge is clickable to jump to that section.
 */
export default function ContactNotificationBar({ contactId, onJumpTo }) {
  const [items, setItems] = useState({ meetings: [], tasks: [], workflows: [], pendingMsgs: [], activities: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!contactId) { setLoading(false); return; }
    let active = true;
    Promise.all([
      base44.entities.CalendarEvent.filter({ contact_id: contactId, status: "scheduled" }).catch(() => []),
      base44.entities.TodoItem.filter({ contact_id: contactId }).catch(() => []),
      base44.entities.WorkflowEnrollment.filter({ contact_id: contactId, status: "active" }).catch(() => []),
      base44.entities.PendingMessage.filter({ contact_id: contactId, status: "pending" }).catch(() => []),
      base44.entities.Activity.filter({ contact_id: contactId }).catch(() => []),
    ]).then(([meetings, todos, workflows, pendingMsgs, activities]) => {
      if (!active) return;
      setItems({
        meetings: (meetings || []).filter(m => m.status === "scheduled"),
        tasks: (todos || []).filter(t => t.status !== "completed" && t.status !== "cancelled"),
        workflows: workflows || [],
        pendingMsgs: pendingMsgs || [],
        activities: (activities || []).filter(a => a.status === "planned" || a.status === "overdue"),
      });
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [contactId]);

  const { meetings, tasks, workflows, pendingMsgs, activities } = items;
  const totalPending = meetings.length + tasks.length + workflows.length + pendingMsgs.length + activities.length;

  if (loading || totalPending === 0) return null;

  const badges = [
    { key: "meetings", count: meetings.length, label: "Meeting", icon: Calendar, color: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400" },
    { key: "tasks", count: tasks.length, label: "Task", icon: ListTodo, color: "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400" },
    { key: "workflows", count: workflows.length, label: "Workflow", icon: Zap, color: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400" },
    { key: "pendingMsgs", count: pendingMsgs.length, label: "Email", icon: Mail, color: "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400" },
    { key: "activities", count: activities.length, label: "Activity", icon: Clock, color: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400" },
  ].filter(b => b.count > 0);

  const overdueTasks = tasks.filter(t => t.due_date && new Date(t.due_date) < new Date());
  const overdueMeetings = meetings.filter(m => m.date && new Date(m.date + "T" + (m.time || "00:00")) < new Date());
  const hasOverdue = overdueTasks.length + overdueMeetings.length > 0;

  return (
    <div className={`mx-4 rounded-xl border p-3 ${hasOverdue ? "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900" : "bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-900"}`}>
      <div className="flex items-center gap-2 mb-2">
        {hasOverdue ? (
          <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
        ) : (
          <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
        )}
        <span className={`text-xs font-semibold ${hasOverdue ? "text-red-700 dark:text-red-400" : "text-amber-700 dark:text-amber-400"}`}>
          {totalPending} pending item{totalPending !== 1 ? "s" : ""}
          {hasOverdue && ` · ${overdueTasks.length + overdueMeetings.length} overdue`}
        </span>
      </div>
      <div className="flex items-center gap-2 flex-wrap">
        {badges.map(b => {
          const Icon = b.icon;
          return (
            <button
              key={b.key}
              onClick={() => onJumpTo?.(b.key)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium ${b.color} hover:opacity-80 transition-opacity`}
              title={`${b.count} ${b.label}${b.count !== 1 ? "s" : ""} pending`}
            >
              <Icon className="w-3 h-3" />
              <span>{b.count}</span>
              <span className="hidden sm:inline">{b.label}{b.count !== 1 ? "s" : ""}</span>
              <ChevronRight className="w-3 h-3 opacity-50" />
            </button>
          );
        })}
      </div>
    </div>
  );
}