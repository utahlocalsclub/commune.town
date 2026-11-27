import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ListTodo, CheckCircle2, ChevronRight, ChevronDown, Users } from "lucide-react";

function PriorityPill({ priority }) {
  if (!priority) return null;
  const cls = priority === "high" ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400"
    : priority === "medium" ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
    : "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400";
  return <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded-full ${cls}`}>{priority}</span>;
}

// Collapses the "hundreds of tasks that say the same thing" into grouped rows.
// Identical titles fold into one expandable group; each underlying task still
// opens its source (contact card) and can be completed individually.
export default function GroupedTasks({ tasks, completeTask, fmtDate, fmtTime }) {
  const navigate = useNavigate();
  const [openGroups, setOpenGroups] = useState({});

  // Group by normalized title so "Send Info" x50 becomes one row with a count.
  const groups = [];
  const map = new Map();
  for (const t of tasks) {
    const key = (t.title || "Untitled").trim();
    if (!map.has(key)) { const g = { key, items: [] }; groups.push(g); map.set(key, g); }
    map.get(key).items.push(t);
  }

  const toggle = (key) => setOpenGroups(o => ({ ...o, [key]: !o[key] }));

  return (
    <div className="space-y-1.5">
      {groups.map(g => {
        const isOpen = !!openGroups[g.key];
        const firstDue = g.items.map(i => i.due_date).filter(Boolean).sort()[0];
        const sample = g.items[0];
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
                <span className="text-xs text-muted-foreground">{firstDue ? `· Due ${fmtDate(firstDue)} ${fmtTime(firstDue)}` : ""}</span>
              </button>
              <PriorityPill priority={sample.priority} />
              <button onClick={() => toggle(g.key)} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground" title={isOpen ? "Collapse" : "Expand"}>
                {g.items.length > 1 ? <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`} /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
            {(isOpen || g.items.length === 1) && g.items.length > 1 && (
              <div className="border-t border-border divide-y divide-border">
                {g.items.map(t => (
                  <div key={t.id} onClick={() => t.contact_id ? navigate(`/add-lead?id=${t.contact_id}`) : undefined} className={`flex items-center gap-3 px-3 py-2 ${t.contact_id ? "hover:bg-muted/40 cursor-pointer" : ""}`}>
                    <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center flex-shrink-0"><ListTodo className="w-3.5 h-3.5" /></div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{t.contact_name || "(no contact)"}</p>
                      <p className="text-[11px] text-muted-foreground truncate">Due {fmtDate(t.due_date)} {fmtTime(t.due_date)}</p>
                    </div>
                    <PriorityPill priority={t.priority} />
                    <button onClick={(e) => { e.stopPropagation(); completeTask(t); }} className="p-1.5 rounded-lg hover:bg-green-50 text-green-600" title="Mark complete"><CheckCircle2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            )}
            {g.items.length === 1 && (
              <div className="flex items-center gap-2 px-3 pb-3">
                <button onClick={() => completeTask(sample)} className="ml-auto p-1.5 rounded-lg hover:bg-green-50 text-green-600" title="Mark complete"><CheckCircle2 className="w-5 h-5" /></button>
                {sample.contact_id && <button onClick={() => navigate(`/add-lead?id=${sample.contact_id}`)} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground" title="Open contact"><ChevronRight className="w-4 h-4" /></button>}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}