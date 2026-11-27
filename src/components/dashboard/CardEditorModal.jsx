import { useState } from "react";
import { X, Plus, Trash2, Save, Sparkles, Loader2, GripVertical } from "lucide-react";

const ENTITIES = [
  { name: "Contact", label: "Contacts", fields: ["name", "email", "phone", "company", "pipeline_phase", "priority", "source", "tags", "call_count", "city", "state", "created_date", "last_activity", "star_rating"] },
  { name: "Activity", label: "Activities", fields: ["subject", "type", "status", "channel", "contact_name", "due_date", "created_date", "outcome"] },
  { name: "TodoItem", label: "To-Do Items", fields: ["title", "status", "priority", "due_date", "contact_name", "created_date"] },
  { name: "CalendarEvent", label: "Calendar Events", fields: ["title", "type", "date", "time", "status", "contact_name", "location", "priority"] },
  { name: "Opportunity", label: "Opportunities", fields: ["name", "expected_value", "status", "pipeline_stage", "contact_name", "created_date", "updated_date"] },
  { name: "Deck", label: "Decks", fields: ["title", "total_views", "status", "created_date"] },
  { name: "EmailTriage", label: "Email Triage", fields: ["subject", "from_email", "from_name", "category", "urgency", "is_important", "handled", "received_at"] },
  { name: "Automation", label: "Automations", fields: ["name", "trigger", "status", "category", "enrolled_count", "completed_count"] },
  { name: "Account", label: "Accounts", fields: ["name", "industry", "website", "created_date"] },
];

const ICON_OPTIONS = ["Users", "DollarSign", "CheckCircle", "Calendar", "Phone", "Mail", "Eye", "Zap", "Presentation", "TrendingUp", "Activity", "Target", "Star", "AlertCircle", "Clock", "Sparkles"];
const COLOR_OPTIONS = [
  { color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/30" },
  { color: "text-green-500", bg: "bg-green-50 dark:bg-green-950/30" },
  { color: "text-purple-500", bg: "bg-purple-50 dark:bg-purple-950/30" },
  { color: "text-orange-500", bg: "bg-orange-50 dark:bg-orange-950/30" },
  { color: "text-teal-500", bg: "bg-teal-50 dark:bg-teal-950/30" },
  { color: "text-pink-500", bg: "bg-pink-50 dark:bg-pink-950/30" },
  { color: "text-yellow-500", bg: "bg-yellow-50 dark:bg-yellow-950/30" },
  { color: "text-indigo-500", bg: "bg-indigo-50 dark:bg-indigo-950/30" },
  { color: "text-red-500", bg: "bg-red-50 dark:bg-red-950/30" },
  { color: "text-cyan-500", bg: "bg-cyan-50 dark:bg-cyan-950/30" },
];

const EMOJI_OPTIONS = ["📊", "👥", "📅", "🎯", "📞", "⚡", "📈", "✅", "🔧", "💰", "🏆", "⭐", "🔔", "📋", "🗂️", "💬", "📧", "🖥️", "🎮", "🎨", "🚀", "💡", "🔥", "⏰", "📝", "🏷️", "🔍", "📱", "🎬", "🎵"];

const APP_ROUTES = [
  { path: "/", label: "Dashboard" },
  { path: "/crm", label: "CRM" },
  { path: "/kanban", label: "Pipeline" },
  { path: "/calendar", label: "Calendar" },
  { path: "/activities", label: "Tasks & Activities" },
  { path: "/todos", label: "To-Do List" },
  { path: "/call-list", label: "Call List" },
  { path: "/contacts", label: "Contacts" },
  { path: "/accounts", label: "Accounts" },
  { path: "/decks", label: "Decks" },
  { path: "/automations", label: "Automations" },
  { path: "/analytics", label: "Analytics" },
  { path: "/today", label: "Today" },
  { path: "/email-templates", label: "Templates" },
  { path: "/ai", label: "AI Hub" },
  { path: "/media-library", label: "Media" },
  { path: "/social", label: "Social Media" },
  { path: "/listings", label: "Listings" },
  { path: "/team", label: "Team" },
  { path: "/settings", label: "Settings" },
  { path: "/add-lead", label: "Add Lead" },
  { path: "/opportunity", label: "Opportunity Detail" },
  { path: "/planner", label: "Week Planner" },
  { path: "/profile", label: "Profile" },
];

const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";
const labelCls = "text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1";

export default function CardEditorModal({ section, onSave, onClose }) {
  const [form, setForm] = useState(() => JSON.parse(JSON.stringify(section)));
  const [saving, setSaving] = useState(false);

  const config = form.config || {};
  const setConfig = (updates) => setForm(f => ({ ...f, config: { ...(f.config || {}), ...updates } }));

  const setTitle = (title) => setForm(f => ({ ...f, title }));
  const setColSpan = (col_span) => setForm(f => ({ ...f, col_span }));
  const setRowSpan = (row_span) => setForm(f => ({ ...f, row_span }));

  const handleSave = () => {
    setSaving(true);
    onSave(form);
    setSaving(false);
  };

  const entityFields = ENTITIES.find(e => e.name === config.entity)?.fields || [];

  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h3 className="font-syne font-bold text-lg flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" /> Edit Card
          </h3>
          <button onClick={onClose} className="p-1 hover:bg-muted rounded"><X className="w-5 h-5" /></button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Title */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className={labelCls}>Card Title</label>
              <input value={form.title || ""} onChange={e => setTitle(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Type</label>
              <div className="px-3 py-2 bg-muted/40 rounded-lg text-sm capitalize">{form.type?.replace(/_/g, " ")}</div>
            </div>
          </div>

          {/* Size controls */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Width (columns)</label>
              <div className="flex gap-1">
                {[2, 4, 6, 8].map(w => (
                  <button key={w} onClick={() => setColSpan(w)} className={`flex-1 py-2 text-xs font-bold rounded-lg ${form.col_span === w ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}>{w}</button>
                ))}
              </div>
            </div>
            <div>
              <label className={labelCls}>Height (rows)</label>
              <div className="flex gap-1">
                {[1, 2, 3].map(h => (
                  <button key={h} onClick={() => setRowSpan(h)} className={`flex-1 py-2 text-xs font-bold rounded-lg ${form.row_span === h ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:bg-muted/70"}`}>{h}x</button>
                ))}
              </div>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            {form.type === "kpi_row" && <KpiEditor config={config} setConfig={setConfig} />}
            {form.type === "list" && <ListEditor config={config} setConfig={setConfig} entityFields={entityFields} />}
            {form.type === "chart" && <ChartEditor config={config} setConfig={setConfig} />}
            {form.type === "ranking" && <RankingEditor config={config} setConfig={setConfig} entityFields={entityFields} />}
            {form.type === "quick_links" && <QuickLinksEditor config={config} setConfig={setConfig} />}
            {form.type === "ai_briefing" && <AiBriefingEditor config={config} setConfig={setConfig} />}
            {form.type === "custom" && <CustomEditor config={config} setConfig={setConfig} />}
          </div>
        </div>

        {/* Footer */}
        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-border rounded-xl text-sm hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save Changes
          </button>
        </div>
      </div>
    </div>
  );
}

/* --- Entity selector --- */
function EntitySelector({ value, onChange }) {
  return (
    <div>
      <label className={labelCls}>Data Source (Entity)</label>
      <select value={value || ""} onChange={e => onChange(e.target.value)} className={inputCls}>
        <option value="">— Select —</option>
        {ENTITIES.map(e => <option key={e.name} value={e.name}>{e.label}</option>)}
      </select>
    </div>
  );
}

/* --- Query editor (simple key=value) --- */
function QueryEditor({ query, onChange }) {
  const entries = Object.entries(query || {});
  const [key, setKey] = useState("");
  const [val, setVal] = useState("");

  const add = () => {
    if (!key.trim()) return;
    let parsedVal = val;
    try { parsedVal = JSON.parse(val); } catch {}
    onChange({ ...(query || {}), [key.trim()]: parsedVal });
    setKey(""); setVal("");
  };
  const remove = (k) => {
    const next = { ...(query || {}) };
    delete next[k];
    onChange(next);
  };

  return (
    <div>
      <label className={labelCls}>Filter (query)</label>
      <div className="space-y-1.5 mb-2">
        {entries.map(([k, v]) => (
          <div key={k} className="flex items-center gap-2">
            <span className="text-xs font-mono bg-muted px-2 py-1 rounded flex-1 truncate">{k}: {typeof v === "string" ? v : JSON.stringify(v)}</span>
            <button onClick={() => remove(k)} className="text-destructive hover:bg-destructive/10 p-1 rounded"><Trash2 className="w-3 h-3" /></button>
          </div>
        ))}
        {entries.length === 0 && <p className="text-xs text-muted-foreground">No filters — shows all records</p>}
      </div>
      <div className="flex gap-1">
        <input value={key} onChange={e => setKey(e.target.value)} placeholder="field" className={inputCls + " flex-1"} />
        <input value={val} onChange={e => setVal(e.target.value)} placeholder='value (e.g. "pending" or {"$ne": "completed"})' className={inputCls + " flex-1"} onKeyDown={e => e.key === "Enter" && add()} />
        <button onClick={add} className="px-2 bg-primary text-white rounded-lg text-xs"><Plus className="w-3 h-3" /></button>
      </div>
    </div>
  );
}

/* --- KPI Row Editor --- */
function KpiEditor({ config, setConfig }) {
  const stats = config.stats || [];

  const updateStat = (i, field, value) => {
    const next = [...stats];
    next[i] = { ...next[i], [field]: value };
    setConfig({ stats: next });
  };
  const addStat = () => {
    setConfig({ stats: [...stats, { label: "New Stat", entity: "Contact", query: {}, aggregation: "count", icon: "Users", color: "text-blue-500", bg: "bg-blue-50 dark:bg-blue-950/30", link: "" }] });
  };
  const removeStat = (i) => {
    setConfig({ stats: stats.filter((_, idx) => idx !== i) });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className={labelCls + " mb-0"}>KPI Stats ({stats.length})</label>
        <button onClick={addStat} className="flex items-center gap-1 px-2 py-1 bg-primary text-white rounded-lg text-xs"><Plus className="w-3 h-3" /> Add Stat</button>
      </div>
      {stats.map((stat, i) => {
        const fields = ENTITIES.find(e => e.name === stat.entity)?.fields || [];
        return (
          <div key={i} className="p-3 rounded-xl border border-border space-y-2 bg-muted/20">
            <div className="flex items-center gap-2">
              <input value={stat.label || ""} onChange={e => updateStat(i, "label", e.target.value)} placeholder="Label" className={inputCls + " flex-1"} />
              <button onClick={() => removeStat(i)} className="text-destructive hover:bg-destructive/10 p-2 rounded-lg"><Trash2 className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-muted-foreground uppercase">Entity</label>
                <select value={stat.entity || ""} onChange={e => updateStat(i, "entity", e.target.value)} className={inputCls}>
                  {ENTITIES.map(e => <option key={e.name} value={e.name}>{e.label}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground uppercase">Aggregation</label>
                <select value={stat.aggregation || "count"} onChange={e => updateStat(i, "aggregation", e.target.value)} className={inputCls}>
                  <option value="count">Count</option>
                  <option value="sum">Sum</option>
                </select>
              </div>
            </div>
            {stat.aggregation === "sum" && (
              <div>
                <label className="text-[10px] text-muted-foreground uppercase">Sum Field</label>
                <select value={stat.field || ""} onChange={e => updateStat(i, "field", e.target.value)} className={inputCls}>
                  <option value="">— Select field —</option>
                  {fields.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
            )}
            <QueryEditor query={stat.query || {}} onChange={q => updateStat(i, "query", q)} />
            <div>
              <label className="text-[10px] text-muted-foreground uppercase">Link (clicking the stat navigates here)</label>
              <select value={stat.link || ""} onChange={e => updateStat(i, "link", e.target.value)} className={inputCls}>
                <option value="">No link</option>
                {APP_ROUTES.map(r => <option key={r.path} value={r.path}>{r.label}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-muted-foreground uppercase">Icon</label>
                <select value={stat.icon || "Users"} onChange={e => updateStat(i, "icon", e.target.value)} className={inputCls}>
                  {ICON_OPTIONS.map(ic => <option key={ic} value={ic}>{ic}</option>)}
                </select>
              </div>
              <div>
                <label className="text-[10px] text-muted-foreground uppercase">Color</label>
                <select value={stat.color || "text-blue-500"} onChange={e => {
                  const c = COLOR_OPTIONS.find(co => co.color === e.target.value);
                  updateStat(i, "color", e.target.value);
                  if (c) updateStat(i, "bg", c.bg);
                }} className={inputCls}>
                  {COLOR_OPTIONS.map(c => <option key={c.color} value={c.color}>{c.color.replace("text-", "")}</option>)}
                </select>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* --- List Editor --- */
function ListEditor({ config, setConfig, entityFields }) {
  const displayFields = config.displayFields || [];
  const toggleField = (field) => {
    const next = displayFields.includes(field) ? displayFields.filter(f => f !== field) : [...displayFields, field];
    setConfig({ displayFields: next });
  };

  return (
    <div className="space-y-3">
      <EntitySelector value={config.entity} onChange={v => setConfig({ entity: v })} />
      <QueryEditor query={config.query} onChange={q => setConfig({ query: q })} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Sort</label>
          <input value={config.sort || ""} onChange={e => setConfig({ sort: e.target.value })} placeholder="-created_date" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Limit</label>
          <input type="number" value={config.limit || 10} onChange={e => setConfig({ limit: +e.target.value })} className={inputCls} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Fields to Display (click to toggle)</label>
        <div className="flex flex-wrap gap-1.5">
          {entityFields.map(f => (
            <button key={f} onClick={() => toggleField(f)} className={`px-2 py-1 text-xs rounded-lg border ${displayFields.includes(f) ? "bg-primary text-white border-primary" : "border-border hover:bg-muted"}`}>{f}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Secondary Field (subtitle)</label>
          <select value={config.secondaryField || ""} onChange={e => setConfig({ secondaryField: e.target.value })} className={inputCls}>
            <option value="">None</option>
            {entityFields.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Date Field</label>
          <select value={config.dateField || ""} onChange={e => setConfig({ dateField: e.target.value })} className={inputCls}>
            <option value="">None</option>
            {entityFields.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Badge Field</label>
          <select value={config.badgeField || ""} onChange={e => setConfig({ badgeField: e.target.value })} className={inputCls}>
            <option value="">None</option>
            {entityFields.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Link Pattern</label>
          <input value={config.linkPattern || ""} onChange={e => setConfig({ linkPattern: e.target.value })} placeholder="/add-lead?id={{id}}" className={inputCls} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Header "View All" Link</label>
        <select value={config.headerLink || ""} onChange={e => setConfig({ headerLink: e.target.value })} className={inputCls}>
          <option value="">No link</option>
          {APP_ROUTES.map(r => <option key={r.path} value={r.path}>{r.label}</option>)}
        </select>
      </div>
      <label className="flex items-center gap-2 text-sm cursor-pointer">
        <input type="checkbox" checked={config.overdueHighlight || false} onChange={e => setConfig({ overdueHighlight: e.target.checked })} className="w-4 h-4" />
        Highlight overdue items
      </label>
    </div>
  );
}

/* --- Chart Editor --- */
function ChartEditor({ config, setConfig }) {
  const fields = ENTITIES.find(e => e.name === config.entity)?.fields || [];
  return (
    <div className="space-y-3">
      <EntitySelector value={config.entity} onChange={v => setConfig({ entity: v })} />
      <QueryEditor query={config.query} onChange={q => setConfig({ query: q })} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Group By</label>
          <select value={config.groupBy || ""} onChange={e => setConfig({ groupBy: e.target.value })} className={inputCls}>
            <option value="">No grouping</option>
            {fields.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Chart Type</label>
          <select value={config.chartType || "bar"} onChange={e => setConfig({ chartType: e.target.value })} className={inputCls}>
            <option value="bar">Bar</option>
            <option value="line">Line</option>
            <option value="pie">Pie</option>
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Aggregation</label>
          <select value={config.aggregation || "count"} onChange={e => setConfig({ aggregation: e.target.value })} className={inputCls}>
            <option value="count">Count</option>
            <option value="sum">Sum</option>
          </select>
        </div>
        {config.aggregation === "sum" && (
          <div>
            <label className={labelCls}>Value Field</label>
            <select value={config.valueField || ""} onChange={e => setConfig({ valueField: e.target.value })} className={inputCls}>
              <option value="">— Select —</option>
              {fields.map(f => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
        )}
      </div>
      <div>
        <label className={labelCls}>Header "View All" Link</label>
        <select value={config.headerLink || ""} onChange={e => setConfig({ headerLink: e.target.value })} className={inputCls}>
          <option value="">No link</option>
          {APP_ROUTES.map(r => <option key={r.path} value={r.path}>{r.label}</option>)}
        </select>
      </div>
    </div>
  );
}

/* --- Ranking Editor --- */
function RankingEditor({ config, setConfig, entityFields }) {
  return (
    <div className="space-y-3">
      <EntitySelector value={config.entity} onChange={v => setConfig({ entity: v })} />
      <QueryEditor query={config.query} onChange={q => setConfig({ query: q })} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Sort</label>
          <input value={config.sort || ""} onChange={e => setConfig({ sort: e.target.value })} placeholder="-expected_value" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Limit</label>
          <input type="number" value={config.limit || 5} onChange={e => setConfig({ limit: +e.target.value })} className={inputCls} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Display Fields</label>
        <div className="flex flex-wrap gap-1.5">
          {entityFields.map(f => (
            <button key={f} onClick={() => {
              const next = (config.displayFields || []).includes(f) ? (config.displayFields || []).filter(x => x !== f) : [...(config.displayFields || []), f];
              setConfig({ displayFields: next });
            }} className={`px-2 py-1 text-xs rounded-lg border ${(config.displayFields || []).includes(f) ? "bg-primary text-white border-primary" : "border-border hover:bg-muted"}`}>{f}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Subtitle Field</label>
          <select value={config.subtitleField || ""} onChange={e => setConfig({ subtitleField: e.target.value })} className={inputCls}>
            <option value="">None</option>
            {entityFields.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
        <div>
          <label className={labelCls}>Score Field</label>
          <select value={config.scoreField || ""} onChange={e => setConfig({ scoreField: e.target.value })} className={inputCls}>
            <option value="">None</option>
            {entityFields.map(f => <option key={f} value={f}>{f}</option>)}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className={labelCls}>Score Format</label>
          <select value={config.scoreFormat || ""} onChange={e => setConfig({ scoreFormat: e.target.value })} className={inputCls}>
            <option value="">Plain number</option>
            <option value="currency">Currency</option>
          </select>
        </div>
        <div>
          <label className={labelCls}>Link Pattern</label>
          <input value={config.linkPattern || ""} onChange={e => setConfig({ linkPattern: e.target.value })} placeholder="/opportunity?id={{id}}" className={inputCls} />
        </div>
      </div>
      <div>
        <label className={labelCls}>Header "View All" Link</label>
        <select value={config.headerLink || ""} onChange={e => setConfig({ headerLink: e.target.value })} className={inputCls}>
          <option value="">No link</option>
          {APP_ROUTES.map(r => <option key={r.path} value={r.path}>{r.label}</option>)}
        </select>
      </div>
    </div>
  );
}

/* --- Quick Links Editor --- */
function QuickLinksEditor({ config, setConfig }) {
  const links = config.links || [];
  const updateLink = (i, field, value) => {
    const next = [...links];
    next[i] = { ...next[i], [field]: value };
    setConfig({ links: next });
  };
  const addLink = () => setConfig({ links: [...links, { label: "New Link", to: "/", icon: "📊" }] });
  const removeLink = (i) => setConfig({ links: links.filter((_, idx) => idx !== i) });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className={labelCls + " mb-0"}>Links ({links.length})</label>
        <button onClick={addLink} className="flex items-center gap-1 px-2 py-1 bg-primary text-white rounded-lg text-xs"><Plus className="w-3 h-3" /> Add Link</button>
      </div>
      {links.map((link, i) => (
        <div key={i} className="p-3 rounded-xl border border-border space-y-2 bg-muted/20">
          <div className="flex items-center gap-2">
            <input value={link.label || ""} onChange={e => updateLink(i, "label", e.target.value)} placeholder="Label" className={inputCls + " flex-1"} />
            <button onClick={() => removeLink(i)} className="text-destructive hover:bg-destructive/10 p-2 rounded-lg"><Trash2 className="w-4 h-4" /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-muted-foreground uppercase">Link To</label>
              <select value={link.to || ""} onChange={e => updateLink(i, "to", e.target.value)} className={inputCls}>
                {APP_ROUTES.map(r => <option key={r.path} value={r.path}>{r.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-muted-foreground uppercase">Icon (emoji)</label>
              <select value={link.icon || ""} onChange={e => updateLink(i, "icon", e.target.value)} className={inputCls}>
                {EMOJI_OPTIONS.map(em => <option key={em} value={em}>{em}</option>)}
              </select>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* --- AI Briefing Editor --- */
function AiBriefingEditor({ config, setConfig }) {
  return (
    <div className="space-y-3">
      <div>
        <label className={labelCls}>Data Source (for AI context)</label>
        <select value={config.dataSource || ""} onChange={e => setConfig({ dataSource: e.target.value })} className={inputCls}>
          <option value="">None</option>
          {ENTITIES.map(e => <option key={e.name} value={e.name}>{e.label}</option>)}
        </select>
      </div>
      <div>
        <label className={labelCls}>Custom Content (leave empty for AI-generated)</label>
        <textarea value={config.content || ""} onChange={e => setConfig({ content: e.target.value })} rows={4} placeholder="Write your own insight, or leave empty to let AI generate one from your data..." className={inputCls + " resize-none"} />
      </div>
      <p className="text-xs text-muted-foreground">If content is empty, the AI will analyze the selected data source and generate an insight automatically each time the dashboard loads.</p>
    </div>
  );
}

/* --- Custom Editor --- */
function CustomEditor({ config, setConfig }) {
  return (
    <div className="space-y-3">
      <div>
        <label className={labelCls}>Embed URL (iframe)</label>
        <input value={config.embedUrl || ""} onChange={e => setConfig({ embedUrl: e.target.value })} placeholder="https://example.com (leave empty to use HTML below)" className={inputCls} />
      </div>
      <div>
        <label className={labelCls}>Custom HTML Content</label>
        <textarea value={config.content || ""} onChange={e => setConfig({ content: e.target.value })} rows={6} placeholder="<p>Write any HTML here...</p>" className={inputCls + " resize-none font-mono text-xs"} />
      </div>
      <p className="text-xs text-muted-foreground">If both are set, the embed URL takes priority. Use HTML for text, images, styled content, or even simple games.</p>
    </div>
  );
}