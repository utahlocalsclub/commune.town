import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Plus, Trash2, Play, Pause, Zap, Loader2, Edit2, Check, X } from "lucide-react";

const TRIGGERS = [
  { value: "deck_viewed", label: "Deck Viewed" },
  { value: "deck_completed", label: "Deck Completed" },
  { value: "lead_captured", label: "Lead Captured" },
  { value: "form_submitted", label: "Form Submitted" },
  { value: "pipeline_stage_change", label: "Pipeline Stage Change" },
  { value: "new_contact", label: "New Contact" },
  { value: "schedule", label: "Scheduled" },
  { value: "manual", label: "Manual" },
];

export default function AutomationManager() {
  const navigate = useNavigate();
  const [automations, setAutomations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newTrigger, setNewTrigger] = useState("manual");
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editTrigger, setEditTrigger] = useState("");

  const load = () => {
    setLoading(true);
    base44.entities.Automation.list("-updated_date", 100).then(setAutomations).catch(() => {}).finally(() => setLoading(false));
  };

  useEffect(() => { load(); }, []);

  const create = async () => {
    if (!newName.trim()) return;
    const created = await base44.entities.Automation.create({ name: newName.trim(), trigger: newTrigger, status: "paused", steps: [] });
    setAutomations(a => [created, ...a]);
    setNewName(""); setNewTrigger("manual"); setCreating(false);
  };

  const toggle = async (auto) => {
    const updated = await base44.entities.Automation.update(auto.id, { status: auto.status === "active" ? "paused" : "active" });
    setAutomations(a => a.map(x => x.id === auto.id ? updated : x));
  };

  const remove = async (id) => {
    if (!confirm("Delete this automation?")) return;
    await base44.entities.Automation.delete(id);
    setAutomations(a => a.filter(x => x.id !== id));
  };

  const startEdit = (auto) => { setEditingId(auto.id); setEditName(auto.name); setEditTrigger(auto.trigger); };
  const saveEdit = async () => {
    const updated = await base44.entities.Automation.update(editingId, { name: editName.trim(), trigger: editTrigger });
    setAutomations(a => a.map(x => x.id === editingId ? updated : x));
    setEditingId(null);
  };

  return (
    <div className="space-y-2">
      {creating ? (
        <div className="p-3 border border-border rounded-lg space-y-2 bg-muted/30">
          <input value={newName} onChange={e => setNewName(e.target.value)} placeholder="Automation name..." className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm focus:outline-none" autoFocus />
          <select value={newTrigger} onChange={e => setNewTrigger(e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm focus:outline-none">
            {TRIGGERS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <div className="flex gap-2">
            <button onClick={create} className="flex-1 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex items-center justify-center gap-1"><Check className="w-3.5 h-3.5" /> Create</button>
            <button onClick={() => setCreating(false)} className="px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted flex items-center gap-1"><X className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      ) : (
        <button onClick={() => setCreating(true)} className="w-full flex items-center gap-2 p-2.5 rounded-lg border border-dashed border-primary/40 text-primary hover:bg-primary/5 text-sm font-medium">
          <Plus className="w-4 h-4" /> New Automation
        </button>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : automations.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">No automations yet</p>
      ) : automations.map(auto => (
        <div key={auto.id} className="p-2.5 rounded-lg border border-border hover:bg-muted/30">
          {editingId === auto.id ? (
            <div className="space-y-2">
              <input value={editName} onChange={e => setEditName(e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm focus:outline-none" />
              <select value={editTrigger} onChange={e => setEditTrigger(e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm focus:outline-none">
                {TRIGGERS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
              <div className="flex gap-2">
                <button onClick={saveEdit} className="flex-1 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1"><Check className="w-3.5 h-3.5" /> Save</button>
                <button onClick={() => setEditingId(null)} className="px-3 py-1.5 border border-border rounded-lg text-xs font-medium flex items-center gap-1"><X className="w-3.5 h-3.5" /></button>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{auto.name}</p>
                <p className="text-[10px] text-muted-foreground">{TRIGGERS.find(t => t.value === auto.trigger)?.label || auto.trigger} · {auto.enrolled_count || 0} enrolled</p>
              </div>
              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium flex-shrink-0 ${auto.status === "active" ? "bg-green-100 text-green-700" : auto.status === "paused" ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-600"}`}>{auto.status}</span>
              <button onClick={() => toggle(auto)} className="p-1.5 text-muted-foreground hover:bg-muted rounded" title={auto.status === "active" ? "Pause" : "Activate"}>
                {auto.status === "active" ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button onClick={() => startEdit(auto)} className="p-1.5 text-muted-foreground hover:bg-muted rounded" title="Edit"><Edit2 className="w-3.5 h-3.5" /></button>
              <button onClick={() => remove(auto.id)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded" title="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
            </div>
          )}
        </div>
      ))}

      <button onClick={() => navigate("/automations")} className="w-full text-xs text-primary hover:underline pt-1">View Full Automations Page →</button>
    </div>
  );
}