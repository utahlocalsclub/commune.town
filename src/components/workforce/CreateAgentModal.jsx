import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2 } from "lucide-react";
import { DEPARTMENTS, AUTONOMY_LEVELS, ORG_LEVELS, ALL_PERMISSIONS, AVAILABLE_TOOLS } from "@/lib/workforceMetadata";

const DEPT_KEYS = Object.keys(DEPARTMENTS);

export default function CreateAgentModal({ agent, onClose, onSaved, existingAgents }) {
  const isEditing = !!agent;
  const [form, setForm] = useState({
    name: agent?.name || "",
    job_title: agent?.job_title || "",
    description: agent?.description || "",
    mission: agent?.mission || "",
    department: agent?.department || "general",
    org_level: agent?.org_level || "specialist",
    autonomy_level: agent?.autonomy_level || 1,
    reporting_to: agent?.reporting_to || "",
    access_level: agent?.access_level || "all_members",
    permissions: agent?.permissions || ["website_access", "read_files"],
    connected_tools: agent?.connected_tools || [],
    instructions: agent?.instructions || "",
    personality: agent?.personality || "",
    color: agent?.color || "from-primary to-purple-400",
    ...agent,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));
  const togglePerm = (p) => set("permissions", form.permissions.includes(p) ? form.permissions.filter(x => x !== p) : [...form.permissions, p]);
  const toggleTool = (t) => set("connected_tools", form.connected_tools.includes(t) ? form.connected_tools.filter(x => x !== t) : [...form.connected_tools, t]);

  const handleSave = async () => {
    if (!form.name?.trim() || !form.instructions?.trim()) { setError("Name and instructions are required."); return; }
    setSaving(true);
    setError("");
    try {
      const payload = { ...form };
      if (!isEditing) {
        payload.is_builtin = false;
        payload.active = false;
        payload.use_count = 0;
      }
      if (payload.reporting_to === "") delete payload.reporting_to;
      if (isEditing) {
        await base44.entities.CustomAgent.update(agent.id, payload);
      } else {
        await base44.entities.CustomAgent.create(payload);
      }
      onSaved();
    } catch (err) {
      setError(err?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">{isEditing ? "Edit AI Employee" : "Add AI Employee"}</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {error && <div className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</div>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Name *</label>
              <input value={form.name} onChange={e => set("name", e.target.value)} className={inputCls} placeholder="e.g. Copywriter" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Job Title</label>
              <input value={form.job_title} onChange={e => set("job_title", e.target.value)} className={inputCls} placeholder="e.g. Senior Copywriter" />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Description</label>
            <input value={form.description} onChange={e => set("description", e.target.value)} className={inputCls} placeholder="Short description of this AI's role" />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Mission</label>
            <textarea value={form.mission} onChange={e => set("mission", e.target.value)} rows={2} className={inputCls} placeholder="One-sentence mission statement" />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Department</label>
              <select value={form.department} onChange={e => set("department", e.target.value)} className={inputCls}>
                {DEPT_KEYS.map(d => <option key={d} value={d}>{DEPARTMENTS[d].label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Org Level</label>
              <select value={form.org_level} onChange={e => set("org_level", e.target.value)} className={inputCls}>
                {Object.entries(ORG_LEVELS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Autonomy (1-5)</label>
              <select value={form.autonomy_level} onChange={e => set("autonomy_level", parseInt(e.target.value))} className={inputCls}>
                {Object.entries(AUTONOMY_LEVELS).map(([k, v]) => <option key={k} value={k}>Lvl {k} — {v.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Reports To</label>
              <select value={form.reporting_to || ""} onChange={e => set("reporting_to", e.target.value)} className={inputCls}>
                <option value="">— None / User —</option>
                {(existingAgents || []).filter(a => a.builtin_id && a.builtin_id !== agent?.builtin_id).map(a => (
                  <option key={a.builtin_id} value={a.builtin_id}>{a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Access Level</label>
              <select value={form.access_level} onChange={e => set("access_level", e.target.value)} className={inputCls}>
                <option value="just_me">Only Me (private)</option>
                <option value="all_members">All Members</option>
                <option value="admins_only">Admins Only</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Permissions</label>
            <div className="flex flex-wrap gap-2">
              {ALL_PERMISSIONS.map(p => (
                <button key={p.value} type="button" onClick={() => togglePerm(p.value)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${form.permissions.includes(p.value) ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Connected Tools (APIs)</label>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_TOOLS.map(t => (
                <button key={t} type="button" onClick={() => toggleTool(t)}
                  className={`text-xs px-2.5 py-1 rounded-lg font-medium border transition-colors ${form.connected_tools.includes(t) ? "bg-blue-600 text-white border-blue-600" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">System Instructions *</label>
            <textarea value={form.instructions} onChange={e => set("instructions", e.target.value)} rows={5} className={inputCls} placeholder="Detailed instructions for this AI employee..." />
          </div>
        </div>

        <div className="flex gap-3 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {isEditing ? "Save Changes" : "Create AI Employee"}
          </button>
        </div>
      </div>
    </div>
  );
}