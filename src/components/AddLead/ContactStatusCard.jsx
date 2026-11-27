import { useState, useRef, useEffect } from "react";
import { Calendar, ListTodo, Phone, PhoneOff, ChevronDown, Flag, Check } from "lucide-react";

const PRIORITIES = [
  { value: "low", label: "Low", dot: "bg-green-500", badge: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" },
  { value: "medium", label: "Medium", dot: "bg-amber-500", badge: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" },
  { value: "high", label: "High", dot: "bg-red-500", badge: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" },
  { value: "decision_maker", label: "Decision Maker", dot: "bg-purple-500", badge: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400" },
];

// Contact Status + Priority — pinned to the top right of the contact card.
// Shows the current status at a glance (priority level, pipeline phase, status
// tags, last activity) plus everything coming up: meetings, call backs, tasks.
// The priority level lives in this same box — click it to change the level.
export default function ContactStatusCard({ form, set, nextUpcoming, upcomingCount, onNextActivity, actions }) {
  const [pOpen, setPOpen] = useState(false);
  const pRef = useRef(null);

  useEffect(() => {
    const h = (e) => { if (pRef.current && !pRef.current.contains(e.target)) setPOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const tags = form.tags || [];

  const nextStep = (() => {
    // 1. Upcoming meetings/tasks take priority
    if (nextUpcoming) {
      const d = new Date(nextUpcoming.date);
      const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
      const icon = nextUpcoming.type === "meeting" ? "📅" : nextUpcoming.type === "task" ? "📋" : "📞";
      return `${icon} ${nextUpcoming.title} — ${dateStr}`;
    }
    // 2. Status tags
    if (tags.includes("Not Interested")) return "⛔ Not Interested";
    if (tags.includes("Not a Good Fit")) return "⛔ Not a Good Fit";
    if (tags.includes("Bad #")) return "📵 Bad Number";
    if (tags.includes("Comm Error")) return "⚠️ Comm Error";
    // 3. Followup date
    if (form.followup_date) return `📞 Call Back: ${new Date(form.followup_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`;
    // 4. Sequences
    const seqs = tags.filter(t => t.startsWith("sequence:"));
    if (seqs.length) return `⚡ In Sequence: ${seqs.map(s => s.replace("sequence:", "")).join(", ")}`;
    // 5. Last activity
    const log = (form.activity_log || []).filter(e => !e.removed);
    if (log.length > 0) {
      const last = log[log.length - 1];
      const dateStr = new Date(last.timestamp).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const labels = { call: "📞 Called", left_vm: "📭 Left VM", left_message: "💬 Left Msg", meeting: "📅 Meeting", email: "📧 Email", text: "💬 Text", comm_error: "⚠️ Comm Error", note: "📝 Note", todo: "📋 Task", sequence: "⚡ Sequence", tag: "🏷️ Tag", no_answer: "📵 No Answer" };
      return `${labels[last.type] || "📝"} ${last.note?.slice(0, 30)} — ${dateStr}`;
    }
    return "✨ New — no next step yet";
  })();

  const statusTags = tags.filter(t => ["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"].includes(t) || t.startsWith("sequence:"));
  const removeTag = (t) => set("tags", (form.tags || []).filter(x => x !== t));
  const UpIcon = nextUpcoming?.type === "meeting" ? Calendar : nextUpcoming?.type === "task" ? ListTodo : Phone;
  const priority = PRIORITIES.find(p => p.value === form.priority) || PRIORITIES[0];

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Contact Status</h3>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/10 text-primary font-semibold">{form.pipeline_phase || "New"}</span>
          {(form.no_answer_count || 0) > 0 && (
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1 ${form.no_answer_count >= 3 ? "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400 ring-1 ring-red-500/50" : "bg-muted text-muted-foreground"}`}
              title={`Called ${form.no_answer_count} time${form.no_answer_count === 1 ? "" : "s"} with no answer — each no-answer moves the follow-up to the next business day`}
            >
              <PhoneOff className="w-3 h-3" /> {form.no_answer_count}
            </span>
          )}
          {upcomingCount > 0 && <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400 font-semibold">{upcomingCount} upcoming</span>}
        </div>
      </div>

      {/* Priority — level shown here, click to change it */}
      <div className="relative" ref={pRef}>
        <button onClick={() => setPOpen(o => !o)} className="w-full flex items-center gap-2 px-2 py-1.5 border border-border rounded-lg bg-muted/40 hover:bg-muted text-left" title="Set priority level">
          <Flag className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
          <span className={`text-xs px-2 py-0.5 rounded-full font-semibold ${priority.badge}`}>{priority.label}</span>
          <span className="text-[10px] text-muted-foreground uppercase font-semibold ml-auto flex items-center gap-1">Priority <ChevronDown className={`w-3.5 h-3.5 transition-transform ${pOpen ? "rotate-180" : ""}`} /></span>
        </button>
        {pOpen && (
          <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-card border border-border rounded-xl shadow-xl py-1">
            {PRIORITIES.map(p => (
              <button key={p.value} onClick={() => { set("priority", p.value); setPOpen(false); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted text-left">
                <span className={`w-2 h-2 rounded-full ${p.dot}`} />
                <span className="flex-1 font-medium">{p.label}</span>
                {form.priority === p.value && <Check className="w-3 h-3 text-primary" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Next step */}
      <div className="px-2 py-1.5 bg-muted/40 border border-border rounded-lg text-xs text-foreground">{nextStep}</div>
      {nextUpcoming && (
        <button onClick={onNextActivity} className="w-full flex items-center gap-2 text-left px-2 py-1.5 border border-primary/30 bg-primary/5 rounded-lg hover:bg-primary/10 transition-colors" title="Open this activity">
          <UpIcon className="w-3.5 h-3.5 text-primary flex-shrink-0" />
          <span className="text-xs font-medium flex-1 min-w-0 truncate">{nextUpcoming.title}</span>
          <span className="text-[10px] text-muted-foreground flex-shrink-0">
            {new Date(nextUpcoming.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} {new Date(nextUpcoming.date).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
          </span>
        </button>
      )}
      {statusTags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {statusTags.map(t => (
            <span key={t} className={`text-xs px-2 py-0.5 rounded-full ${t === "Not Interested" || t === "Bad #" || t === "Comm Error" ? "bg-red-100 text-red-700" : t === "Not a Good Fit" ? "bg-gray-800 text-white" : "bg-pink-100 text-pink-700"}`}>#{t}<button onClick={() => removeTag(t)} className="hover:text-destructive ml-0.5">×</button></span>
          ))}
        </div>
      )}

      {/* Log Activity — the call/outcome buttons live at the bottom of Contact
          Status so status and the actions that change it sit together. */}
      {actions && (
        <div className="pt-2 border-t border-border space-y-1.5">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Log Activity</h3>
          <div className="flex flex-wrap gap-1.5">{actions}</div>
        </div>
      )}
    </div>
  );
}