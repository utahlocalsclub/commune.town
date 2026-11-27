import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { CheckSquare, Square, Loader2, Plus, ListTodo, Calendar, X } from "lucide-react";

export default function GoogleTasksPanel() {
  const [groups, setGroups] = useState([]); // [{list, tasks}]
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newListId, setNewListId] = useState("@default");
  const [newDue, setNewDue] = useState("");
  const [creating, setCreating] = useState(false);
  const [completing, setCompleting] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await base44.functions.invoke("googleTasks", { action: "all" });
      const data = res.data?.lists || [];
      setGroups(data);
      // Keep the "add to" list selector in sync with real list ids (not the '@default' alias).
      if (data.length && !data.find(g => g.list.id === newListId)) setNewListId(data[0].list.id);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Could not load tasks");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      const due = newDue ? new Date(newDue).toISOString() : null;
      const res = await base44.functions.invoke("googleTasks", { action: "create", listId: newListId, title: newTitle.trim(), due });
      const task = res.data?.task;
      setGroups(g => g.map(gr => gr.list.id === newListId ? { ...gr, tasks: [task, ...gr.tasks] } : gr));
      setNewTitle(""); setNewDue(""); setShowAdd(false);
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to create task");
    } finally { setCreating(false); }
  };

  const handleComplete = async (listId, taskId) => {
    setCompleting(taskId);
    try {
      await base44.functions.invoke("googleTasks", { action: "update", listId, taskId, status: "completed" });
      setGroups(g => g.map(gr => gr.list.id === listId ? { ...gr, tasks: gr.tasks.filter(t => t.id !== taskId) } : gr));
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to update task");
    } finally { setCompleting(null); }
  };

  const allTasks = groups.flatMap(g => (g.tasks || []).map(t => ({ ...t, _listId: g.list.id, _listTitle: g.list.title })));
  const incomplete = allTasks.filter(t => t.status !== "completed");
  const hasLists = groups.length > 0;

  const fmtDue = (due) => {
    if (!due) return null;
    const d = new Date(due);
    const today = new Date(); today.setHours(0,0,0,0);
    const over = d < today;
    return { label: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), over };
  };

  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-syne font-bold text-lg flex items-center gap-2"><ListTodo className="w-5 h-5 text-primary" /> Google Tasks</h2>
        <button onClick={() => setShowAdd(s => !s)} className="flex items-center gap-1 text-sm text-primary hover:underline">
          {showAdd ? <><X className="w-3.5 h-3.5" /> Cancel</> : <><Plus className="w-3.5 h-3.5" /> Add</>}
        </button>
      </div>

      {error && <div className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg mb-3">{error}</div>}

      {showAdd && (
        <div className="space-y-2 mb-4 p-3 bg-muted/40 rounded-xl border border-border">
          <input value={newTitle} onChange={e => setNewTitle(e.target.value)} onKeyDown={e => e.key === "Enter" && handleCreate()} placeholder="Task title..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" autoFocus />
          <div className="flex gap-2">
            {hasLists && (
              <select value={newListId} onChange={e => setNewListId(e.target.value)} className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm">
                {groups.map(g => <option key={g.list.id} value={g.list.id}>{g.list.title || "Tasks"}</option>)}
              </select>
            )}
            <input type="date" value={newDue} onChange={e => setNewDue(e.target.value)} className="px-3 py-2 bg-background border border-border rounded-lg text-sm" />
            <button onClick={handleCreate} disabled={creating || !newTitle.trim()} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1">
              {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Add
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8"><Loader2 className="w-6 h-6 text-muted-foreground animate-spin" /></div>
      ) : !hasLists ? (
        <div className="text-center py-8 text-sm text-muted-foreground">Connect Google Calendar to see your tasks.</div>
      ) : incomplete.length === 0 ? (
        <div className="text-center py-8"><CheckSquare className="w-8 h-8 text-emerald-500 mx-auto mb-2" /><p className="text-sm text-muted-foreground">All caught up — no incomplete tasks 🎉</p></div>
      ) : (
        <div className="space-y-4 max-h-80 overflow-y-auto">
          {groups.map(gr => {
            const tasks = (gr.tasks || []).filter(t => t.status !== "completed");
            if (!tasks.length) return null;
            return (
              <div key={gr.list.id}>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">{gr.list.title || "Tasks"}</p>
                <div className="space-y-1">
                  {tasks.map(t => {
                    const due = fmtDue(t.due);
                    return (
                      <div key={t.id} className="flex items-start gap-2 p-2 rounded-lg hover:bg-accent/40 transition-colors">
                        <button onClick={() => handleComplete(gr.list.id, t.id)} disabled={completing === t.id} className="mt-0.5 flex-shrink-0">
                          {completing === t.id ? <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" /> : <Square className="w-4 h-4 text-muted-foreground hover:text-primary" />}
                        </button>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm">{t.title}</p>
                          {t.notes && <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{t.notes}</p>}
                          {due && <p className={`text-xs mt-0.5 flex items-center gap-1 ${due.over ? "text-red-500" : "text-muted-foreground"}`}><Calendar className="w-3 h-3" /> {due.label}</p>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasLists && (
        <p className="text-xs text-muted-foreground mt-3 pt-3 border-t border-border">{incomplete.length} incomplete across {groups.length} list{groups.length !== 1 ? "s" : ""}</p>
      )}
    </div>
  );
}