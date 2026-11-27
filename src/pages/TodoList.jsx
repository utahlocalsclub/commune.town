import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Circle, Trash2, Plus, Search, Calendar, ExternalLink, Ban } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { openHubTab } from "@/lib/hubControl";
import { sortTasks } from "@/lib/taskSort";

export default function TodoList() {
  const ws = useWorkspaceEntities();
  const navigate = useNavigate();
  const [todos, setTodos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("pending"); // pending, in_progress, completed, all

  useEffect(() => {
    loadTodos();
  }, [ws.isTeamMode]);

  // Live refresh — replying to an email in the hub auto-completes its task,
  // and the list should reflect that immediately, even from this page.
  useEffect(() => {
    const unsub = base44.entities.TodoItem.subscribe(() => loadTodos());
    return () => { if (typeof unsub === "function") unsub(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadTodos = async () => {
    const all = await ws.list("TodoItem", "-due_date", 200);
    setTodos(all);
    setLoading(false);
  };

  const handleToggle = async (id, currentStatus) => {
    const nextStatus = currentStatus === "completed" || currentStatus === "dismissed" ? "pending" : "completed";
    await ws.update("TodoItem", id, { status: nextStatus });
    setTodos(t => t.map(x => x.id === id ? { ...x, status: nextStatus } : x));
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this to-do?")) return;
    await ws.delete("TodoItem", id);
    setTodos(t => t.filter(x => x.id !== id));
  };

  // Dismiss — clears an irrelevant task WITHOUT counting it completed or
  // overdue (junk/stale email tasks that were never worth doing).
  const handleDismiss = async (id) => {
    await ws.update("TodoItem", id, { status: "dismissed" });
    setTodos(t => t.map(x => x.id === id ? { ...x, status: "dismissed" } : x));
  };

  // An email task opens the Communication Hub docked at the bottom, scoped to
  // its contact, with the thread ready to reply — replying there auto-completes
  // the task. Other tasks open their origin (contact card or calendar).
  const isEmailTodo = (todo) => {
    const text = ((todo.title || "") + " " + (todo.description || "")).toLowerCase();
    return text.includes("email");
  };
  const openTodo = async (todo) => {
    if (isEmailTodo(todo)) {
      let contactId = todo.contact_id;
      if (!contactId && todo.contact_name) {
        try {
          const matches = await base44.entities.Contact.filter({ name: todo.contact_name });
          contactId = matches?.[0]?.id;
        } catch {}
      }
      if (contactId) { openHubTab("email", contactId); return; }
    }
    if (todo.contact_id) {
      navigate(`/add-lead?id=${todo.contact_id}${todo.opportunity_id ? `&opp=${todo.opportunity_id}` : ""}`);
    } else if (todo.google_event_id) {
      navigate("/calendar");
    }
  };
  const canOpen = (todo) => !!(todo.contact_id || todo.google_event_id || (isEmailTodo(todo) && (todo.contact_id || todo.contact_name)));

  // Task-list order: undated first, then soonest due date, then importance.
  const filtered = sortTasks(todos.filter(t => {
    const q = search.toLowerCase();
    const matchSearch = !search || t.title?.toLowerCase().includes(q) || t.contact_name?.toLowerCase().includes(q);
    const matchFilter = filter === "all" || t.status === filter;
    return matchSearch && matchFilter;
  }));

  const stats = [
    { label: "Pending", value: todos.filter(t => t.status === "pending").length },
    { label: "In Progress", value: todos.filter(t => t.status === "in_progress").length },
    { label: "Completed", value: todos.filter(t => t.status === "completed").length },
  ];

  return (
    <div className="p-6 space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-syne font-bold">Master To-Do List</h1>
          <p className="text-muted-foreground mt-1">Track all your tasks and follow-ups</p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {stats.map(s => (
          <div key={s.label} className="bg-card rounded-xl p-4 border border-border">
            <p className="text-2xl font-syne font-bold">{s.value}</p>
            <p className="text-xs text-muted-foreground mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-3 items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tasks..." className="w-full pl-10 pr-4 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        <select value={filter} onChange={e => setFilter(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none">
          <option value="pending">Pending</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="dismissed">Dismissed</option>
          <option value="all">All</option>
        </select>
      </div>

      <div className="space-y-2">
        {loading ? (
          <div className="text-center py-8 text-muted-foreground">Loading...</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">No to-dos found</div>
        ) : (
          filtered.map(todo => (
            <div key={todo.id} onClick={() => openTodo(todo)} className={`bg-card rounded-lg border border-border p-4 flex items-start gap-4 hover:bg-muted/10 transition-colors ${canOpen(todo) ? "cursor-pointer" : ""}`}>
              <button onClick={(e) => { e.stopPropagation(); handleToggle(todo.id, todo.status); }} className="mt-1 flex-shrink-0">
                {todo.status === "completed" ? (
                  <CheckCircle2 className="w-5 h-5 text-green-600" />
                ) : (
                  <Circle className="w-5 h-5 text-muted-foreground hover:text-primary" />
                )}
              </button>

              <div className="flex-1 min-w-0">
                <p className={`font-medium text-sm ${todo.status === "completed" ? "line-through text-muted-foreground" : ""}`}>
                  {todo.title}
                </p>
                {todo.contact_name && (
                  <p className="text-xs text-muted-foreground mt-1">{todo.contact_name}</p>
                )}
                {todo.description && (
                  <p className="text-xs text-muted-foreground mt-1">{todo.description}</p>
                )}
                {todo.due_date && (
                  <div className="flex items-center gap-1 text-xs text-muted-foreground mt-2">
                    <Calendar className="w-3 h-3" />
                    {new Date(todo.due_date).toLocaleDateString()}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {todo.priority && (
                  <span className={`px-2 py-1 rounded text-xs font-medium ${
                    todo.priority === "high" ? "bg-red-100 text-red-700" :
                    todo.priority === "medium" ? "bg-yellow-100 text-yellow-700" :
                    "bg-blue-100 text-blue-700"
                  }`}>
                    {todo.priority}
                  </span>
                )}
                {todo.status === "dismissed" && (
                  <span className="px-2 py-1 rounded text-xs font-medium bg-muted text-muted-foreground flex-shrink-0">dismissed</span>
                )}
                {todo.status !== "completed" && todo.status !== "dismissed" && (
                  <button onClick={(e) => { e.stopPropagation(); handleDismiss(todo.id); }} className="p-1 text-muted-foreground hover:text-amber-600" title="Dismiss — clears this task without completing it or counting it overdue">
                    <Ban className="w-4 h-4" />
                  </button>
                )}
                {canOpen(todo) && (
                  <button onClick={(e) => { e.stopPropagation(); openTodo(todo); }} className="p-1 text-muted-foreground hover:text-primary" title="Open where this task came from">
                    <ExternalLink className="w-4 h-4" />
                  </button>
                )}
                <button onClick={(e) => { e.stopPropagation(); handleDelete(todo.id); }} className="p-1 text-muted-foreground hover:text-destructive">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}