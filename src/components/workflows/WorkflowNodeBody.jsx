import { useState } from "react";
import { IF_CONDITIONS, THEN_ACTIONS } from "@/lib/automationConditions";
import WorkflowEmailEditor from "@/components/workflows/WorkflowEmailEditor";
import WorkflowEmailBodyField from "@/components/workflows/WorkflowEmailBodyField";

// Inner field editor for a single workflow step (email / wait / if-then / tag / note / ai / calendar / task / ai_reply).
// Stateless — just renders inputs bound to `step` and calls onChange with the updated step.
export default function WorkflowNodeBody({ step, templates, listings, onChange, automationName }) {
  const [emailEditorOpen, setEmailEditorOpen] = useState(false);
  const [thenEmailEditorOpen, setThenEmailEditorOpen] = useState(false);
  const set = (k, v) => onChange({ ...step, [k]: v });

  return (
    <div className="p-3 space-y-2">
      {step.type === "email" && (
        <>
          <select value={step.template_id || ""} onChange={e => {
            const tpl = templates.find(t => t.id === e.target.value);
            onChange({ ...step, template_id: e.target.value, template_name: tpl?.name || "", subject: tpl?.subject || step.subject || "", body: tpl?.body || step.body || "" });
          }} className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs">
            <option value="">— Custom Email (write below) —</option>
            {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
          <input value={step.subject || ""} onChange={e => set("subject", e.target.value)} placeholder="Email subject — use {{first_name}}, {{company}} as merge tags" className="w-full min-w-0 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-primary/30" />
          <WorkflowEmailBodyField
            value={step.body}
            onChange={(html) => set("body", html)}
            onOpenEditor={() => setEmailEditorOpen(true)}
            placeholder="Write your email — use {{first_name}}, {{company}}, {{sender_name}} as merge tags."
          />
          {step.append_signature && (
            <p className="text-[10px] text-green-600 flex items-center gap-1">✓ Signature included</p>
          )}
        </>
      )}

      {step.type === "wait" && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs text-muted-foreground flex-shrink-0">Wait</span>
            <input type="number" min="1" value={step.delay_hours || 1} onChange={e => set("delay_hours", parseInt(e.target.value) || 1)} className="w-14 flex-shrink-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
            <span className="text-xs text-muted-foreground flex-shrink-0">hrs</span>
          </div>
          <input value={step.delay_label || ""} onChange={e => set("delay_label", e.target.value)} placeholder="Label (optional)" className="w-full min-w-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
        </div>
      )}

      {step.type === "if_then" && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <select value={step.condition_type || ""} onChange={e => set("condition_type", e.target.value)} className="w-full min-w-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
              <option value="">— IF condition —</option>
              {IF_CONDITIONS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
            {(() => {
              const def = IF_CONDITIONS.find(c => c.key === step.condition_type);
              if (!def || def.valueType === "none") return <span className="text-[10px] text-muted-foreground self-center">No value needed</span>;
              if (def.valueType === "select") return (
                <select value={step.condition_value || ""} onChange={e => set("condition_value", e.target.value)} className="w-full min-w-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
                  <option value="">— value —</option>
                  {def.options.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              );
              return <input type={def.valueType === "number" ? "number" : "text"} value={step.condition_value || ""} onChange={e => set("condition_value", e.target.value)} placeholder="value" className="w-full min-w-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />;
            })()}
          </div>
          <select value={step.then_action || ""} onChange={e => set("then_action", e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
            <option value="">— THEN action —</option>
            {THEN_ACTIONS.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
          </select>
          {step.then_action === "send_email" && (
            <select value={step.then_template_id || ""} onChange={e => set("then_template_id", e.target.value)} className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs">
              <option value="">— template —</option>
              {templates.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          )}
          {step.then_action === "send_custom_email" && (
            <div className="space-y-1.5 p-1.5 bg-muted/30 rounded-lg">
              <input value={step.then_subject || ""} onChange={e => set("then_subject", e.target.value)} placeholder="Email subject" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
              <WorkflowEmailBodyField
                value={step.then_body}
                onChange={(html) => set("then_body", html)}
                onOpenEditor={() => setThenEmailEditorOpen(true)}
                placeholder="Write your email"
              />
              <label className="flex items-center gap-1.5 text-[10px] cursor-pointer">
                <input type="checkbox" checked={!!step.then_append_signature} onChange={e => set("then_append_signature", e.target.checked)} className="w-3 h-3" />
                <span>Append email signature</span>
              </label>
            </div>
          )}
          {step.then_action === "add_tag" && <input value={step.then_tag || ""} onChange={e => set("then_tag", e.target.value)} placeholder="Tag to add" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />}
          {step.then_action === "wait" && (
            <div className="flex items-center gap-1.5 min-w-0"><input type="number" value={step.then_wait_hours || 1} onChange={e => set("then_wait_hours", parseInt(e.target.value) || 1)} className="w-14 flex-shrink-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs" /><span className="text-xs text-muted-foreground flex-shrink-0">hours</span></div>
          )}
          {step.then_action === "create_task" && (
            <input value={step.then_tag || ""} onChange={e => set("then_tag", e.target.value)} placeholder="Task title" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />
          )}
          {step.then_action === "schedule_meeting" && (
            <input value={step.then_tag || ""} onChange={e => set("then_tag", e.target.value)} placeholder="Meeting title" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />
          )}
          {step.then_action === "internal_note" && <input value={step.then_note || ""} onChange={e => set("then_note", e.target.value)} placeholder="Note" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />}
          {(step.then_action === "ai_reply" || step.then_action === "rank_lead") && (
            <p className="text-[10px] text-purple-600 bg-purple-50 dark:bg-purple-950/30 p-1.5 rounded">
              {step.then_action === "ai_reply" ? "AI will read the contact's last reply and draft a response for your approval in the Today/Calendar section." : "AI will analyze the contact and rank their importance as a lead."}
            </p>
          )}
          {step.then_action === "stop_workflow" && (
            <p className="text-[10px] text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-1.5 rounded">
              Workflow stops and creates an activity visible in Today and Calendar.
            </p>
          )}
        </div>
      )}

      {step.type === "tag" && <input value={step.tag_name || ""} onChange={e => set("tag_name", e.target.value)} placeholder="Tag name to add" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />}
      {step.type === "internal" && <input value={step.note || ""} onChange={e => set("note", e.target.value)} placeholder="Internal note / task" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />}
      {step.type === "review_request" && (
        <div className="space-y-1.5">
          <select value={step.listing_id || ""} onChange={e => { const l = (listings || []).find(x => x.id === e.target.value); onChange({ ...step, listing_id: e.target.value, listing_name: l?.name || "", platform: l?.platform || "google" }); }} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
            <option value="">— Select listing —</option>
            {(listings || []).map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
          </select>
          <input value={step.subject || ""} onChange={e => set("subject", e.target.value)} placeholder="Email subject" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
          <textarea value={step.body || ""} onChange={e => set("body", e.target.value)} placeholder="Message — use {{review_link}} for the link, {{name}} for the customer" rows={3} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs resize-none" />
        </div>
      )}
      {step.type === "ai" && (
        <div className="space-y-2">
          <select value={step.ai_action || "generate_email"} onChange={e => set("ai_action", e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
            <option value="generate_email">Generate & Send Email</option>
            <option value="generate_note">Generate Internal Note</option>
          </select>
          <textarea value={step.ai_prompt || ""} onChange={e => set("ai_prompt", e.target.value)} placeholder="Describe what the AI should write. E.g. 'Write a personalized follow-up email referencing their last conversation and offering a demo.'" rows={4} className="w-full min-w-0 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs resize focus:outline-none focus:ring-1 focus:ring-primary/30" />
          <p className="text-[10px] text-muted-foreground">The AI uses the contact's name, company, industry, tags, and recent activity to personalize the output. Merge tags like {`{{first_name}}`} and {`{{company}}`} are also available.</p>
        </div>
      )}
      {step.type === "calendar_event" && (
        <div className="space-y-1.5">
          <input value={step.calendar_title || ""} onChange={e => set("calendar_title", e.target.value)} placeholder="Event title (e.g. Follow-up call)" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />
          <div className="grid grid-cols-2 gap-1.5">
            <select value={step.calendar_type || "Task"} onChange={e => set("calendar_type", e.target.value)} className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
              <option value="Task">Task</option>
              <option value="Meeting">Meeting</option>
              <option value="Reminder">Reminder</option>
              <option value="Call">Call</option>
            </select>
            <div className="flex items-center gap-1 min-w-0">
              <input type="number" min="1" value={step.calendar_offset_hours || 24} onChange={e => set("calendar_offset_hours", parseInt(e.target.value) || 24)} className="w-14 flex-shrink-0 px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
              <span className="text-[10px] text-muted-foreground truncate">hrs from now</span>
            </div>
          </div>
          <textarea value={step.calendar_note || ""} onChange={e => set("calendar_note", e.target.value)} placeholder="Note for the event (optional)" rows={2} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs resize-none" />
          <p className="text-[10px] text-muted-foreground">Creates a calendar item visible in Today and Calendar. Uses the contact's name and pipeline stage.</p>
        </div>
      )}
      {step.type === "task" && (
        <div className="space-y-1.5">
          <input value={step.task_title || ""} onChange={e => set("task_title", e.target.value)} placeholder="Task title (e.g. Review lead reply)" className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />
          <div className="grid grid-cols-2 gap-1.5">
            <select value={step.task_priority || "medium"} onChange={e => set("task_priority", e.target.value)} className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <div className="flex items-center gap-1">
              <input type="number" min="1" value={step.task_due_hours || 24} onChange={e => set("task_due_hours", parseInt(e.target.value) || 24)} className="w-16 px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
              <span className="text-[10px] text-muted-foreground">hrs due</span>
            </div>
          </div>
          <textarea value={step.task_note || ""} onChange={e => set("task_note", e.target.value)} placeholder="Task note (optional)" rows={2} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs resize-none" />
          <p className="text-[10px] text-muted-foreground">Creates a task in the Today section linked to this contact.</p>
        </div>
      )}
      {step.type === "ai_reply" && (
        <div className="space-y-1.5">
          <select value={step.ai_reply_action || "both"} onChange={e => set("ai_reply_action", e.target.value)} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
            <option value="both">Draft reply + rank lead</option>
            <option value="draft_reply">Draft reply only</option>
            <option value="rank_lead">Rank lead only</option>
          </select>
          <textarea value={step.ai_reply_prompt || ""} onChange={e => set("ai_reply_prompt", e.target.value)} placeholder="Instructions for the AI. E.g. 'Read the contact's reply and draft a professional response addressing their concerns. Offer a demo if they seem interested.'" rows={3} className="w-full min-w-0 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs resize" />
          <p className="text-[10px] text-purple-600">The AI reads the contact's latest email reply, drafts a response, and creates a task in the Today/Calendar section for your manual approval. It also ranks the lead's importance (high/medium/low) based on their reply.</p>
        </div>
      )}

      {emailEditorOpen && (
        <WorkflowEmailEditor
          step={step}
          automationName={automationName}
          onChange={onChange}
          onClose={() => setEmailEditorOpen(false)}
        />
      )}
      {thenEmailEditorOpen && (
        <WorkflowEmailEditor
          step={{ ...step, subject: step.then_subject || "", body: step.then_body || "", append_signature: step.then_append_signature }}
          automationName={automationName ? `${automationName} — If/Then Email` : "If/Then Email"}
          onChange={(updated) => onChange({ ...step, then_subject: updated.subject, then_body: updated.body, then_append_signature: updated.append_signature })}
          onClose={() => setThenEmailEditorOpen(false)}
        />
      )}
    </div>
  );
}