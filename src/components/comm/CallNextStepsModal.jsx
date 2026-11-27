import { CalendarClock, CheckCircle2, Ban, X, Phone, ArrowRight } from "lucide-react";

// Shown right after a call is placed on a contact who had a scheduled call.
// The activity is already marked done by the time this opens — this is only
// the "what's next" question. Closing it (X, backdrop, Escape) keeps the
// default: the callback moves 3 business days out.
const OPTIONS = [
  { id: "tomorrow", label: "Call back tomorrow", hint: "9:00 AM", icon: CalendarClock, cls: "bg-sky-50 dark:bg-sky-950/30 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-900" },
  { id: "three_days", label: "Call back in 3 business days", hint: "default", icon: CalendarClock, cls: "bg-primary/10 text-primary border-primary/20" },
  { id: "week", label: "Call back next week", hint: "7 days", icon: CalendarClock, cls: "bg-muted text-foreground border-border" },
  { id: "done", label: "Done — no callback needed", hint: "", icon: CheckCircle2, cls: "bg-green-50 dark:bg-green-950/30 text-green-700 dark:text-green-300 border-green-200 dark:border-green-900" },
];

export default function CallNextStepsModal({ contact, completedCount = 0, onChoose }) {
  const name = contact?.name || "this contact";
  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4" onClick={() => onChoose("three_days")}>
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between p-4 border-b border-border bg-green-50 dark:bg-green-950/20">
          <div className="min-w-0">
            <h2 className="font-syne font-bold text-base flex items-center gap-2">
              <Phone className="w-4 h-4 text-green-600" /> Call logged with {name}
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              {completedCount > 0
                ? `${completedCount} scheduled call activit${completedCount === 1 ? "y" : "ies"} marked done automatically.`
                : "Call recorded on the contact."}
            </p>
          </div>
          <button onClick={() => onChoose("three_days")} className="text-muted-foreground hover:text-foreground flex-shrink-0" title="Close — pushes the callback 3 business days out">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">What's next?</p>
          {OPTIONS.map(o => {
            const Icon = o.icon;
            return (
              <button key={o.id} onClick={() => onChoose(o.id)}
                className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-colors hover:brightness-95 ${o.cls}`}>
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1 text-left truncate">{o.label}</span>
                {o.hint && <span className="text-[10px] uppercase tracking-wide opacity-70 flex-shrink-0">{o.hint}</span>}
              </button>
            );
          })}

          <div className="pt-2 border-t border-border grid grid-cols-2 gap-2">
            <button onClick={() => onChoose("not_interested")}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
              <Ban className="w-3.5 h-3.5" /> Not interested
            </button>
            <button onClick={() => onChoose("not_good_fit")}
              className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive">
              <X className="w-3.5 h-3.5" /> Not a good fit
            </button>
          </div>
          <p className="text-[10px] text-muted-foreground text-center flex items-center justify-center gap-1">
            <ArrowRight className="w-3 h-3" /> Closing this without choosing calls them back in 3 business days.
          </p>
        </div>
      </div>
    </div>
  );
}