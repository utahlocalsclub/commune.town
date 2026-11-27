import { useState } from "react";
import { X, Tag, GitBranch, Star, Building2, Users, Briefcase, MapPin, Phone, Mail, Globe, User, PhoneOff } from "lucide-react";

const PIPELINE_PHASES = ["New", "Called", "Interested", "Meeting Set", "Proposal", "Negotiation", "Won", "Lost"];
const PRIORITIES = ["low", "medium", "high", "decision_maker"];
const RELATIONSHIPS = ["Member", "Business", "Sponsor", "Partner", "Volunteer", "Vendor", "Photographer", "Media", "Other"];

export default function BatchEditModal({ selectedCount, onSave, onClose }) {
  const [edits, setEdits] = useState({
    is_company: "",
    priority: "",
    pipeline_phase: "",
    category: "",
    source: "",
    city: "",
    state: "",
    zip: "",
    phone: "",
    email: "",
    website: "",
    job_position: "",
    company: "",
    assigned_to: "",
    do_not_call: "",
    addTags: "",
    removeTags: "",
    addRelationship: "",
    removeRelationship: "",
  });
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setEdits(prev => ({ ...prev, [k]: v }));

  const handleSave = async () => {
    const payload = {};
    if (edits.is_company !== "") payload.is_company = edits.is_company === "company";
    if (edits.priority) payload.priority = edits.priority;
    if (edits.pipeline_phase) payload.pipeline_phase = edits.pipeline_phase;
    if (edits.category.trim()) payload.category = edits.category.trim();
    if (edits.source.trim()) payload.source = edits.source.trim();
    if (edits.city.trim()) payload.city = edits.city.trim();
    if (edits.state.trim()) payload.state = edits.state.trim();
    if (edits.zip.trim()) payload.zip = edits.zip.trim();
    if (edits.phone.trim()) payload.phone = edits.phone.trim();
    if (edits.email.trim()) payload.email = edits.email.trim();
    if (edits.website.trim()) payload.website = edits.website.trim();
    if (edits.job_position.trim()) payload.job_position = edits.job_position.trim();
    if (edits.company.trim()) payload.company = edits.company.trim();
    if (edits.assigned_to.trim()) payload.assigned_to = edits.assigned_to.trim();
    if (edits.do_not_call !== "") payload.do_not_call = edits.do_not_call === "true";
    payload.addTags = edits.addTags.split(",").map(t => t.trim().replace(/^#/, "")).filter(Boolean);
    payload.removeTags = edits.removeTags.split(",").map(t => t.trim().replace(/^#/, "")).filter(Boolean);
    payload.addRelationship = edits.addRelationship;
    payload.removeRelationship = edits.removeRelationship;

    const hasChanges = Object.keys(payload).some(k => {
      if (k === "addTags" || k === "removeTags") return payload[k].length > 0;
      if (k === "addRelationship" || k === "removeRelationship") return !!payload[k];
      return payload[k] !== undefined && payload[k] !== "";
    });

    if (!hasChanges) {
      alert("Select at least one field to edit.");
      return;
    }

    setSaving(true);
    await onSave(payload);
    setSaving(false);
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-xl shadow-2xl w-full max-w-2xl border border-border" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-border">
          <div>
            <h3 className="font-semibold text-sm">Batch Edit {selectedCount} Contact{selectedCount !== 1 ? "s" : ""}</h3>
            <p className="text-xs text-muted-foreground">Only fields you fill in will be updated</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-muted rounded"><X className="w-4 h-4 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
          {/* Contact Type + Priority + Pipeline */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Building2 className="w-3 h-3" /> Type</label>
              <select value={edits.is_company} onChange={e => set("is_company", e.target.value)} className={inputCls}>
                <option value="">No change</option>
                <option value="company">Company</option>
                <option value="person">Person</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Star className="w-3 h-3" /> Priority</label>
              <select value={edits.priority} onChange={e => set("priority", e.target.value)} className={inputCls}>
                <option value="">No change</option>
                {PRIORITIES.map(p => <option key={p} value={p} className="capitalize">{p}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><GitBranch className="w-3 h-3" /> Pipeline</label>
              <select value={edits.pipeline_phase} onChange={e => set("pipeline_phase", e.target.value)} className={inputCls}>
                <option value="">No change</option>
                {PIPELINE_PHASES.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>

          {/* City + State + ZIP */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><MapPin className="w-3 h-3" /> City</label>
              <input value={edits.city} onChange={e => set("city", e.target.value)} placeholder="e.g. Springfield" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><MapPin className="w-3 h-3" /> State</label>
              <input value={edits.state} onChange={e => set("state", e.target.value)} placeholder="e.g. UT" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><MapPin className="w-3 h-3" /> ZIP</label>
              <input value={edits.zip} onChange={e => set("zip", e.target.value)} placeholder="00000" className={inputCls} />
            </div>
          </div>

          {/* Phone + Email + Website */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Phone className="w-3 h-3" /> Phone</label>
              <input value={edits.phone} onChange={e => set("phone", e.target.value)} placeholder="(801) 555-0100" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Mail className="w-3 h-3" /> Email</label>
              <input value={edits.email} onChange={e => set("email", e.target.value)} placeholder="email@company.com" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Globe className="w-3 h-3" /> Website</label>
              <input value={edits.website} onChange={e => set("website", e.target.value)} placeholder="https://..." className={inputCls} />
            </div>
          </div>

          {/* Job Position + Company + Assigned To */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><User className="w-3 h-3" /> Job Position</label>
              <input value={edits.job_position} onChange={e => set("job_position", e.target.value)} placeholder="e.g. VP" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Building2 className="w-3 h-3" /> Company</label>
              <input value={edits.company} onChange={e => set("company", e.target.value)} placeholder="Company name" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Briefcase className="w-3 h-3" /> Assigned To</label>
              <input value={edits.assigned_to} onChange={e => set("assigned_to", e.target.value)} placeholder="Name" className={inputCls} />
            </div>
          </div>

          {/* Category + Source + Do Not Call */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Tag className="w-3 h-3" /> Category</label>
              <input value={edits.category} onChange={e => set("category", e.target.value)} placeholder="e.g. Technology" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Briefcase className="w-3 h-3" /> Source</label>
              <input value={edits.source} onChange={e => set("source", e.target.value)} placeholder="e.g. Referral" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><PhoneOff className="w-3 h-3" /> Do Not Call</label>
              <select value={edits.do_not_call} onChange={e => set("do_not_call", e.target.value)} className={inputCls}>
                <option value="">No change</option>
                <option value="true">Yes (do not call)</option>
                <option value="false">No (can call)</option>
              </select>
            </div>
          </div>

          {/* Tags */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Tag className="w-3 h-3" /> Add Tags (comma-separated)</label>
              <input value={edits.addTags} onChange={e => set("addTags", e.target.value)} placeholder="VIP, Decision Maker..." className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Tag className="w-3 h-3" /> Remove Tags (comma-separated)</label>
              <input value={edits.removeTags} onChange={e => set("removeTags", e.target.value)} placeholder="Not Interested..." className={inputCls} />
            </div>
          </div>

          {/* Relationships */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Users className="w-3 h-3" /> Add Relationship</label>
              <select value={edits.addRelationship} onChange={e => set("addRelationship", e.target.value)} className={inputCls}>
                <option value="">No change</option>
                {RELATIONSHIPS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1"><Users className="w-3 h-3" /> Remove Relationship</label>
              <select value={edits.removeRelationship} onChange={e => set("removeRelationship", e.target.value)} className={inputCls}>
                <option value="">No change</option>
                {RELATIONSHIPS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between px-5 py-3 border-t border-border">
          <span className="text-xs text-muted-foreground">{selectedCount} selected</span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 border border-border rounded-lg text-sm hover:bg-muted">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="px-5 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {saving ? "Updating..." : "Apply to Selected"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}