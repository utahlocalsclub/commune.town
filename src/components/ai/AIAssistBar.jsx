import { useState } from "react";
import { Sparkles, Loader2, X, ChevronUp } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import VoiceInput from "../VoiceInput";

/**
 * Build a concise context block from a contact (or contact-shaped object)
 * so the AI can personalize the message. Includes name, company, contact info,
 * industry, notes, tags, pipeline stage and the most recent activity entries.
 */
export function buildContactContext(contact) {
  if (!contact) return "";
  const parts = [];
  if (contact.name) parts.push(`Name: ${contact.name}`);
  if (contact.company) parts.push(`Company: ${contact.company}`);
  if (contact.job_position) parts.push(`Title: ${contact.job_position}`);
  if (contact.email) parts.push(`Email: ${contact.email}`);
  if (contact.phone) parts.push(`Phone: ${contact.phone}`);
  if (contact.website) parts.push(`Website: ${contact.website}`);
  const industry = contact.industries?.length ? contact.industries.join(", ") : contact.category;
  if (industry) parts.push(`Industry: ${industry}`);
  if (contact.business_description) parts.push(`About: ${String(contact.business_description).replace(/<[^>]+>/g, "").slice(0, 300)}`);
  if (contact.notes) parts.push(`Notes: ${String(contact.notes).replace(/<[^>]+>/g, "").slice(0, 500)}`);
  if (contact.tags?.length) parts.push(`Tags: ${contact.tags.join(", ")}`);
  if (contact.pipeline_phase) parts.push(`Pipeline stage: ${contact.pipeline_phase}`);
  const log = (contact.activity_log || []).filter(e => !e.removed).slice(-6)
    .map(e => `${e.type}: ${e.note || ""}`.trim()).filter(Boolean).join(" | ");
  if (log) parts.push(`Recent activity: ${log}`);
  return parts.join("\n");
}

function stripForPrompt(v) {
  return String(v || "").replace(/<[^>]+>/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * AIAssistBar — a compact "AI write/edit" control for any text field.
 *
 * Click ✨ to open a small inline panel: type or dictate (🎤) what the message
 * should say, optionally toggle "Use contact context" (pulls the contact's
 * notes, activity and details), then Generate. The result is passed to
 * `onApply`. If the field already has content, the AI edits/rewrites it;
 * otherwise it writes from scratch.
 *
 * Props:
 *   value     — current field text (used to decide write vs edit + fed to AI)
 *   onApply   — (newText) => void  — receives the generated text
 *   context   — contact/object used when "Use contact context" is on
 *   format    — "plain" | "html" (default "plain")
 *   kind      — label for the content type ("email", "text message", "note", ...)
 *   compact   — smaller button variant for tight UIs
 *   label     — custom button label
 */
export default function AIAssistBar({ value, onApply, context, format = "plain", kind, compact = false, label }) {
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState("");
  const [useContext, setUseContext] = useState(!!context);
  const [loading, setLoading] = useState(false);

  const task = kind || (format === "html" ? "email" : "message");
  const hasContext = !!context;

  const generate = async () => {
    if (!instruction.trim() || loading) return;
    setLoading(true);
    try {
      const existing = stripForPrompt(value);
      const hasExisting = existing.length > 0;
      let prompt = hasExisting
        ? `Rewrite and improve the following ${task} according to the instruction. Keep the same meaning unless the instruction says otherwise.\n\nInstruction: ${instruction.trim()}\n\nCurrent ${task}:\n${existing}`
        : `Write a ${task} based on this instruction: ${instruction.trim()}`;
      if (useContext && hasContext) {
        const ctx = buildContactContext(context);
        if (ctx) prompt += `\n\nContext about the recipient/contact:\n${ctx}`;
      }
      if (format === "html") {
        prompt += `\nReturn ONLY the ${task} content as clean HTML (use <p>, <br>, <strong>, <ul> as needed). Do NOT include <html>, <body> or a subject line. No preamble.`;
      } else {
        prompt += `\nReturn ONLY the ${task} text. No preamble, no quotes.${task === "text message" ? " Keep it short (SMS length)." : ""}`;
      }
      const res = await invokeAi({
        prompt,
        response_json_schema: { type: "object", properties: { text: { type: "string" } } },
      });
      const out = res?.text || res?.html || "";
      if (out && onApply) onApply(out);
    } catch (e) {
      console.error("AI assist error:", e);
    } finally {
      setLoading(false);
    }
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`flex items-center gap-1 ${compact ? "px-1.5 py-1 text-[10px]" : "px-2 py-1 text-xs"} rounded-lg bg-primary/10 text-primary font-medium hover:bg-primary/20 transition-colors`}
        title="AI write / edit"
      >
        <Sparkles className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
        {label || `AI ${value ? "Edit" : "Write"}`}
      </button>
    );
  }

  return (
    <div className={`rounded-lg border border-primary/30 bg-primary/5 ${compact ? "p-1.5" : "p-2"} space-y-1.5`}>
      <div className="flex items-center gap-1.5">
        <Sparkles className={`flex-shrink-0 text-primary ${compact ? "w-3 h-3" : "w-3.5 h-3.5"}`} />
        <input
          value={instruction}
          onChange={e => setInstruction(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); generate(); } }}
          placeholder={loading ? "Generating…" : `Tell the AI what the ${task} should say…`}
          disabled={loading}
          className="flex-1 min-w-0 text-xs bg-transparent focus:outline-none placeholder:text-muted-foreground"
          autoFocus
        />
        <VoiceInput onTranscript={t => setInstruction(i => (i ? i + " " : "") + t)} className="p-1" title="Dictate instruction" />
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-primary flex-shrink-0" />
        ) : (
          <button
            type="button"
            onClick={generate}
            disabled={!instruction.trim()}
            className="px-2 py-1 bg-primary text-white rounded-md text-[10px] font-medium hover:bg-primary/90 disabled:opacity-50 flex-shrink-0"
          >
            Generate
          </button>
        )}
        <button type="button" onClick={() => setOpen(false)} className="p-1 text-muted-foreground hover:text-foreground flex-shrink-0" title="Close">
          {compact ? <ChevronUp className="w-3 h-3" /> : <X className="w-3.5 h-3.5" />}
        </button>
      </div>
      {hasContext && (
        <label className="flex items-center gap-1.5 text-[10px] text-muted-foreground cursor-pointer select-none">
          <input type="checkbox" checked={useContext} onChange={e => setUseContext(e.target.checked)} className="w-3 h-3" />
          Use contact context — notes, activity, details
        </label>
      )}
    </div>
  );
}