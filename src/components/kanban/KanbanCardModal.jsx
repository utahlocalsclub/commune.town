import { useState } from "react";
import { X, Calendar, DollarSign, Tag } from "lucide-react";

export default function KanbanCardModal({ card, columns, onSave, onDelete, onClose }) {
  const [form, setForm] = useState(card || { title: "", description: "", priority: "medium", column: columns[0], due_date: "", assignee: "", value: "", tags: [] });
  const [tagInput, setTagInput] = useState("");

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const addTag = (e) => {
    if (e.key === "Enter" && tagInput.trim()) {
      set("tags", [...(form.tags || []), tagInput.trim()]);
      setTagInput("");
    }
  };

  const removeTag = (t) => set("tags", (form.tags || []).filter(x => x !== t));

  const PRIORITY_COLORS = { low: "bg-green-100 text-green-700", medium: "bg-yellow-100 text-yellow-700", high: "bg-red-100 text-red-700" };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h3 className="font-syne font-bold text-lg">{card?.id ? "Edit Card" : "New Card"}</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Title *</label>
            <input value={form.title} onChange={e => set("title", e.target.value)} placeholder="Card title..."
              className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Description</label>
            <textarea value={form.description || ""} onChange={e => set("description", e.target.value)} rows={3} placeholder="Add details..."
              className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none resize-none focus:ring-2 focus:ring-primary/30" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Column</label>
              <select value={form.column} onChange={e => set("column", e.target.value)}
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none">
                {columns.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Priority</label>
              <select value={form.priority} onChange={e => set("priority", e.target.value)}
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5 flex items-center gap-1"><Calendar className="w-3 h-3" />Due Date</label>
              <input type="date" value={form.due_date || ""} onChange={e => set("due_date", e.target.value)}
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5 flex items-center gap-1"><DollarSign className="w-3 h-3" />Value</label>
              <input type="number" value={form.value || ""} onChange={e => set("value", e.target.value ? +e.target.value : "")} placeholder="0"
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Assignee</label>
            <input value={form.assignee || ""} onChange={e => set("assignee", e.target.value)} placeholder="Name or email..."
              className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5 flex items-center gap-1"><Tag className="w-3 h-3" />Tags</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {(form.tags || []).map(t => (
                <span key={t} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">
                  {t} <button onClick={() => removeTag(t)} className="hover:text-destructive">×</button>
                </span>
              ))}
            </div>
            <input value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={addTag} placeholder="Type and press Enter..."
              className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none" />
          </div>
        </div>

        <div className="flex items-center justify-between p-6 border-t border-border">
          {card?.id ? (
            <button onClick={() => onDelete(card.id)} className="text-sm text-destructive hover:underline">Delete card</button>
          ) : <div />}
          <div className="flex gap-3">
            <button onClick={onClose} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted">Cancel</button>
            <button onClick={() => onSave(form)} disabled={!form.title.trim()}
              className="px-5 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {card?.id ? "Save" : "Create"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}