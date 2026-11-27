import { useState } from "react";
import { X, Loader2 } from "lucide-react";

const FIELDS = [
  { key: "name", label: "Name" },
  { key: "company", label: "Company" },
  { key: "job_position", label: "Job Position" },
  { key: "email", label: "Email" },
  { key: "email_secondary", label: "Secondary Email" },
  { key: "phone", label: "Phone" },
  { key: "phone_secondary", label: "Secondary Phone" },
  { key: "mobile", label: "Mobile" },
  { key: "website", label: "Website" },
  { key: "street", label: "Street" },
  { key: "street2", label: "Street 2" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "zip", label: "ZIP" },
  { key: "country", label: "Country" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "social_facebook", label: "Facebook" },
  { key: "social_instagram", label: "Instagram" },
  { key: "source", label: "Source" },
  { key: "category", label: "Category" },
  { key: "notes", label: "Notes", type: "textarea" },
];

export default function ContactEditModal({ contact, onClose, onSave }) {
  const [form, setForm] = useState({ ...contact });
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleSave = () => {
    setSaving(true);
    const updates = {};
    FIELDS.forEach(f => { updates[f.key] = form[f.key] || ""; });
    onSave(updates);
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl border border-border w-full max-w-2xl shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">Edit Contact</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-5 overflow-y-auto grid grid-cols-2 gap-3 contact-form">
          {FIELDS.map(f => (
            <div key={f.key} className={f.type === "textarea" ? "col-span-2" : ""}>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">{f.label}</label>
              {f.type === "textarea" ? (
                <textarea value={form[f.key] || ""} onChange={e => set(f.key, e.target.value)} rows={3} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
              ) : (
                <input value={form[f.key] || ""} onChange={e => set(f.key, e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              )}
            </div>
          ))}
        </div>
        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Save
          </button>
        </div>
      </div>
    </div>
  );
}