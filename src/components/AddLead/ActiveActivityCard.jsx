import { Calendar, ListTodo, Clock, ChevronRight } from "lucide-react";

const TYPE_CONFIG = {
  meeting: { icon: Calendar, color: "text-green-600", bg: "bg-green-50 dark:bg-green-950/20", label: "Meeting" },
  task: { icon: ListTodo, color: "text-purple-600", bg: "bg-purple-50 dark:bg-purple-950/20", label: "Task" },
  callback: { icon: Clock, color: "text-amber-600", bg: "bg-amber-50 dark:bg-amber-950/20", label: "Call Back" },
};

function getUrgency(dateStr) {
  if (!dateStr) return { border: "border-border", dot: "bg-muted-foreground", label: "", text: "text-muted-foreground", bg: "" };
  const due = new Date(dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  if (due < today) return { border: "border-red-300 dark:border-red-800", dot: "bg-red-500", label: "Overdue", text: "text-red-600 dark:text-red-400", bg: "bg-red-50 dark:bg-red-950/20" };
  if (due.getTime() === today.getTime()) return { border: "border-amber-300 dark:border-amber-800", dot: "bg-amber-500", label: "Today", text: "text-amber-600 dark:text-amber-400", bg: "bg-amber-50 dark:bg-amber-950/20" };
  return { border: "border-green-300 dark:border-green-800", dot: "bg-green-500", label: "Upcoming", text: "text-green-600 dark:text-green-400", bg: "bg-green-50 dark:bg-green-950/20" };
}

export default function ActiveActivityCard({ nextUpcoming, onClick }) {
  if (!nextUpcoming) return null;

  const cfg = TYPE_CONFIG[nextUpcoming.type] || TYPE_CONFIG.callback;
  const Icon = cfg.icon;
  const urgency = getUrgency(nextUpcoming.date);
  const d = new Date(nextUpcoming.date);
  const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const timeStr = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="px-6 py-2 border-b border-border">
      <button
        onClick={onClick}
        className={`w-full flex items-center justify-between p-3 rounded-xl border-2 ${urgency.border} ${urgency.bg} hover:border-primary/40 transition-colors text-left`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-lg ${cfg.bg} flex items-center justify-center flex-shrink-0`}>
            <Icon className={`w-4 h-4 ${cfg.color}`} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-semibold text-foreground truncate">{nextUpcoming.title}</p>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${urgency.bg} ${urgency.text} flex items-center gap-1`}>
                <span className={`w-1.5 h-1.5 rounded-full ${urgency.dot}`} />
                {urgency.label}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{cfg.label} · {dateStr} at {timeStr}</p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
      </button>
    </div>
  );
}