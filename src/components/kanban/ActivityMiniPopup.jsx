import { Users, Phone, Mail, ListTodo, Clock, X, CheckCircle2, Pencil, Calendar, Zap, Plus } from "lucide-react";

const TYPE_META = {
  meeting: { label: "Meeting", icon: Users, color: "text-green-600", bg: "bg-green-100 dark:bg-green-900/40" },
  call: { label: "Call", icon: Phone, color: "text-blue-600", bg: "bg-blue-100 dark:bg-blue-900/40" },
  email: { label: "Email", icon: Mail, color: "text-cyan-600", bg: "bg-cyan-100 dark:bg-cyan-900/40" },
  task: { label: "Tasks", icon: ListTodo, color: "text-purple-600", bg: "bg-purple-100 dark:bg-purple-900/40" },
  sequence: { label: "Sequence", icon: Zap, color: "text-pink-600", bg: "bg-pink-100 dark:bg-pink-900/40" },
};

function getActivityDate(activity) {
  if (!activity) return null;
  if (activity._type === "meeting") return activity.date;
  if (activity._type === "followup") return activity.followup_date;
  return activity.due_date;
}

export default function ActivityMiniPopup({ activity, card, anchorRect, onComplete, onCompleteAndNew, onEdit, onClose }) {
  if (!activity) return null;
  const meta = TYPE_META[activity._type] || TYPE_META.task;
  const Icon = meta.icon;
  const date = getActivityDate(activity);
  const dateLabel = date ? new Date(date).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
  const isOverdue = date && new Date(date) < new Date() && activity.status !== "completed";
  const title = activity.title || activity.subject || activity.summary || meta.label;
  const description = activity.description || activity.notes || "";
  const statusLabel = activity.status === "completed" ? "Completed" : activity.status === "planned" || activity.status === "scheduled" || activity.status === "pending" ? "Planned" : activity.status;

  // Use fixed positioning based on anchor rect to avoid being clipped by overflow containers
  const popupStyle = anchorRect ? {
    position: "fixed",
    left: Math.min(anchorRect.left, window.innerWidth - 240),
    top: anchorRect.top - 8,
    transform: "translateY(-100%)",
  } : { position: "fixed", left: 100, top: 100 };

  return (
    <>
      <div className="fixed inset-0 z-[60]" onClick={onClose} />
      <div className="fixed z-[70] w-56 bg-card border border-border rounded-xl shadow-2xl p-2.5" style={popupStyle} onClick={e => e.stopPropagation()}>
        <div className="flex items-start gap-2">
          <div className={`w-7 h-7 rounded-lg ${meta.bg} flex items-center justify-center flex-shrink-0`}>
            <Icon className={`w-3.5 h-3.5 ${meta.color}`} />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold truncate">{title}</p>
            <p className="text-[10px] text-muted-foreground">{meta.label} · {statusLabel}</p>
          </div>
          <button onClick={onClose} className="p-0.5 text-muted-foreground hover:text-foreground flex-shrink-0"><X className="w-3 h-3" /></button>
        </div>
        {dateLabel && (
          <p className={`text-[10px] mt-1.5 flex items-center gap-1 ${isOverdue ? "text-red-500 font-medium" : "text-muted-foreground"}`}>
            <Calendar className="w-2.5 h-2.5" />
            {isOverdue ? "Overdue · " : ""}{dateLabel}
          </p>
        )}
        {description && <p className="text-[10px] text-muted-foreground mt-1 line-clamp-2">{description}</p>}
        <div className="flex gap-1 mt-2">
          <button onClick={() => onEdit(activity, card)} className="flex-1 flex items-center justify-center gap-1 px-1.5 py-1 bg-muted text-muted-foreground hover:text-foreground rounded text-[10px] font-medium">
            <Pencil className="w-2.5 h-2.5" /> Edit
          </button>
          {activity.status !== "completed" && (
            <button onClick={() => onComplete(activity, card)} className="flex-1 flex items-center justify-center gap-1 px-1.5 py-1 bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded text-[10px] font-medium hover:bg-green-200">
              <CheckCircle2 className="w-2.5 h-2.5" /> Done
            </button>
          )}
        </div>
        {activity.status !== "completed" && onCompleteAndNew && (
          <button onClick={() => onCompleteAndNew(activity, card)} className="w-full flex items-center justify-center gap-1 px-1.5 py-1 bg-primary/10 text-primary rounded text-[10px] font-medium hover:bg-primary/20 mt-1">
            <Plus className="w-2.5 h-2.5" /> Done + New
          </button>
        )}
      </div>
    </>
  );
}