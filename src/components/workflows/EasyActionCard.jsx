import { Mail, Clock, Tag as TagIcon, GitBranch, StickyNote, Trash2, ChevronUp, ChevronDown } from "lucide-react";
import { IF_CONDITIONS, THEN_ACTIONS } from "@/lib/automationConditions";

export const ACTION_TYPES = [
  { type: "email", label: "Send an email", icon: Mail, color: "text-blue-600" },
  { type: "wait", label: "Wait some time", icon: Clock, color: "text-amber-600" },
  { type: "tag", label: "Add a tag", icon: TagIcon, color: "text-emerald-600" },
  { type: "if_then", label: "If / Then", icon: GitBranch, color: "text-purple-600" },
  { type: "internal", label: "Log an internal note", icon: StickyNote, color: "text-slate-600" },
];

const WAIT_PRESETS = [
  { hours: 1, label: "1 hour" }, { hours: 3, label: "3 hours" }, { hours: 12, label: "12 hours" },
  { hours: 24, label: "1 day" }, { hours: 48, label: "2 days" }, { hours: 72, label: "3 days" }, { hours: 168, label: "1 week" },
];

/**
 * A single action row in the Easy Mode wizard. Inline config per step type.
 * Produces/mutates the same step object shape the engine (runAutomation / processNurtureQueue) consumes.
 */
export default function EasyActionCard({ step, index, templates, onChange, onRemove, onMoveUp, onMoveDown, isFirst, isLast }) {
  const set = (k, v) => onChange({ ...step, [k]: v });
  const def = ACTION_TYPES.find(a => a.type === step.type);
  const Icon = def?.icon || Mail;
  const inputCls = "w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20";
  const emailTemplates = (templates || []).filter(t => t.channel !== "text");
  const cond = IF_CONDITIONS.find(c => c.key === step.condition_type);

  return (
    <div className="bg-card border border-border rounded-xl p-3">
      <div className="flex items-center gap-2 mb-2">
        <span className="w-6 h-6 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-xs font-bold flex-shrink-0">{index + 1}</span>
        <Icon className={`w-4 h-4 ${def?.color}`} />
        <span className="text-sm font-medium flex-1">{def?.label}</span>
        <button onClick={onMoveUp} disabled={isFirst} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"><ChevronUp className="w-3.5 h-3.5" /></button>
        <button onClick={onMoveDown} disabled={isLast} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-30"><ChevronDown className="w-3.5 h-3.5" /></button>
        <button onClick={onRemove} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
      </div>

      {step.type === "email" && (
        <select value={step.template_id || ""} onChange={e => {
          const tpl = emailTemplates.find(t => t.id === e.target.value);
          onChange({ ...step, template_id: e.target.value, template_name: tpl?.name || "", subject: tpl?.subject || "", body: tpl?.body || "" });
        }} className={inputCls}>
          <option value="">— Select an email template —</option>
          {emailTemplates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      )}

      {step.type === "wait" && (
        <div className="flex flex-wrap gap-1.5">
          {WAIT_PRESETS.map(p => (
            <button key={p.hours} onClick={() => onChange({ ...step, delay_hours: p.hours, delay_label: p.label })} className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${step.delay_hours === p.hours ? "bg-amber-500 text-white border-amber-500" : "border-border text-muted-foreground hover:bg-muted"}`}>{p.label}</button>
          ))}
        </div>
      )}

      {step.type === "tag" && (
        <input value={step.tag_name || ""} onChange={e => set("tag_name", e.target.value)} placeholder="Tag name (e.g. Nurtured)" className={inputCls} />
      )}

      {step.type === "if_then" && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground font-medium w-8">If</span>
            <select value={step.condition_type || ""} onChange={e => set("condition_type", e.target.value)} className={inputCls}>
              <option value="">— condition —</option>
              {IF_CONDITIONS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </div>
          {cond && cond.valueType !== "none" && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground font-medium w-8"> </span>
              {cond.valueType === "select" ? (
                <select value={step.condition_value || ""} onChange={e => set("condition_value", e.target.value)} className={inputCls}>
                  <option value="">— select —</option>
                  {(cond.options || []).map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : (
                <input type={cond.valueType === "number" ? "number" : "text"} value={step.condition_value || ""} onChange={e => set("condition_value", e.target.value)} placeholder={cond.valueType === "number" ? "0" : "value"} className={inputCls} />
              )}
            </div>
          )}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground font-medium w-8">Then</span>
            <select value={step.then_action || ""} onChange={e => onChange({ ...step, then_action: e.target.value, then_template_id: "", then_tag: "", then_wait_hours: null, then_note: "" })} className={inputCls}>
              <option value="">— action —</option>
              {THEN_ACTIONS.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
            </select>
          </div>
          {step.then_action === "send_email" && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground font-medium w-8"> </span>
              <select value={step.then_template_id || ""} onChange={e => set("then_template_id", e.target.value)} className={inputCls}>
                <option value="">— email template —</option>
                {emailTemplates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
          )}
          {step.then_action === "add_tag" && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground font-medium w-8"> </span>
              <input value={step.then_tag || ""} onChange={e => set("then_tag", e.target.value)} placeholder="Tag to add" className={inputCls} />
            </div>
          )}
          {step.then_action === "wait" && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground font-medium w-8"> </span>
              <input type="number" value={step.then_wait_hours || ""} onChange={e => set("then_wait_hours", Number(e.target.value))} placeholder="hours" className={inputCls} />
            </div>
          )}
          {step.then_action === "internal_note" && (
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground font-medium w-8"> </span>
              <input value={step.then_note || ""} onChange={e => set("then_note", e.target.value)} placeholder="Note" className={inputCls} />
            </div>
          )}
        </div>
      )}

      {step.type === "internal" && (
        <textarea value={step.note || ""} onChange={e => set("note", e.target.value)} placeholder="What should be logged?" rows={2} className={inputCls} />
      )}
    </div>
  );
}