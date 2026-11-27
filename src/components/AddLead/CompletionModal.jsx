import { useRef, useState } from "react";
import { X, CheckCircle2, CalendarPlus, ListTodo, AlertTriangle, Loader2, ChevronDown, Plus } from "lucide-react";
import VoiceInput from "../VoiceInput";
import AIAssistBar from "@/components/ai/AIAssistBar";

// Outcome / objection chips. Positive + neutral options come FIRST — most
// meetings end with "thinking about it" or a rebook, not a hard objection.
const STANDARD_OUTCOMES = [
  { value: "", label: "Done — no objection", emoji: "✅" },
  { value: "signed_up", label: "Signed up / moving forward", emoji: "🎉" },
  { value: "second_meeting", label: "Booked second meeting", emoji: "📅" },
  { value: "reschedule", label: "Reschedule / look again later", emoji: "🔄" },
  { value: "thinking", label: "Thinking about it", emoji: "🤔" },
  { value: "timing", label: "Bad timing", emoji: "⏰" },
  { value: "price", label: "Price / too expensive", emoji: "💰" },
  { value: "no_budget", label: "No budget yet", emoji: "💵" },
  { value: "competitor", label: "Went with competitor", emoji: "⚔️" },
  { value: "no_need", label: "No need / not interested", emoji: "🚫" },
  { value: "no_authority", label: "Not the decision maker", emoji: "👤" },
  { value: "no_trust", label: "Trust / credibility", emoji: "🤝" },
  { value: "product_fit", label: "Doesn't fit their needs", emoji: "🔧" },
  { value: "other", label: "Other", emoji: "📝" },
];

// Auto-pick an emoji for a custom objection from keywords in the label.
const EMOJI_KEYWORDS = [
  [/fund|money|budget|cash|financ|payment|afford|pricing/i, "💵"],
  [/meeting|meet|demo|appointment|book|second/i, "📅"],
  [/reschedul|postpone|later|wait|delay|next (month|quarter|year)/i, "🔄"],
  [/partner|spouse|wife|husband|family|team|board|boss|owner/i, "👨‍👩‍👧"],
  [/contract|paper|document|proposal|quote|bid|invoice/i, "📄"],
  [/insurance|legal|compliance|risk|permit|license/i, "🛡️"],
  [/season|holiday|summer|winter|spring|fall|christmas/i, "🍂"],
  [/think|consider|review|unsure|undecided|praying/i, "🤔"],
  [/trust|skeptic|wary|reference|refer/i, "🤝"],
  [/email|text|call|phone|reach|contact|follow.?up/i, "📱"],
  [/grow|scale|expand|hiring|staff|size|location|move/i, "📈"],
  [/competitor|another (company|option|vendor)/i, "⚔️"],
];
const autoEmoji = (label) => {
  for (const [re, emoji] of EMOJI_KEYWORDS) if (re.test(label)) return emoji;
  return "📝";
};

/**
 * Popup that appears when completing a meeting or task (the site-wide
 * ActivityDetailModal's Complete flow — the SAME box everywhere: dashboard,
 * calendar, contact card, pipeline). Captures structured outcome tracking
 * + notes, then hands the chosen action back to the parent.
 * Notes are prefilled with the item's existing notes/description so the same
 * text can be reused, and the box expands for long-form writing.
 */
export default function CompletionModal({ activity, contactId, contactName, noShow = false, onClose, onComplete }) {
  const prefill = activity?.outcome_notes || activity?.description || activity?.notes || "";
  const prefillRef = useRef(prefill);
  const [notes, setNotes] = useState(prefill);
  const [notesExpanded, setNotesExpanded] = useState(false);
  const [objectionType, setObjectionType] = useState(activity?.objection_type === "custom" ? "" : (activity?.objection_type || ""));
  const [objectionNotes, setObjectionNotes] = useState(activity?.objection_notes || "");
  const [saving, setSaving] = useState(false);
  // User-defined objection options — saved locally, reusable, deletable.
  const [customObjections, setCustomObjections] = useState(() => {
    try { return JSON.parse(localStorage.getItem("custom_objections") || "[]"); } catch { return []; }
  });
  const [addingCustom, setAddingCustom] = useState(false);
  const [customLabel, setCustomLabel] = useState("");

  const selectedCustom = customObjections.find(c => c.id === objectionType) || null;

  const persistCustom = (list) => {
    setCustomObjections(list);
    try { localStorage.setItem("custom_objections", JSON.stringify(list)); } catch {}
  };

  const addCustom = () => {
    const label = customLabel.trim();
    if (!label) return;
    const item = { id: `c_${Date.now().toString(36)}`, emoji: autoEmoji(label), label };
    persistCustom([...customObjections, item]);
    setObjectionType(item.id);
    setCustomLabel("");
    setAddingCustom(false);
  };
  const removeCustom = (id) => {
    persistCustom(customObjections.filter(c => c.id !== id));
    if (objectionType === id) setObjectionType("");
  };

  const isMeeting = activity?._entity === "CalendarEvent" || activity?._type === "meeting";

  const buildPayload = () => {
    const now = new Date().toISOString();
    const existing = activity.notes || activity.description || "";
    const trimmed = notes.trim();
    // Append to the timeline only when the user actually changed the synced
    // text — otherwise the prefill would be duplicated into the history.
    const fullNotes = trimmed && trimmed !== prefillRef.current.trim()
      ? `${existing}\n[${new Date().toLocaleString()}] ${trimmed}`.trim()
      : (trimmed || existing);
    return {
      status: "completed",
      outcome: isMeeting ? (noShow ? "no_show" : "completed") : "completed",
      outcome_notes: trimmed,
      // Custom objections keep a schema-safe value; the label rides in notes.
      objection_type: selectedCustom ? "custom" : objectionType,
      objection_notes: selectedCustom
        ? `${selectedCustom.emoji} ${selectedCustom.label}${objectionNotes.trim() ? ` — ${objectionNotes.trim()}` : ""}`
        : objectionNotes.trim(),
      notes: fullNotes,
      description: fullNotes,
      completed_date: now,
    };
  };

  const handleAction = async (action) => {
    setSaving(true);
    try {
      const payload = buildPayload();
      await onComplete(action, payload, {
        notes,
        objectionType: selectedCustom ? "custom" : objectionType,
        objectionNotes: payload.objection_notes,
      });
    } finally {
      setSaving(false);
    }
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";

  const chipCls = (active) => `px-2 py-1.5 rounded-lg text-xs font-medium border transition-colors text-left ${active ? "bg-primary/10 border-primary text-primary" : "border-border text-muted-foreground hover:bg-muted"}`;

  return (
    <div className="fixed inset-0 bg-black/60 z-[80] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border bg-gradient-to-r from-green-50 to-green-50/50 dark:from-green-950/20 dark:to-green-950/10">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-600" />
            Complete {isMeeting ? "Meeting" : "Task"}
          </h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          <div className="px-3 py-2 bg-muted/40 rounded-lg text-sm font-medium">
            {activity?.title || activity?.subject || "Untitled"} {contactName ? `· ${contactName}` : ""}
          </div>

          {/* Outcome Tracking — positive options first, custom objections addable */}
          <div className="border border-border rounded-xl p-4 space-y-3 bg-muted/20">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              <p className="text-sm font-medium">How did it go?</p>
              <span className="text-xs text-muted-foreground">(optional — helps track what's next)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STANDARD_OUTCOMES.map(o => (
                <button
                  key={o.value || "none"}
                  type="button"
                  onClick={() => setObjectionType(o.value)}
                  className={chipCls(objectionType === o.value && !selectedCustom)}
                >
                  {o.emoji} {o.label}
                </button>
              ))}
              {customObjections.map(c => (
                <span key={c.id} className={`inline-flex items-center rounded-lg border transition-colors ${objectionType === c.id ? "bg-primary/10 border-primary" : "border-border hover:bg-muted"}`}>
                  <button type="button" onClick={() => setObjectionType(c.id)} className={`px-2 py-1.5 text-xs font-medium text-left rounded-l-lg ${objectionType === c.id ? "text-primary" : "text-muted-foreground"}`}>
                    {c.emoji} {c.label}
                  </button>
                  <button type="button" onClick={() => removeCustom(c.id)} className="px-1.5 text-muted-foreground/60 hover:text-destructive" title="Delete this objection option">
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {addingCustom ? (
                <span className="inline-flex items-center gap-1 flex-wrap">
                  <input
                    autoFocus
                    value={customLabel}
                    onChange={e => setCustomLabel(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
                    placeholder="e.g. Reviewing funds with partner"
                    className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs w-52 focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  {customLabel.trim() && <span className="text-xs text-muted-foreground">{autoEmoji(customLabel.trim())}</span>}
                  <button type="button" onClick={addCustom} disabled={!customLabel.trim()} className="px-2 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50">Add</button>
                  <button type="button" onClick={() => { setAddingCustom(false); setCustomLabel(""); }} className="px-2 py-1.5 border border-border rounded-lg text-xs">Cancel</button>
                </span>
              ) : (
                <button type="button" onClick={() => setAddingCustom(true)} className="px-2 py-1.5 rounded-lg text-xs font-medium border border-dashed border-primary/50 text-primary hover:bg-primary/10 flex items-center gap-1">
                  <Plus className="w-3 h-3" /> Add objection
                </button>
              )}
            </div>
            <p className="text-[10px] text-muted-foreground">Custom objections are saved for next time. Deleting one only removes the option — past notes stay untouched.</p>
            {!!objectionType && (
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Details (optional)</label>
                <textarea
                  value={objectionNotes}
                  onChange={e => setObjectionNotes(e.target.value)}
                  placeholder={selectedCustom ? `Anything to add about "${selectedCustom.label}"?` : "What specifically was the concern? What's the next step?"}
                  rows={2}
                  className={inputCls + " resize-y"}
                />
              </div>
            )}
          </div>

          {/* Meeting/Task Notes — synced from the detail view, expandable */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{isMeeting ? "Meeting Notes" : "Task Notes"}</label>
              <button type="button" onClick={() => setNotesExpanded(v => !v)} className="text-[10px] text-primary hover:underline flex items-center gap-0.5">
                <ChevronDown className={`w-3 h-3 transition-transform ${notesExpanded ? "rotate-180" : ""}`} /> {notesExpanded ? "Collapse" : "Expand"}
              </button>
            </div>
            <div className="relative">
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder={`Describe what happened in this ${isMeeting ? "meeting" : "task"}...`}
                rows={notesExpanded ? 12 : 4}
                autoFocus
                className={inputCls + " resize-y pr-9"}
              />
              <VoiceInput onTranscript={t => setNotes(n => (n ? n + " " : "") + t)} className="absolute right-1.5 bottom-1.5 bg-card/80 rounded-lg p-1" />
            </div>
            <div className="mt-1.5">
              <AIAssistBar value={notes} onApply={t => setNotes(t)} context={activity} format="plain" kind={`meeting outcome notes for ${contactName || "this contact"}`} compact />
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-5 border-t border-border bg-muted/30">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 text-center">Complete {isMeeting ? "Meeting" : "Task"}</p>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => handleAction("close")}
              disabled={saving}
              className="flex-1 min-w-[120px] px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
              Close
            </button>
            {isMeeting && (
              <button
                onClick={() => handleAction("book_another")}
                disabled={saving}
                className="flex-1 min-w-[120px] px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 disabled:opacity-50 flex items-center justify-center gap-1.5"
              >
                <CalendarPlus className="w-4 h-4" />
                Book Another
              </button>
            )}
            <button
              onClick={() => handleAction("create_task")}
              disabled={saving}
              className="flex-1 min-w-[120px] px-4 py-2.5 bg-muted border border-border text-foreground rounded-xl text-sm font-medium hover:bg-muted/80 disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <ListTodo className="w-4 h-4" />
              Create Task
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}