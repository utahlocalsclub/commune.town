import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import {
  X, Sparkles, Loader2, Mail, Clock, Tag, GitBranch, FileText, Star,
  Save, Wand2, ArrowRight,
} from "lucide-react";

const STEP_ICON = { email: Mail, wait: Clock, tag: Tag, if_then: GitBranch, internal: FileText, review_request: Star, ai: Sparkles };
const STEP_COLOR = {
  email: "text-blue-600 bg-blue-50 dark:bg-blue-950/30",
  wait: "text-amber-600 bg-amber-50 dark:bg-amber-950/30",
  tag: "text-purple-600 bg-purple-50 dark:bg-purple-950/30",
  if_then: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/30",
  internal: "text-muted-foreground bg-muted",
  review_request: "text-green-600 bg-green-50 dark:bg-green-950/30",
  ai: "text-purple-600 bg-purple-50 dark:bg-purple-950/30",
};

function stepLabel(s) {
  switch (s.type) {
    case "email": return `Email — ${s.subject || s.template_name || "(no subject)"}`;
    case "wait": return `Wait ${s.delay_label || (s.delay_hours ? `${s.delay_hours}h` : "")}`.trim();
    case "tag": return `Tag — ${s.tag_name || ""}`;
    case "if_then": return `If ${s.condition || "…"} → ${s.then_action || ""}`;
    case "internal": return `Note — ${(s.note || "").slice(0, 60)}`;
    case "review_request": return `Review request — ${s.listing_name || s.platform || ""}`;
    case "ai": return `AI — ${s.ai_action === "generate_note" ? "Generate Note" : "Generate Email"} — ${(s.ai_prompt || "").slice(0, 40)}`;
    default: return s.type || "Step";
  }
}

const EXAMPLES = [
  "When a lead fills out a form, send a welcome email, wait 2 days, then follow up with a case study.",
  "After a demo, wait 1 day, send a thank-you email, then 3 days later send pricing.",
  "New contact → tag them 'New Lead' → send intro email → wait 5 days → send a check-in.",
];

export default function AIWorkflowBuilder({ onClose, onSaved }) {
  const navigate = useNavigate();
  const [description, setDescription] = useState("");
  const [generating, setGenerating] = useState(false);
  const [name, setName] = useState("");
  const [steps, setSteps] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const generate = async () => {
    if (!description.trim()) return;
    setGenerating(true);
    setError("");
    try {
      const res = await invokeAi({
        prompt: `You are a workflow designer for a sales CRM. Build an automation workflow from the user's description. Output JSON with a short workflow "name" and an ordered "steps" array.

Step types and the fields each needs:
- "email": send an email — include "subject", "body", and optionally "template_name".
- "wait": pause — include "delay_hours" (number) and "delay_label" (e.g. "2 days").
- "tag": add a tag to the contact — include "tag_name".
- "if_then": conditional branch — include "condition" (plain-English gate, e.g. "contact is in Negotiation"), "then_action" (one of: email, tag), and the matching then fields: if email then "then_template_id" optional + "then_note" describing the email, if tag then "then_tag", plus optional "then_wait_hours" and "then_note".
- "internal": an internal note for the team — include "note".
- "review_request": ask the customer for a review — include "listing_name", "platform", and "method" (email or sms).
- "ai": use AI to generate content dynamically — include "ai_action" ("generate_email" to write and send a personalized email, or "generate_note" to write an internal note about the contact) and "ai_prompt" (instructions for what the AI should write, e.g. "Write a personalized follow-up referencing their industry and offer a demo").

Give every step a unique string "id". Only include fields relevant to that step type. Keep email bodies concise and professional. Format email bodies as clean HTML: use <p> tags for each paragraph, <br> for line breaks, and <strong> for emphasis. Never put all text in a single block — always break it into readable paragraphs. Use {{first_name}}, {{contact_name}}, {{company}} as merge tags where helpful.

User description: """${description}"""

Return JSON: { "name": string, "steps": [...] }`,
        response_json_schema: {
          type: "object",
          properties: {
            name: { type: "string" },
            steps: {
              type: "array",
              items: {
                type: "object",
                additionalProperties: true,
                properties: {
                  id: { type: "string" },
                  type: { type: "string", enum: ["email", "wait", "if_then", "tag", "internal", "review_request", "ai"] },
                  subject: { type: "string" },
                  body: { type: "string" },
                  template_name: { type: "string" },
                  delay_hours: { type: "number" },
                  delay_label: { type: "string" },
                  tag_name: { type: "string" },
                  condition: { type: "string" },
                  then_action: { type: "string" },
                  then_tag: { type: "string" },
                  then_wait_hours: { type: "number" },
                  then_note: { type: "string" },
                  note: { type: "string" },
                  listing_name: { type: "string" },
                  platform: { type: "string" },
                  method: { type: "string" },
                  ai_prompt: { type: "string" },
                  ai_action: { type: "string" },
                },
                required: ["type"],
              },
            },
          },
          required: ["name", "steps"],
        },
      });
      const gen = res && typeof res === "object" ? res : null;
      if (gen?.steps?.length) {
        setName(gen.name || "AI Workflow");
        setSteps(gen.steps.map((s, i) => ({ ...s, id: s.id || `step-${i + 1}` })));
      } else {
        setError("I couldn't build a workflow from that. Add a bit more detail about what should happen and when.");
      }
    } catch (e) {
      setError(e?.message || "Generation failed. Please try again.");
    } finally {
      setGenerating(false);
    }
  };

  const updateStep = (index, updates) => {
    setSteps(prev => prev.map((s, i) => i === index ? { ...s, ...updates } : s));
  };

  const save = async () => {
    if (!steps.length) return;
    setSaving(true);
    setError("");
    try {
      // Chain steps with next_ids + assign canvas positions so the visual
      // editor shows them connected in sequence (not all hanging off the trigger).
      const chainedSteps = steps.map((s, i) => ({
        ...s,
        id: s.id || `step-${i + 1}`,
        next_ids: i < steps.length - 1 ? [steps[i + 1].id || `step-${i + 2}`] : [],
        pos: { x: 60, y: 200 + i * 170 },
      }));
      const wfName = name || "AI Workflow";
      const created = await base44.entities.Automation.create({
        name: wfName,
        trigger: "manual",
        status: "paused",
        review_status: "approved",
        category: "custom",
        steps: chainedSteps,
        enrolled_count: 0,
        completed_count: 0,
        usage_count: 0,
      });
      // Save each AI-generated email step as a template linked to this workflow
      const emailSteps = chainedSteps.filter(s => s.type === "email" && s.body);
      for (const es of emailSteps) {
        try {
          await base44.entities.EmailTemplate.create({
            name: `${wfName} — ${es.subject?.slice(0, 40) || "Email"}`,
            subject: es.subject || "",
            body: es.body,
            channel: "email",
            tags: [],
            attachments: [],
            automation_names: [wfName],
            use_count: 0,
          });
        } catch (e) { console.error("Template save error:", e); }
      }
      if (onSaved) onSaved(created);
      else navigate("/automations");
      onClose?.();
    } catch (e) {
      setError(e?.message || "Failed to save the workflow.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-border bg-gradient-to-r from-primary/10 to-purple-50 dark:to-purple-950/20">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center"><Wand2 className="w-4 h-4" /></div>
            <div>
              <h2 className="text-base font-syne font-bold">Build a Workflow with AI</h2>
              <p className="text-xs text-muted-foreground">Describe it in plain English — I'll design the steps.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"><X className="w-4 h-4" /></button>
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">What should this workflow do?</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. When a lead books a demo, wait 1 day, send a thank-you email, then 3 days later send pricing and tag them 'Proposal'."
              rows={3}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {EXAMPLES.map((ex, i) => (
                <button key={i} onClick={() => setDescription(ex)} className="text-[10px] px-2 py-1 rounded-full bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary text-left">
                  {ex.slice(0, 50)}…
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={generate}
            disabled={!description.trim() || generating}
            className="w-full px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {generating ? "Designing your workflow…" : steps.length ? "Regenerate" : "Generate Workflow"}
          </button>

          {error && <p className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</p>}

          {steps.length > 0 && (
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Workflow name</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
              </div>
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Steps ({steps.length}) — click any field to edit</p>
                <div className="space-y-2">
                  {steps.map((s, i) => {
                    const Icon = STEP_ICON[s.type] || FileText;
                    return (
                      <div key={s.id || i} className="p-2.5 bg-background border border-border rounded-lg space-y-1.5">
                        <div className="flex items-center gap-2.5">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${STEP_COLOR[s.type] || "bg-muted text-muted-foreground"}`}>
                            <Icon className="w-3.5 h-3.5" />
                          </div>
                          <span className="text-xs font-medium flex-1">{s.type === "email" ? "Email Step" : s.type === "wait" ? "Wait Step" : s.type === "tag" ? "Tag Step" : s.type === "if_then" ? "If/Then Step" : s.type === "internal" ? "Note Step" : s.type === "review_request" ? "Review Request Step" : s.type}</span>
                          {i < steps.length - 1 && <ArrowRight className="w-3 h-3 text-muted-foreground/40 flex-shrink-0 rotate-90" />}
                        </div>
                        {s.type === "email" && (
                          <>
                            <input value={s.subject || ""} onChange={e => updateStep(i, { subject: e.target.value })} placeholder="Email subject" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-primary/30" />
                            <textarea value={(s.body || "").replace(/<[^>]+>/g, "\n").replace(/\n{3,}/g, "\n\n").trim()} onChange={e => updateStep(i, { body: `<p>${e.target.value.split(/\n\n+/).map(p => p.trim()).filter(Boolean).join("</p><p>")}</p>` })} placeholder="Email body — write naturally, paragraphs are preserved" rows={4} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-primary/30 resize-y" />
                          </>
                        )}
                        {s.type === "wait" && (
                          <div className="flex items-center gap-2">
                            <input type="number" min="1" value={s.delay_hours || 1} onChange={e => updateStep(i, { delay_hours: parseInt(e.target.value) || 1 })} className="w-16 px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
                            <span className="text-xs text-muted-foreground">hours</span>
                            <input value={s.delay_label || ""} onChange={e => updateStep(i, { delay_label: e.target.value })} placeholder="Label (optional)" className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
                          </div>
                        )}
                        {s.type === "tag" && (
                          <input value={s.tag_name || ""} onChange={e => updateStep(i, { tag_name: e.target.value })} placeholder="Tag name" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
                        )}
                        {s.type === "if_then" && (
                          <>
                            <input value={s.condition || ""} onChange={e => updateStep(i, { condition: e.target.value })} placeholder="Condition (e.g. contact is in Proposal)" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
                            <input value={s.then_note || ""} onChange={e => updateStep(i, { then_note: e.target.value })} placeholder="What to do if condition is met" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
                          </>
                        )}
                        {s.type === "internal" && (
                          <textarea value={s.note || ""} onChange={e => updateStep(i, { note: e.target.value })} placeholder="Internal note" rows={2} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs resize-none" />
                        )}
                        {s.type === "review_request" && (
                          <>
                            <input value={s.listing_name || ""} onChange={e => updateStep(i, { listing_name: e.target.value })} placeholder="Business listing name" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
                            <input value={s.subject || ""} onChange={e => updateStep(i, { subject: e.target.value })} placeholder="Email subject" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
                          </>
                        )}
                        {s.type === "ai" && (
                          <>
                            <select value={s.ai_action || "generate_email"} onChange={e => updateStep(i, { ai_action: e.target.value })} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
                              <option value="generate_email">Generate & Send Email</option>
                              <option value="generate_note">Generate Internal Note</option>
                            </select>
                            <textarea value={s.ai_prompt || ""} onChange={e => updateStep(i, { ai_prompt: e.target.value })} placeholder="Describe what the AI should write..." rows={3} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs resize-none" />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {steps.length > 0 && (
          <div className="flex gap-3 p-4 border-t border-border bg-muted/30 flex-shrink-0">
            <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
            <button onClick={save} disabled={saving} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save Workflow
            </button>
          </div>
        )}
      </div>
    </div>
  );
}