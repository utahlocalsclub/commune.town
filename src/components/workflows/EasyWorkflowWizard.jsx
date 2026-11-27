import { useState } from "react";
import { ChevronLeft, Plus, Check, Zap, Mail, GitBranch, StickyNote, Sparkles, AlertTriangle, Wand2 } from "lucide-react";
import EasyActionCard, { ACTION_TYPES } from "./EasyActionCard";
import { IF_CONDITIONS } from "@/lib/automationConditions";

const TRIGGERS = [
  { value: "new_contact", label: "A new contact is added", desc: "Starts the moment someone new lands in your CRM.", icon: Plus, category: "crm" },
  { value: "pipeline_stage_change", label: "A deal moves to a new stage", desc: "Starts when a pipeline card changes columns.", icon: GitBranch, category: "crm" },
  { value: "deck_viewed", label: "Someone views a deck", desc: "Starts when a prospect opens a shared deck.", icon: Mail, category: "website" },
  { value: "form_submitted", label: "A form is submitted", desc: "Starts when a Google Form response comes in.", icon: StickyNote, category: "crm" },
  { value: "manual", label: "Only when I run it", desc: "No automatic trigger — you start it by hand.", icon: Zap, category: "custom" },
];

const TRIGGER_LABELS = {
  new_contact: "a new contact is added",
  pipeline_stage_change: "a deal moves to a new stage",
  deck_viewed: "someone views a deck",
  deck_completed: "someone finishes a deck",
  lead_captured: "a lead is captured",
  form_submitted: "a form is submitted",
  manual: "you run it manually",
  schedule: "the schedule fires",
};

const newId = () => "s" + Math.random().toString(36).slice(2, 9);

function conditionPhrase(step) {
  const c = IF_CONDITIONS.find(x => x.key === step.condition_type);
  if (!c) return "a condition is met";
  let s = c.label.toLowerCase();
  if (c.valueType !== "none" && step.condition_value) s += ` "${step.condition_value}"`;
  return s;
}
function thenPhrase(step, templates) {
  switch (step.then_action) {
    case "send_email": { const t = (templates || []).find(t => t.id === step.then_template_id); return `send "${t?.name || "an email"}"`; }
    case "add_tag": return `add the "${step.then_tag || ""}" tag`;
    case "wait": return `wait ${step.then_wait_hours || ""} hours`;
    case "skip_rest": return "stop the rest of this workflow";
    case "internal_note": return "log a note";
    default: return "do something";
  }
}
function stepPhrase(st, templates) {
  if (st.type === "email") { const t = (templates || []).find(t => t.id === st.template_id); return `send "${st.template_name || t?.name || "an email"}"`; }
  if (st.type === "wait") return `wait ${st.delay_label || (st.delay_hours + " hours")}`;
  if (st.type === "tag") return `add the "${st.tag_name || ""}" tag`;
  if (st.type === "if_then") return `if ${conditionPhrase(st)}, then ${thenPhrase(st, templates)}`;
  if (st.type === "internal") return "log an internal note";
  return st.type;
}
function summarize(trigger, steps, templates) {
  const t = TRIGGER_LABELS[trigger] || "it triggers";
  if (!steps.length) return `When ${t}, (no actions yet).`;
  return `When ${t}, ` + steps.map(s => stepPhrase(s, templates)).join(", then ") + ".";
}
function validate(steps) {
  const errs = [];
  steps.forEach((st, i) => {
    const n = i + 1;
    if (st.type === "email" && !st.template_id) errs.push(`Step ${n} (Send email): no template selected`);
    if (st.type === "wait" && !st.delay_hours) errs.push(`Step ${n} (Wait): no duration set`);
    if (st.type === "tag" && !st.tag_name?.trim()) errs.push(`Step ${n} (Add tag): no tag name`);
    if (st.type === "if_then") {
      if (!st.condition_type) errs.push(`Step ${n} (If/Then): no condition set`);
      if (st.then_action === "send_email" && !st.then_template_id) errs.push(`Step ${n} (If/Then): no email template for the "then" action`);
      if (st.then_action === "add_tag" && !st.then_tag?.trim()) errs.push(`Step ${n} (If/Then): no tag for the "then" action`);
    }
  });
  return errs;
}

/**
 * Easy Mode guided wizard. Builds the same Automation draft shape handleSave persists,
 * so the existing save / approve / activate / execution pipeline is reused unchanged.
 */
export default function EasyWorkflowWizard({ templates, onSave, onBack, onAdvanced }) {
  const [phase, setPhase] = useState(0);
  const [trigger, setTrigger] = useState("");
  const [steps, setSteps] = useState([]);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const addStep = (type) => {
    const base = { id: newId(), type };
    if (type === "email") Object.assign(base, { template_id: "", template_name: "", subject: "", body: "" });
    if (type === "wait") Object.assign(base, { delay_hours: 24, delay_label: "1 day" });
    if (type === "tag") Object.assign(base, { tag_name: "" });
    if (type === "if_then") Object.assign(base, { condition_type: "", condition_value: "", then_action: "", then_template_id: "", then_tag: "", then_wait_hours: null, then_note: "" });
    if (type === "internal") Object.assign(base, { note: "" });
    setSteps(s => [...s, base]);
    setAddOpen(false);
  };
  const updateStep = (i, updated) => setSteps(s => s.map((st, idx) => idx === i ? updated : st));
  const removeStep = (i) => setSteps(s => s.filter((_, idx) => idx !== i));
  const move = (i, dir) => setSteps(s => { const arr = [...s]; const j = i + dir; if (j < 0 || j >= arr.length) return arr; [arr[i], arr[j]] = [arr[j], arr[i]]; return arr; });

  const errs = validate(steps);
  const canCreate = trigger && name.trim() && steps.length > 0 && errs.length === 0;

  const handleCreate = async () => {
    if (!canCreate) return;
    setSaving(true);
    const t = TRIGGERS.find(x => x.value === trigger);
    try {
      await onSave({
        name: name.trim(),
        trigger,
        category: t?.category || "custom",
        status: "paused",
        review_status: "pending",
        steps,
      });
    } finally { setSaving(false); }
  };

  const PHASES = ["Start when", "Then do this", "Name & review"];

  return (
    <div className="min-h-screen bg-muted/30 p-4 md:p-8">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6"><ChevronLeft className="w-4 h-4" /> Back to Workflows</button>

      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-2 mb-1">
          <div className="w-10 h-10 rounded-xl bg-emerald-500 text-white flex items-center justify-center"><Zap className="w-5 h-5" /></div>
          <div><h1 className="text-lg font-bold">Easy Mode</h1><p className="text-xs text-muted-foreground">Build a workflow step by step in plain language.</p></div>
        </div>

        <div className="flex items-center gap-2 my-5">
          {PHASES.map((p, i) => (
            <div key={p} className="flex items-center gap-2 flex-1">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${phase >= i ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground"}`}>{phase > i ? <Check className="w-3.5 h-3.5" /> : i + 1}</div>
              <span className={`text-xs font-medium ${phase >= i ? "text-foreground" : "text-muted-foreground"}`}>{p}</span>
              {i < PHASES.length - 1 && <div className={`flex-1 h-0.5 rounded ${phase > i ? "bg-emerald-500" : "bg-border"}`} />}
            </div>
          ))}
        </div>

        {phase === 0 && (
          <div className="space-y-2">
            {TRIGGERS.map(t => { const Icon = t.icon; return (
              <button key={t.value} onClick={() => setTrigger(t.value)} className={`w-full flex items-center gap-3 p-3 rounded-xl border text-left transition-colors ${trigger === t.value ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30" : "border-border bg-card hover:border-emerald-300"}`}>
                <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 flex items-center justify-center flex-shrink-0"><Icon className="w-4 h-4" /></div>
                <div className="flex-1 min-w-0"><p className="text-sm font-medium">{t.label}</p><p className="text-xs text-muted-foreground">{t.desc}</p></div>
                {trigger === t.value && <Check className="w-4 h-4 text-emerald-600 flex-shrink-0" />}
              </button>
            ); })}
            <div className="flex items-center justify-between pt-3">
              <button onClick={() => onAdvanced({ trigger, name, steps })} className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1"><Wand2 className="w-3.5 h-3.5" /> Need a schedule or more options? Use Advanced</button>
              <button onClick={() => setPhase(1)} disabled={!trigger} className="px-4 py-2 bg-foreground text-background rounded-lg text-sm font-medium disabled:opacity-40">Next →</button>
            </div>
          </div>
        )}

        {phase === 1 && (
          <div className="space-y-2">
            {steps.length === 0 && <p className="text-xs text-muted-foreground text-center py-6">Add your first action below. Each action runs in order.</p>}
            {steps.map((st, i) => (
              <EasyActionCard key={st.id} step={st} index={i} templates={templates} onChange={u => updateStep(i, u)} onRemove={() => removeStep(i)} onMoveUp={() => move(i, -1)} onMoveDown={() => move(i, 1)} isFirst={i === 0} isLast={i === steps.length - 1} />
            ))}
            {addOpen ? (
              <div className="flex flex-wrap gap-1.5 p-3 bg-card border border-border rounded-xl">
                {ACTION_TYPES.map(a => { const Icon = a.icon; return (
                  <button key={a.type} onClick={() => addStep(a.type)} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border hover:border-primary/40 hover:bg-primary/5 text-xs font-medium"><Icon className="w-3.5 h-3.5" /> {a.label}</button>
                ); })}
                <button onClick={() => setAddOpen(false)} className="px-2 py-1.5 text-muted-foreground text-xs">Cancel</button>
              </div>
            ) : (
              <button onClick={() => setAddOpen(true)} className="w-full flex items-center justify-center gap-1.5 p-2.5 border-2 border-dashed border-border rounded-xl text-sm text-muted-foreground hover:border-emerald-400 hover:text-emerald-600"><Plus className="w-4 h-4" /> Add an action</button>
            )}
            <div className="flex items-center justify-between pt-3">
              <button onClick={() => setPhase(0)} className="text-sm text-muted-foreground hover:text-foreground">← Back</button>
              <button onClick={() => setPhase(2)} disabled={steps.length === 0} className="px-4 py-2 bg-foreground text-background rounded-lg text-sm font-medium disabled:opacity-40">Next →</button>
            </div>
          </div>
        )}

        {phase === 2 && (
          <div className="space-y-4">
            <div className="bg-card border border-border rounded-xl p-4">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Workflow name</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. New Contact Welcome Sequence" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4">
              <div className="flex items-center gap-1.5 mb-2"><Sparkles className="w-4 h-4 text-emerald-600" /><p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">Plain-language summary</p></div>
              <p className="text-sm leading-relaxed">{summarize(trigger, steps, templates)}</p>
              <p className="text-xs text-muted-foreground mt-2">It saves <span className="font-medium">paused</span> and <span className="font-medium">pending review</span>. An admin approves it, then you turn it on.</p>
            </div>
            {errs.length > 0 && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-4">
                <div className="flex items-center gap-1.5 mb-1.5"><AlertTriangle className="w-4 h-4 text-amber-600" /><p className="text-xs font-semibold text-amber-700 uppercase tracking-wide">Fix before creating</p></div>
                <ul className="space-y-1">{errs.map((e, i) => <li key={i} className="text-xs text-amber-700 dark:text-amber-400 flex items-start gap-1.5"><span className="mt-0.5">⚠</span> {e}</li>)}</ul>
              </div>
            )}
            <div className="flex items-center justify-between">
              <button onClick={() => setPhase(1)} className="text-sm text-muted-foreground hover:text-foreground">← Back</button>
              <button onClick={handleCreate} disabled={!canCreate || saving} className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-40 flex items-center gap-1.5">{saving ? "Creating..." : <><Check className="w-4 h-4" /> Create workflow</>}</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}