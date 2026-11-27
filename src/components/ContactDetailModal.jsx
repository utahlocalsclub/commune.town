import { useState } from "react";
import { X, Mail, Phone, Globe, Building2, User, Tag, Linkedin, Twitter, Instagram, Facebook, Video } from "lucide-react";
import ContactEmailsTab from "./contacts/ContactEmailsTab";
import ScheduleMeetModal from "./meet/ScheduleMeetModal";

const SOURCES = ["Website", "Referral", "LinkedIn", "Cold Outreach", "Event", "Partner", "Odoo", "Other"];
const ENGAGEMENTS = ["cold", "warm", "hot"];
const PRIORITIES = ["low", "medium", "high", "decision_maker"];

const EMPTY_CONTACT = {
  is_company: false,
  name: "",
  job_position: "",
  role: "",
  email: "",
  phone: "",
  mobile: "",
  company: "",
  account_id: "",
  street: "",
  street2: "",
  city: "",
  state: "",
  zip: "",
  country: "",
  website: "",
  vat: "",
  linkedin: "",
  twitter: "",
  instagram: "",
  facebook: "",
  priority: "medium",
  source: "",
  engagement: "warm",
  notes: "",
  tags: [],
};

export default function ContactDetailModal({ contact, accounts = [], onSave, onClose }) {
  const initial = contact || EMPTY_CONTACT;
  const [form, setForm] = useState({ ...EMPTY_CONTACT, ...initial });
  const [tab, setTab] = useState("main");
  const [tagInput, setTagInput] = useState("");
  const [showMeet, setShowMeet] = useState(false);
  const tabs = ["main", "address", "social", "notes", ...(form.email && contact?.id ? ["emails"] : [])];

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const addTag = (e) => {
    if (e.key === "Enter" && tagInput.trim()) {
      set("tags", [...(form.tags || []), tagInput.trim()]);
      setTagInput("");
    }
  };

  const removeTag = (t) => set("tags", (form.tags || []).filter(x => x !== t));

  const linkedAccount = accounts.find(a => a.id === form.account_id);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-3xl border border-border max-h-[94vh] overflow-hidden flex flex-col"
        onMouseDown={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-border flex-shrink-0">
          <div className="flex items-center gap-3">
            {/* Person / Company toggle — Odoo style */}
            <div className="flex items-center gap-3 text-sm">
              <button
                onClick={() => set("is_company", false)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${!form.is_company ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:text-foreground"}`}
              >
                <span className={`w-2 h-2 rounded-full ${!form.is_company ? "bg-primary" : "bg-muted-foreground"}`} />
                Person
              </button>
              <button
                onClick={() => set("is_company", true)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${form.is_company ? "bg-primary/10 text-primary font-semibold" : "text-muted-foreground hover:text-foreground"}`}
              >
                <span className={`w-2 h-2 rounded-full ${form.is_company ? "bg-primary" : "bg-muted-foreground"}`} />
                Company
              </button>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Avatar + Name block */}
        <div className="flex items-start gap-5 px-6 py-5 border-b border-border flex-shrink-0 bg-muted/20">
          <div className="w-20 h-20 rounded-2xl bg-muted border border-border flex items-center justify-center flex-shrink-0 text-muted-foreground">
            {form.is_company
              ? <Building2 className="w-10 h-10" />
              : <User className="w-10 h-10" />
            }
          </div>
          <div className="flex-1 space-y-2">
            <input
              value={form.name || ""}
              onChange={e => set("name", e.target.value)}
              placeholder={form.is_company ? "Company Name..." : "Full Name..."}
              className="w-full text-2xl font-syne font-bold bg-transparent border-b border-transparent hover:border-border focus:border-primary focus:outline-none pb-1 transition-colors"
            />
            <div className="flex flex-wrap gap-3 text-sm">
              {!form.is_company && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Building2 className="w-3.5 h-3.5" />
                  <select
                    value={form.account_id || ""}
                    onChange={e => {
                      const acc = accounts.find(a => a.id === e.target.value);
                      set("account_id", e.target.value);
                      if (acc) set("company", acc.name);
                    }}
                    className="bg-transparent text-sm focus:outline-none text-muted-foreground"
                  >
                    <option value="">Company Name...</option>
                    {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                  {!form.account_id && (
                    <input
                      value={form.company || ""}
                      onChange={e => set("company", e.target.value)}
                      placeholder="or type company..."
                      className="bg-transparent text-sm focus:outline-none text-muted-foreground border-b border-transparent focus:border-muted-foreground w-36"
                    />
                  )}
                </div>
              )}
              {!form.is_company && (
                <input
                  value={form.job_position || ""}
                  onChange={e => set("job_position", e.target.value)}
                  placeholder="e.g. Sales Director"
                  className="bg-transparent text-sm text-muted-foreground focus:outline-none border-b border-transparent hover:border-border focus:border-primary"
                />
              )}
            </div>
            <div className="flex flex-wrap gap-4 text-sm mt-1">
              {(form.email !== undefined) && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Mail className="w-3.5 h-3.5 text-primary" />
                  <input value={form.email || ""} onChange={e => set("email", e.target.value)}
                    type="email" placeholder="Email"
                    className="bg-transparent text-sm focus:outline-none border-b border-transparent focus:border-primary" />
                </div>
              )}
              <div className="flex items-center gap-1.5 text-muted-foreground">
                <Phone className="w-3.5 h-3.5 text-primary" />
                <input value={form.phone || ""} onChange={e => set("phone", e.target.value)}
                  placeholder="Phone"
                  className="bg-transparent text-sm focus:outline-none border-b border-transparent focus:border-primary" />
              </div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center border-b border-border px-6 flex-shrink-0">
          <div className="flex flex-1 overflow-x-auto">
            {tabs.map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`py-3 px-4 text-xs font-semibold capitalize border-b-2 transition-colors whitespace-nowrap ${tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
                {t === "main" ? (form.is_company ? "Company Info" : "Contact Info") : t}
              </button>
            ))}
          </div>
          {form.email && contact?.id && (
            <button onClick={() => setShowMeet(true)} className="flex items-center gap-1.5 ml-2 mb-1 px-2.5 py-1.5 text-xs font-medium bg-primary text-white rounded-lg hover:bg-primary/90">
              <Video className="w-3.5 h-3.5" /> Schedule Meet
            </button>
          )}
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-y-auto p-6 contact-form">

          {tab === "main" && (
            <div className="grid grid-cols-2 gap-x-8 gap-y-4">
              {!form.is_company && (
                <>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Job Position</label>
                    <input value={form.job_position || ""} onChange={e => set("job_position", e.target.value)}
                      placeholder="e.g. Sales Director"
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Mobile</label>
                    <input value={form.mobile || ""} onChange={e => set("mobile", e.target.value)}
                      placeholder="+1 555 000 0000"
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
                  </div>
                </>
              )}

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Tax ID / VAT</label>
                <input value={form.vat || ""} onChange={e => set("vat", e.target.value)}
                  placeholder="e.g. 6093050-0160"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5" /> Website
                </label>
                <input value={form.website || ""} onChange={e => set("website", e.target.value)}
                  placeholder="https://website.com"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
              </div>

              {!form.is_company && (
                <>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Priority</label>
                    <select value={form.priority || "medium"} onChange={e => set("priority", e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none">
                      {PRIORITIES.map(p => <option key={p} value={p}>{p.replace("_", " ")}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Engagement</label>
                    <select value={form.engagement || "warm"} onChange={e => set("engagement", e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none">
                      {ENGAGEMENTS.map(e => <option key={e} value={e}>{e}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Source</label>
                    <select value={form.source || ""} onChange={e => set("source", e.target.value)}
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none">
                      <option value="">Select...</option>
                      {SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </>
              )}

              <div className="col-span-2">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1 flex items-center gap-1">
                  <Tag className="w-3.5 h-3.5" /> Tags
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {(form.tags || []).map(t => (
                    <span key={t} className="text-xs px-2.5 py-1 bg-primary/10 text-primary rounded-full flex items-center gap-1">
                      {t}
                      <button onClick={() => removeTag(t)} className="hover:text-destructive ml-0.5">×</button>
                    </span>
                  ))}
                </div>
                <input value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={addTag}
                  placeholder="Add tag and press Enter..."
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none" />
              </div>
            </div>
          )}

          {tab === "address" && (
            <div className="grid grid-cols-2 gap-4">
              <div className="col-span-2">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Street</label>
                <input value={form.street || ""} onChange={e => set("street", e.target.value)} placeholder="123 Example St"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
              </div>
              <div className="col-span-2">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Street 2</label>
                <input value={form.street2 || ""} onChange={e => set("street2", e.target.value)} placeholder="Suite 100"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">City</label>
                <input value={form.city || ""} onChange={e => set("city", e.target.value)} placeholder="Springfield"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">State</label>
                <input value={form.state || ""} onChange={e => set("state", e.target.value)} placeholder="State"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">ZIP</label>
                <input value={form.zip || ""} onChange={e => set("zip", e.target.value)} placeholder="00000"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Country</label>
                <input value={form.country || ""} onChange={e => set("country", e.target.value)} placeholder="United States"
                  className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none" />
              </div>
            </div>
          )}

          {tab === "social" && (
            <div className="space-y-4">
              {[
                { label: "LinkedIn", key: "linkedin", icon: Linkedin, placeholder: "linkedin.com/in/username" },
                { label: "Twitter / X", key: "twitter", icon: Twitter, placeholder: "@username or URL" },
                { label: "Instagram", key: "instagram", icon: Instagram, placeholder: "@username or URL" },
                { label: "Facebook", key: "facebook", icon: Facebook, placeholder: "facebook.com/username" },
              ].map(({ label, key, icon: Icon, placeholder }) => (
                <div key={key} className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center flex-shrink-0">
                    <Icon className="w-4 h-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">{label}</label>
                    <input value={form[key] || ""} onChange={e => set(key, e.target.value)} placeholder={placeholder}
                      className="w-full px-3 py-2 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === "notes" && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">Internal Notes</label>
              <textarea value={form.notes || ""} onChange={e => set("notes", e.target.value)} rows={10}
                placeholder="Add notes, observations, context..."
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none resize-none" />
            </div>
          )}

          {tab === "emails" && <ContactEmailsTab email={form.email} />}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-border flex-shrink-0">
          <button onClick={onClose} className="px-4 py-2 rounded-xl border border-border text-sm hover:bg-muted">Cancel</button>
          <button onClick={() => onSave(form)} disabled={!form.name?.trim()}
            className="px-5 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {contact?.id ? "Save Changes" : (form.is_company ? "Create Company" : "Create Contact")}
          </button>
        </div>
      </div>

      {showMeet && <ScheduleMeetModal contact={{ ...form, id: contact?.id }} onClose={() => setShowMeet(false)} />}
    </div>
  );
}