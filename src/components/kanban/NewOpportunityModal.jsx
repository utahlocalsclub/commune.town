import { useState } from "react";
import { X, Plus } from "lucide-react";
import ContactSearch from "../contacts/ContactSearch";

export default function NewOpportunityModal({ contacts, columns, initialStage, onSave, onClose }) {
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ name: "", pipeline_stage: initialStage || columns[0], expected_revenue: "", assigned_to: "" });

  const handleSave = () => {
    if (!selected || !form.name.trim()) return;
    onSave({
      ...form,
      contact_id: selected.id,
      contact_name: selected.name,
      contact_company: selected.company || ""
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">New Opportunity</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Contact</label>
            {selected ? (
              <div className="flex items-center justify-between p-2.5 bg-primary/10 rounded-lg">
                <span className="text-sm font-medium">{selected.name}{selected.company ? ` · ${selected.company}` : ""}</span>
                <button onClick={() => setSelected(null)} className="text-xs text-primary hover:underline">Change</button>
              </div>
            ) : (
              <ContactSearch contacts={contacts} onSelect={(c) => setSelected(c)} autoFocus />
            )}
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Opportunity Name</label>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Q3 Website Redesign" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Phase</label>
              <select value={form.pipeline_stage} onChange={e => setForm(f => ({ ...f, pipeline_stage: e.target.value }))} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none">
                {columns.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Expected Revenue ($)</label>
              <input type="number" value={form.expected_revenue} onChange={e => setForm(f => ({ ...f, expected_revenue: e.target.value }))} placeholder="0" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none" />
            </div>
          </div>
        </div>
        <div className="flex gap-3 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={!selected || !form.name.trim()} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"><Plus className="w-4 h-4" /> Create</button>
        </div>
      </div>
    </div>
  );
}