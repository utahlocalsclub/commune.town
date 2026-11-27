import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { CheckSquare, Calendar, ListTodo, Phone, Clock, ArrowRight, Loader2 } from "lucide-react";

const formatLocalDate = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function DueToday() {
  const [todos, setTodos] = useState([]);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const today = formatLocalDate(new Date());
    const nextWeek = formatLocalDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000));
    Promise.all([
      base44.entities.TodoItem.list("-updated_date", 500),
      base44.entities.CalendarEvent.list("date", 500)
    ]).then(([allTodos, allEvents]) => {
      const dueTodos = (allTodos || []).filter(t => {
        if (t.status === "completed" || t.status === "dismissed") return false;
        if (!t.due_date) return false;
        const todoDate = formatLocalDate(t.due_date);
        return todoDate >= today && todoDate <= nextWeek;
      }).sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
      const dueEvents = (allEvents || []).filter(e => {
        if (e.status === "cancelled" || e.status === "completed") return false;
        return e.date >= today && e.date <= nextWeek;
      }).sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
      setTodos(dueTodos);
      setEvents(dueEvents);
    }).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const hasItems = todos.length > 0 || events.length > 0;

  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-syne font-bold text-lg flex items-center gap-2">
          <CheckSquare className="w-5 h-5 text-primary" /> Upcoming
        </h2>
        <span className="text-xs text-muted-foreground">Next 7 days</span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : !hasItems ? (
        <div className="text-center py-8">
          <CheckSquare className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">Nothing due today — you're all caught up! 🎉</p>
        </div>
      ) : (
        <div className="space-y-2 max-h-80 overflow-y-auto">
          {events.map(e => {
            const isTask = e.type === "Task";
            const bg = isTask ? "bg-yellow-50 dark:bg-yellow-950/20 border-yellow-100 dark:border-yellow-900" : "bg-green-50 dark:bg-green-950/20 border-green-100 dark:border-green-900";
            const iconBg = isTask ? "bg-yellow-100 dark:bg-yellow-900/40" : "bg-green-100 dark:bg-green-900/40";
            const iconColor = isTask ? "text-yellow-600" : "text-green-600";
            const badgeBg = isTask ? "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400" : "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400";
            return (
              <Link key={e.id} to="/calendar" className={`flex items-center gap-3 p-3 rounded-xl border ${bg} hover:opacity-80 transition-opacity`}>
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${iconBg}`}>
                  {isTask ? <ListTodo className={`w-4 h-4 ${iconColor}`} /> : <Calendar className={`w-4 h-4 ${iconColor}`} />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{e.title}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {e.date ? new Date(e.date + "T00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—"}{e.time ? ` · ${e.time}` : " · All day"}
                    {e.contact_name && <span> · {e.contact_name}</span>}
                  </p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${badgeBg}`}>{isTask ? "Task" : "Meeting"}</span>
              </Link>
            );
          })}
          {todos.map(t => (
            <Link key={t.id} to="/todos" className="flex items-center gap-3 p-3 rounded-xl bg-purple-50 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900 hover:opacity-80 transition-opacity">
              <div className="w-9 h-9 rounded-lg bg-purple-100 dark:bg-purple-900/40 flex items-center justify-center flex-shrink-0">
                <ListTodo className="w-4 h-4 text-purple-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{t.title}</p>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  {t.contact_name && <span> · {t.contact_name}</span>}
                  {t.priority && <span className={`px-1.5 py-0.5 rounded ${t.priority === "high" ? "bg-red-100 text-red-700" : t.priority === "medium" ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-600"}`}>{t.priority}</span>}
                </p>
              </div>
              <ArrowRight className="w-3 h-3 text-primary flex-shrink-0" />
            </Link>
          ))}
        </div>
      )}

      <div className="mt-4 pt-3 border-t border-border flex gap-2">
        <Link to="/calendar" className="flex-1 text-center text-xs text-muted-foreground hover:text-foreground py-1.5 rounded-lg hover:bg-muted transition-colors">Calendar</Link>
        <Link to="/todos" className="flex-1 text-center text-xs text-muted-foreground hover:text-foreground py-1.5 rounded-lg hover:bg-muted transition-colors">To-Dos</Link>
        <Link to="/call-list" className="flex-1 text-center text-xs text-primary hover:underline py-1.5 rounded-lg hover:bg-muted transition-colors flex items-center justify-center gap-1"><Phone className="w-3 h-3" /> Call List</Link>
      </div>
    </div>
  );
}