import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, Plus, Trash2, Brain, Loader2, FileText, Globe, Video } from "lucide-react";

const MEMORY_LEVELS = [
  { key: "global", label: "Global", desc: "All users, all AIs" },
  { key: "company", label: "Company", desc: "All users in this company" },
  { key: "team", label: "Team", desc: "Team workspace" },
  { key: "user", label: "User", desc: "Just you" },
  { key: "ai", label: "AI-Specific", desc: "This AI only" },
  { key: "task", label: "Task", desc: "Specific task" },
];

const SOURCE_ICONS = { text: FileText, document: FileText, url: Globe, video: Video, example: Brain, sop: FileText, correction: Brain, feedback: Brain, learned: Brain };

export default function AgentTrainingPanel({ agent, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [newItem, setNewItem] = useState({ content: "", title: "", category: "general", memory_level: "ai", source_type: "text" });

  const load = async () => {
    setLoading(true);
    try {
      const all = await base44.entities.AgentTraining.list("-updated_date", 200);
      const filtered = all.filter(t =>
        t.agent_id === agent.builtin_id ||
        t.agent_id === "all" ||
        t.memory_level === "global"
      );
      setItems(filtered || []);
    } catch (err) { console.error(err); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [agent.builtin_id]);

  const handleAdd = async () => {
    if (!newItem.content?.trim()) return;
    try {
      await base44.entities.AgentTraining.create({
        ...newItem,
        agent_id: newItem.memory_level === "ai" ? agent.builtin_id : (newItem.memory_level === "global" ? "all" : agent.builtin_id),
        is_active: true,
      });
      setNewItem({ content: "", title: "", category: "general", memory_level: "ai", source_type: "text" });
      setShowAdd(false);
      load();
    } catch (err) { console.error(err); }
  };

  const handleDelete = async (id) => {
    try { await base44.entities.AgentTraining.delete(id); load(); } catch (err) { console.error(err); }
  };

  const toggleActive = async (item) => {
    try { await base44.entities.AgentTraining.update(item.id, { is_active: !item.is_active }); load(); } catch (err) { console.error(err); }
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold flex items-center gap-1.5"><Brain className="w-4 h-4 text-primary" /> Training & Memory ({items.length})</h3>
        <button onClick={() => setShowAdd(!showAdd)} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 font-medium">
          <Plus className="w-3 h-3" /> Add Knowledge
        </button>
      </div>

      {showAdd && (
        <div className="bg-muted/50 rounded-lg border border-border p-3 space-y-2">
          <input value={newItem.title} onChange={e => setNewItem({ ...newItem, title: e.target.value })} className={inputCls} placeholder="Title (e.g. 'Brand voice guidelines')" />
          <textarea value={newItem.content} onChange={e => setNewItem({ ...newItem, content: e.target.value })} rows={3} className={inputCls + " resize-y"} placeholder="Knowledge content — instructions, examples, corrections..." />
          <div className="grid grid-cols-3 gap-2">
            <select value={newItem.memory_level} onChange={e => setNewItem({ ...newItem, memory_level: e.target.value })} className={inputCls}>
              {MEMORY_LEVELS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}
            </select>
            <select value={newItem.category} onChange={e => setNewItem({ ...newItem, category: e.target.value })} className={inputCls}>
              {["general","company","process","preference","script","sop","correction","approved_output","rejected_output"].map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={newItem.source_type} onChange={e => setNewItem({ ...newItem, source_type: e.target.value })} className={inputCls}>
              {["text","document","url","video","example","sop","correction","feedback","learned"].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="flex gap-2">
            <button onClick={handleAdd} className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Save</button>
            <button onClick={() => setShowAdd(false)} className="px-3 py-1.5 border border-border rounded-lg text-xs">Cancel</button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-4">No training data yet. Add knowledge to teach this AI.</p>
      ) : (
        <div className="space-y-1.5 max-h-64 overflow-y-auto">
          {items.map(item => {
            const Icon = SOURCE_ICONS[item.source_type] || FileText;
            const level = MEMORY_LEVELS.find(m => m.key === item.memory_level);
            return (
              <div key={item.id} className={`flex items-start gap-2 p-2 rounded-lg border ${item.is_active === false ? "border-border bg-muted/20 opacity-60" : "border-border bg-card"}`}>
                <Icon className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate">{item.title || item.content?.slice(0, 50)}</p>
                  <p className="text-[10px] text-muted-foreground truncate">{item.content?.slice(0, 100)}</p>
                  <div className="flex items-center gap-1 mt-0.5">
                    <span className="text-[9px] px-1 py-0.5 rounded bg-muted">{level?.label || item.memory_level}</span>
                    <span className="text-[9px] px-1 py-0.5 rounded bg-muted">{item.category}</span>
                    {item.learned_from_feedback && <span className="text-[9px] px-1 py-0.5 rounded bg-purple-100 text-purple-700">Learned</span>}
                  </div>
                </div>
                <div className="flex flex-col gap-0.5">
                  <button onClick={() => toggleActive(item)} className={`text-[9px] px-1.5 py-0.5 rounded ${item.is_active === false ? "bg-muted text-muted-foreground" : "bg-emerald-100 text-emerald-700"}`}>{item.is_active === false ? "Off" : "On"}</button>
                  <button onClick={() => handleDelete(item.id)} className="text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}