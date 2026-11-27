import { useState, useEffect } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Plus, Trash2, X, Clock } from "lucide-react";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const CATEGORIES = [
  { key: "calls", label: "Calls", color: "#3b82f6", bg: "bg-blue-50 dark:bg-blue-950/30", text: "text-blue-700 dark:text-blue-300", border: "border-blue-200 dark:border-blue-900" },
  { key: "demos", label: "Demos", color: "#8b5cf6", bg: "bg-violet-50 dark:bg-violet-950/30", text: "text-violet-700 dark:text-violet-300", border: "border-violet-200 dark:border-violet-900" },
  { key: "gym", label: "Gym", color: "#10b981", bg: "bg-emerald-50 dark:bg-emerald-950/30", text: "text-emerald-700 dark:text-emerald-300", border: "border-emerald-200 dark:border-emerald-900" },
  { key: "meal", label: "Meal", color: "#f59e0b", bg: "bg-amber-50 dark:bg-amber-950/30", text: "text-amber-700 dark:text-amber-300", border: "border-amber-200 dark:border-amber-900" },
  { key: "tasks", label: "Tasks", color: "#ec4899", bg: "bg-pink-50 dark:bg-pink-950/30", text: "text-pink-700 dark:text-pink-300", border: "border-pink-200 dark:border-pink-900" },
  { key: "meeting", label: "Meeting", color: "#06b6d4", bg: "bg-cyan-50 dark:bg-cyan-950/30", text: "text-cyan-700 dark:text-cyan-300", border: "border-cyan-200 dark:border-cyan-900" },
  { key: "custom", label: "Custom", color: "#64748b", bg: "bg-slate-50 dark:bg-slate-900/30", text: "text-slate-700 dark:text-slate-300", border: "border-slate-200 dark:border-slate-800" },
];
const catMap = Object.fromEntries(CATEGORIES.map(c => [c.key, c]));

export default function WeekPlanner({ embedded = false }) {
  const ws = useWorkspaceEntities();
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ title: "", category: "calls", day_of_week: 1, start_time: "09:00", end_time: "10:00", is_recurring: true, date: "", notes: "" });

  const load = async () => {
    setLoading(true);
    const b = await ws.list("TimeBlock", "-updated_date", 500).catch(() => []);
    setBlocks(b || []);
    setLoading(false);
  };
  useEffect(() => { load(); }, [ws.isTeamMode]);

  const save = async () => {
    if (!form.title.trim() || !form.start_time || !form.end_time) return;
    const payload = {
      title: form.title.trim(),
      category: form.category,
      start_time: form.start_time,
      end_time: form.end_time,
      is_recurring: form.is_recurring,
      day_of_week: form.is_recurring ? Number(form.day_of_week) : null,
      date: form.is_recurring ? null : (form.date || null),
      notes: form.notes.trim() || undefined,
    };
    await ws.create("TimeBlock", payload);
    setShowAdd(false);
    setForm({ title: "", category: "calls", day_of_week: 1, start_time: "09:00", end_time: "10:00", is_recurring: true, date: "", notes: "" });
    load();
  };

  const remove = async (id) => { await ws.delete("TimeBlock", id); load(); };

  const blocksForDay = (dow) => blocks
    .filter(b => b.is_recurring ? b.day_of_week === dow : (b.date && new Date(b.date + "T00:00:00").getDay() === dow))
    .sort((a, b) => (a.start_time || "").localeCompare(b.start_time || ""));

  const todayDow = new Date().getDay();

  const Wrapper = embedded ? "div" : "div";
  const wrapperClass = embedded
    ? "space-y-4"
    : "min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6";

  return (
    <Wrapper className={wrapperClass}>
      <div className={embedded ? "space-y-4" : "max-w-7xl mx-auto space-y-5"}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            {!embedded && <h1 className="text-2xl md:text-3xl font-syne font-bold">Week Planner</h1>}
            <p className="text-muted-foreground text-sm mt-0.5">Map out consistent time blocks for calls, demos, gym, meals, and tasks.</p>
          </div>
          <button onClick={() => setShowAdd(true)} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-medium hover:bg-primary/90 shadow-lg shadow-primary/20">
            <Plus className="w-4 h-4" /> Add Time Block
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map(c => (
            <span key={c.key} className={`text-xs px-2.5 py-1 rounded-full border ${c.bg} ${c.text} ${c.border} font-medium`}>{c.label}</span>
          ))}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
            {DAYS.map((day, dow) => {
              const dayBlocks = blocksForDay(dow);
              const isToday = dow === todayDow;
              return (
                <div key={dow} className={`rounded-xl border ${isToday ? "border-primary bg-primary/5" : "border-border bg-card"} flex flex-col min-h-[200px]`}>
                  <div className={`px-3 py-2 border-b ${isToday ? "border-primary/30" : "border-border"} flex items-center justify-between`}>
                    <span className={`text-xs font-semibold uppercase tracking-wide ${isToday ? "text-primary" : "text-muted-foreground"}`}>{day.slice(0, 3)}</span>
                    <span className="text-[10px] text-muted-foreground">{dayBlocks.length}</span>
                  </div>
                  <div className="p-2 space-y-1.5 flex-1">
                    {dayBlocks.length === 0 ? (
                      <p className="text-[10px] text-muted-foreground/60 text-center py-4">No blocks</p>
                    ) : dayBlocks.map(b => {
                      const c = catMap[b.category] || catMap.custom;
                      return (
                        <div key={b.id} className={`group rounded-lg border ${c.bg} ${c.border} p-2`}>
                          <div className="flex items-start justify-between gap-1">
                            <p className={`text-xs font-semibold ${c.text} truncate flex-1`}>{b.title}</p>
                            <button onClick={() => remove(b.id)} className="opacity-0 group-hover:opacity-100 p-0.5 text-muted-foreground hover:text-destructive transition-opacity"><Trash2 className="w-3 h-3" /></button>
                          </div>
                          <p className="text-[10px] text-muted-foreground flex items-center gap-1 mt-0.5"><Clock className="w-2.5 h-2.5" />{b.start_time}–{b.end_time}</p>
                          {!b.is_recurring && b.date && <p className="text-[9px] text-muted-foreground">{new Date(b.date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</p>}
                          {b.notes && <p className="text-[10px] text-muted-foreground mt-0.5 line-clamp-2">{b.notes}</p>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showAdd && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShowAdd(false)}>
          <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h2 className="text-lg font-syne font-bold">Add Time Block</h2>
              <button onClick={() => setShowAdd(false)}><X className="w-5 h-5 text-muted-foreground" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">What</label>
                <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="e.g. Cold calling block" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Category</label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORIES.map(c => (
                    <button key={c.key} onClick={() => setForm(f => ({ ...f, category: c.key }))} className={`px-2.5 py-1 rounded-full text-xs font-medium border ${form.category === c.key ? `${c.bg} ${c.text} ${c.border}` : "border-border text-muted-foreground hover:bg-muted"}`}>{c.label}</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Repeats</label>
                <div className="flex gap-2">
                  <button onClick={() => setForm(f => ({ ...f, is_recurring: true }))} className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium border ${form.is_recurring ? "bg-primary text-white border-primary" : "border-border text-muted-foreground"}`}>Weekly</button>
                  <button onClick={() => setForm(f => ({ ...f, is_recurring: false }))} className={`flex-1 px-3 py-2 rounded-lg text-xs font-medium border ${!form.is_recurring ? "bg-primary text-white border-primary" : "border-border text-muted-foreground"}`}>One time</button>
                </div>
              </div>
              {form.is_recurring ? (
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Day</label>
                  <div className="grid grid-cols-7 gap-1">
                    {DAYS.map((d, i) => (
                      <button key={i} onClick={() => setForm(f => ({ ...f, day_of_week: i }))} className={`py-1.5 rounded-lg text-xs font-medium border ${Number(form.day_of_week) === i ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>{d[0]}</button>
                    ))}
                  </div>
                </div>
              ) : (
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Date</label>
                  <input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Start</label>
                  <input type="time" value={form.start_time} onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">End</label>
                  <input type="time" value={form.end_time} onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Notes (optional)</label>
                <input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Any details..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </div>
              <button onClick={save} disabled={!form.title.trim()} className="w-full px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"><Plus className="w-4 h-4" /> Add Block</button>
            </div>
          </div>
        </div>
      )}
    </Wrapper>
  );
}