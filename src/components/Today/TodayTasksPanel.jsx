import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ListTodo, CheckCircle2, ChevronRight, ChevronDown, Users, Mail, ExternalLink, ArrowUpDown, Calendar } from "lucide-react";
import { openHubTab } from "@/lib/hubControl";

function PriorityPill({ priority }) {
  if (!priority) return null;
  const cls = priority === "high" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
    : priority === "medium" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
    : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
  return <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded-full ${cls}`}>{priority}</span>;
}

const TABS = [
  { id: "today", label: "Today" },
  { id: "upcoming", label: "Upcoming" },
  { id: "past", label: "Past / Overdue" },
  { id: "byday", label: "By Day" },
  { id: "all", label: "All" },
];

const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const endOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };

// One expandable task row — click to reveal the task content (description) and
// actions: open the contact card, reply in the Communication Hub (email), or
// mark complete. Lets the user see what the task actually is before acting.
function TaskRow({ t, fmtDate, fmtTime, completeTask, rebookTask, oppId }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [rebooking, setRebooking] = useState(false);
  const [newDate, setNewDate] = useState("");
  const isEmail = /email|reply|send info|follow.?up/i.test(t.title || "") || /email|reply/i.test(t.description || "");
  return (
    <div className="border-t border-border">
      <div className="flex items-center gap-3 px-3 py-2">
        <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center flex-shrink-0"><ListTodo className="w-3.5 h-3.5" /></div>
        <button onClick={() => setOpen(o => !o)} className="flex-1 min-w-0 text-left flex items-center gap-2">
          <p className="text-xs font-medium truncate">{t.contact_name || t.title}</p>
          {t.title !== t.contact_name && <p className="text-[11px] text-muted-foreground truncate">· {t.title}</p>}
          <span className="text-[11px] text-muted-foreground truncate">· Due {fmtDate(t.due_date)} {fmtTime(t.due_date)}</span>
        </button>
        <PriorityPill priority={t.priority} />
        <button onClick={() => setOpen(o => !o)} className="p-1 rounded-lg hover:bg-muted text-muted-foreground" title={open ? "Collapse" : "Expand"}>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-2">
          {t.description && (
            <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg p-2 whitespace-pre-wrap">{t.description}</p>
          )}
          {!t.description && <p className="text-xs text-muted-foreground italic">No additional details on this task.</p>}
          <div className="flex flex-wrap gap-2">
            {t.contact_id && (
              <button onClick={() => navigate(oppId ? `/add-lead?id=${t.contact_id}&opp=${oppId}` : `/add-lead?id=${t.contact_id}`)} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg border border-border hover:bg-muted">
                <ExternalLink className="w-3 h-3" /> {oppId ? "Open opportunity" : "Open contact"}
              </button>
            )}
            {t.contact_id && (
              <button onClick={() => openHubTab("email", t.contact_id)} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg bg-primary text-white hover:bg-primary/90">
                <Mail className="w-3 h-3" /> {isEmail ? "Reply in Hub" : "Open email in Hub"}
              </button>
            )}
            <button onClick={() => completeTask(t)} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg text-green-600 hover:bg-green-50">
              <CheckCircle2 className="w-3 h-3" /> Complete
            </button>
            {rebookTask && !rebooking && (
              <button onClick={() => setRebooking(true)} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg border border-border hover:bg-muted">
                <Calendar className="w-3 h-3" /> Rebook
              </button>
            )}
            {rebooking && (
              <div className="flex items-center gap-1">
                <input type="datetime-local" value={newDate} onChange={e => setNewDate(e.target.value)} className="px-2 py-1 bg-background border border-border rounded-lg text-xs" />
                <button onClick={() => { if (newDate) { rebookTask(t, newDate); setRebooking(false); } }} className="text-[11px] px-2 py-1 rounded-lg bg-primary text-white">Save</button>
                <button onClick={() => setRebooking(false)} className="text-[11px] px-2 py-1 rounded-lg border border-border">Cancel</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Replaces the old single "Tasks Due" section. Shows Today / Upcoming /
// Past / All, with grouping by title and a sortable All list.
export default function TodayTasksPanel({ tasks, completeTask, rebookTask, fmtDate, fmtTime, oppByContact = {} }) {
  const [tab, setTab] = useState("today");
  const [openGroups, setOpenGroups] = useState({});
  const [sort, setSort] = useState("due");

  const now = new Date();
  const todayStart = startOfDay(now);
  const todayEnd = endOfDay(now);

  const categorize = (t) => {
    if (!t.due_date) return "all";
    const d = new Date(t.due_date);
    if (d >= todayStart && d <= todayEnd) return "today";
    if (d > todayEnd) return "upcoming";
    if (d < todayStart) return "past";
    return "all";
  };

  const byTab = (id) => {
    if (id === "all") return [...tasks];
    return tasks.filter(t => categorize(t) === id);
  };

  const sortFns = {
    due: (a, b) => new Date(a.due_date || 0) - new Date(b.due_date || 0),
    priority: (a, b) => ({ high: 0, medium: 1, low: 2 }[a.priority] ?? 1) - ({ high: 0, medium: 1, low: 2 }[b.priority] ?? 1),
    name: (a, b) => (a.contact_name || a.title || "").localeCompare(b.contact_name || b.title || ""),
  };

  const current = byTab(tab).sort(sortFns[sort]);

  const groupByTitle = (list) => {
    const groups = [];
    const map = new Map();
    for (const t of list) {
      const key = (t.title || "Untitled").trim();
      if (!map.has(key)) { const g = { key, items: [] }; groups.push(g); map.set(key, g); }
      map.get(key).items.push(t);
    }
    return groups;
  };

  const groupByDate = (list) => {
    const groups = [];
    const map = new Map();
    for (const t of list) {
      const key = t.due_date ? fmtDate(t.due_date) : "No due date";
      if (!map.has(key)) { const g = { key, items: [] }; groups.push(g); map.set(key, g); }
      map.get(key).items.push(t);
    }
    return groups;
  };

  const toggle = (key) => setOpenGroups(o => ({ ...o, [key]: !o[key] }));

  const counts = {
    today: tasks.filter(t => categorize(t) === "today").length,
    upcoming: tasks.filter(t => categorize(t) === "upcoming").length,
    past: tasks.filter(t => categorize(t) === "past").length,
    byday: tasks.filter(t => t.due_date).length,
    all: tasks.length,
  };

  const groups = tab === "byday" ? groupByDate(current) : groupByTitle(current);

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 flex-wrap">
        <ListTodo className="w-4 h-4 text-purple-600" />
        <h2 className="text-sm font-semibold">Tasks</h2>
        {TABS.map(tb => (
          <button key={tb.id} onClick={() => setTab(tb.id)} className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${tab === tb.id ? "bg-purple-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
            {tb.label} <span className="opacity-70">{counts[tb.id]}</span>
          </button>
        ))}
        {tab === "all" && (
          <button onClick={() => setSort(s => s === "due" ? "priority" : s === "priority" ? "name" : "due")} className="ml-auto flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-lg border border-border hover:bg-muted text-muted-foreground" title="Sort">
            <ArrowUpDown className="w-3 h-3" /> {sort === "due" ? "Due date" : sort === "priority" ? "Priority" : "Name"}
          </button>
        )}
      </div>

      {current.length === 0 ? (
        <div className="text-center py-6 text-sm text-muted-foreground bg-card border border-dashed border-border rounded-xl">
          {tab === "today" ? "No tasks due today" : tab === "upcoming" ? "No upcoming tasks" : tab === "past" ? "No overdue tasks 🎉" : tab === "byday" ? "No tasks with a due date" : "No tasks"}
        </div>
      ) : (
        <div className="space-y-1.5">
          {groups.map(g => {
            const isOpen = !!openGroups[g.key];
            const firstDue = g.items.map(i => i.due_date).filter(Boolean).sort()[0];
            return (
              <div key={g.key} className="bg-card border border-border rounded-xl">
                <div className="flex items-center gap-3 p-3">
                  <div className="w-9 h-9 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center flex-shrink-0"><ListTodo className="w-4 h-4" /></div>
                  <button onClick={() => toggle(g.key)} className="flex-1 min-w-0 text-left flex items-center gap-2">
                    <p className="text-sm font-medium truncate">{g.key}</p>
                    {g.items.length > 1 && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-purple-100 text-purple-700">
                        <Users className="w-2.5 h-2.5" /> {g.items.length}
                      </span>
                    )}
                    {firstDue && <span className="text-xs text-muted-foreground">· Due {fmtDate(firstDue)} {fmtTime(firstDue)}</span>}
                  </button>
                  <PriorityPill priority={g.items[0].priority} />
                  <button onClick={() => toggle(g.key)} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground" title={isOpen ? "Collapse" : "Expand"}>
                    {g.items.length > 1 ? <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`} /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                </div>
                {(isOpen || g.items.length === 1) && (
                  <div className="divide-y divide-border">
                    {g.items.map(t => <TaskRow key={t.id} t={t} fmtDate={fmtDate} fmtTime={fmtTime} completeTask={completeTask} rebookTask={rebookTask} oppId={oppByContact[t.contact_id]?.id} />)}
                  </div>
                )}
                {g.items.length === 1 && (
                  <div className="flex items-center gap-2 px-3 pb-3">
                    <button onClick={() => completeTask(g.items[0])} className="ml-auto p-1.5 rounded-lg hover:bg-green-50 text-green-600" title="Mark complete"><CheckCircle2 className="w-5 h-5" /></button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}