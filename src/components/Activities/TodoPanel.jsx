import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { CheckCircle2, Circle, Trash2, Plus, Search, Calendar, X } from "lucide-react";
import { sortTasks } from "@/lib/taskSort";

export default function TodoPanel() {
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("pending");
  const [showAdd, setShowAdd] = useState(false);
  const [newTodo, setNewTodo] = useState({ title: "", description: "", priority: "medium", due_date: "" });

  const load = async () => {
    const all = await base44.entities.TodoItem.list("-due_date", 200);
    setTodos(all);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const toggle = async (id, status) => {
    const next = status === "completed" ? "pending" : "completed";
    await base44.entities.TodoItem.update(id, { status: next });
    setTodos(t => t.map(x => x.id === id ? { ...x, status: next } : x));
  };
  const remove = async (id) => {
    if (!confirm("Delete this to-do?")) return;
    await base44.entities.TodoItem.delete(id);
    setTodos(t => t.filter(x => x.id !== id));
  };
  const add = async () => {
    if (!newTodo.title.trim()) return;
    const created = await base44.entities.TodoItem.create({
      ...newTodo,
      due_date: newTodo.due_date ? new Date(newTodo.due_date).toISOString() : null,
      status: "pending"
    });
    setTodos(t => [created, ...t]);
    setNewTodo({ title: "", description: "", priority: "medium", due_date: "" });
    setShowAdd(false);
  };

  // Task-list order: undated first, then soonest due date, then importance.
  const filtered = sortTasks(todos.filter(t => {
    const q = search.toLowerCase();
    const ms = !search || t.title?.toLowerCase().includes(q) || t.contact_name?.toLowerCase().includes(q);
    const mf = filter === "all" || t.status === filter;
    return ms && mf;
  }));

  return (
    <div className="space-y-4">
      <div className="flex gap-3 items-center flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tasks..." className="w-full pl-10 pr-4 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        <select value={filter} onChange={e => setFilter(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none">
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="all">All</option>
        </select>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90"><Plus className="w-4 h-4" /> New Task</button>
      </div>

      {showAdd && (
        <div className="bg-card rounded-xl border border-border p-4 space-y-3">
          <input value={newTodo.title} onChange={e => setNewTodo(f => ({ ...f, title: e.target.value }))} placeholder="Task title..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          <textarea value={newTodo.description} onChange={e => setNewTodo(f => ({ ...f, description: e.target.value }))} placeholder="Description..." rows={2} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none resize-none" />
          <div className="flex gap-3 flex-wrap">
            <select value={newTodo.priority} onChange={e => setNewTodo(f => ({ ...f, priority: e.target.value }))} className="px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <input type="datetime-local" value={newTodo.due_date} onChange={e => setNewTodo(f => ({ ...f, due_date: e.target.value }))} className="flex-1 min-w-[180px] px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none" />
            <button onClick={add} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">Add</button>
            <button onClick={() => setShowAdd(false)} className="px-3 py-2 border border-border rounded-lg text-sm hover:bg-muted"><X className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="text-center py-8 text-muted-foreground">Loading...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-8 text-muted-foreground">No to-dos found</div>
      ) : (
        <div className="space-y-2">
          {filtered.map(todo => (
            <div key={todo.id} className="bg-card rounded-lg border border-border p-4 flex items-start gap-4 hover:bg-muted/10 transition-colors">
              <button onClick={() => toggle(todo.id, todo.status)} className="mt-1 flex-shrink-0">
                {todo.status === "completed" ? <CheckCircle2 className="w-5 h-5 text-green-600" /> : <Circle className="w-5 h-5 text-muted-foreground hover:text-primary" />}
              </button>
              <div className="flex-1 min-w-0">
                <p className={`font-medium text-sm ${todo.status === "completed" ? "line-through text-muted-foreground" : ""}`}>{todo.title}</p>
                {todo.contact_name && <p className="text-xs text-muted-foreground mt-1">{todo.contact_name}</p>}
                {todo.description && <p className="text-xs text-muted-foreground mt-1">{todo.description}</p>}
                {todo.due_date && <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2"><Calendar className="w-3 h-3" />{new Date(todo.due_date).toLocaleDateString()}</div>}
              </div>
              <div className="flex items-center gap-2">
                {todo.priority && <span className={`px-2 py-1 rounded text-xs font-medium ${todo.priority === "high" ? "bg-red-100 text-red-700" : todo.priority === "medium" ? "bg-yellow-100 text-yellow-700" : "bg-blue-100 text-blue-700"}`}>{todo.priority}</span>}
                <button onClick={() => remove(todo.id)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}