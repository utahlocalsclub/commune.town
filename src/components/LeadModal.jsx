import { useState } from "react";
import { X, Mail, Phone, Hash, Globe, MapPin, DollarSign, User, Linkedin } from "lucide-react";

const STATUSES = ["new", "contacted", "nurturing", "qualified", "proposal", "won", "lost"];
const SOURCES = ["Website", "Referral", "LinkedIn", "Cold Outreach", "Event", "Partner", "Meta Ads", "Google Ads", "Odoo", "Other"];

export default function LeadModal({ lead, onSave, onClose }) {
  const [data, setData] = useState(lead || {
    name: "", email: "", phone: "", mobile: "", company: "", job_position: "",
    status: "new", source: "", medium: "", campaign: "", notes: "",
    social_facebook: "", social_instagram: "", linkedin: "",
    next_followup: "", tags: [],
    street: "", city: "", state: "", zip: "", country: "",
    expected_revenue: "", probability: "", assigned_to: "",
    website: "", pipeline_stage: "",
  });
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("general");

  const set = (field, value) => setData(d => ({ ...d, [field]: value }));

  const handleSave = async () => {
    setSaving(true);
    await onSave(data);
    setSaving(false);
  };

  const addTag = () => {
    const tag = tagInput.trim().replace(/^#/, "");
    if (tag && !(data.tags || []).includes(tag)) set("tags", [...(data.tags || []), tag]);
    setTagInput("");
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-xl border border-border overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between p-5 border-b border-border flex-shrink-0">
          <div>
            <h2 className="font-syne font-bold text-lg">{lead ? "Edit Lead" : "Add New Lead"}</h2>
            {lead?.odoo_id && <p className="text-xs text-muted-foreground">Odoo ID: {lead.odoo_id}</p>}
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-border px-5 flex-shrink-0 overflow-x-auto">
          {[["general", "General"], ["address", "Address"], ["deal", "Deal"], ["social", "Social"]].map(([key, label]) => (
            <button key={key} onClick={() => setTab(key)}
              className={`py-3 px-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors ${tab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {tab === "general" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Full Name *</label>
                  <input value={data.name || ""} onChange={e => set("name", e.target.value)} placeholder="John Smith"
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Job Position</label>
                  <input value={data.job_position || ""} onChange={e => set("job_position", e.target.value)} placeholder="VP of Sales"
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Company</label>
                  <input value={data.company || ""} onChange={e => set("company", e.target.value)} placeholder="Acme Inc"
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1 flex items-center gap-1"><Mail className="w-3 h-3" />Email</label>
                  <input value={data.email || ""} onChange={e => set("email", e.target.value)} type="email" placeholder="john@acme.com"
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1 flex items-center gap-1"><Phone className="w-3 h-3" />Phone</label>
                  <input value={data.phone || ""} onChange={e => set("phone", e.target.value)} placeholder="+1 555 000 0000"
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Mobile</label>
                  <input value={data.mobile || ""} onChange={e => set("mobile", e.target.value)} placeholder="+1 555 111 1111"
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Status</label>
                  <select value={data.status || "new"} onChange={e => set("status", e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none capitalize">
                    {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Source</label>
                  <select value={data.source || ""} onChange={e => set("source", e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none">
                    <option value="">Select...</option>
                    {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Website</label>
                  <input value={data.website || ""} onChange={e => set("website", e.target.value)} placeholder="https://..."
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Next Follow-up</label>
                  <input value={data.next_followup || ""} onChange={e => set("next_followup", e.target.value)} type="datetime-local"
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1 flex items-center gap-1"><Hash className="w-3 h-3" />Tags</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(data.tags || []).map(tag => (
                    <span key={tag} className="flex items-center gap-1 text-xs px-2 py-1 bg-primary/10 text-primary rounded-full">
                      #{tag}
                      <button onClick={() => set("tags", (data.tags || []).filter(t => t !== tag))} className="hover:text-destructive">×</button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input value={tagInput} onChange={e => setTagInput(e.target.value)}
                    onKeyDown={e => { if ((e.key === "Enter" || e.key === "," || e.key === " ") && tagInput.trim()) { e.preventDefault(); addTag(); } }}
                    className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    placeholder="Type tag + Enter (e.g. vip, hot-lead)" />
                </div>
              </div>

              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Notes</label>
                <textarea value={data.notes || ""} onChange={e => set("notes", e.target.value)} rows={3}
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
                  placeholder="Add notes about this lead..." />
              </div>
            </>
          )}

          {tab === "address" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="text-xs font-medium text-muted-foreground block mb-1 flex items-center gap-1"><MapPin className="w-3 h-3" />Street</label>
                <input value={data.street || ""} onChange={e => set("street", e.target.value)} placeholder="123 Main St"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              {[["City", "city"], ["State", "state"], ["ZIP", "zip"], ["Country", "country"]].map(([label, key]) => (
                <div key={key}>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">{label}</label>
                  <input value={data[key] || ""} onChange={e => set(key, e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
              ))}
            </div>
          )}

          {tab === "deal" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1 flex items-center gap-1"><DollarSign className="w-3 h-3" />Expected Revenue</label>
                <input type="number" value={data.expected_revenue || ""} onChange={e => set("expected_revenue", e.target.value)} placeholder="0"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Probability %</label>
                <input type="number" value={data.probability || ""} onChange={e => set("probability", e.target.value)} placeholder="0–100"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Pipeline Stage</label>
                <input value={data.pipeline_stage || ""} onChange={e => set("pipeline_stage", e.target.value)} placeholder="e.g. Proposal Sent"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1 flex items-center gap-1"><User className="w-3 h-3" />Assigned To</label>
                <input value={data.assigned_to || ""} onChange={e => set("assigned_to", e.target.value)} placeholder="Salesperson name"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Medium</label>
                <input value={data.medium || ""} onChange={e => set("medium", e.target.value)} placeholder="e.g. outreach, cpc"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Campaign</label>
                <input value={data.campaign || ""} onChange={e => set("campaign", e.target.value)} placeholder="e.g. Q3-2024"
                  className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
            </div>
          )}

          {tab === "social" && (
            <div className="space-y-3">
              {[["LinkedIn", "linkedin", "LinkedIn URL"], ["Facebook", "social_facebook", "Profile URL"], ["Instagram", "social_instagram", "@handle"]].map(([label, key, placeholder]) => (
                <div key={key}>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">{label}</label>
                  <input value={data[key] || ""} onChange={e => set(key, e.target.value)} placeholder={placeholder}
                    className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-border flex-shrink-0">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={saving}
            className="flex-1 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-60">
            {saving ? "Saving..." : "Save Lead"}
          </button>
        </div>
      </div>
    </div>
  );
}