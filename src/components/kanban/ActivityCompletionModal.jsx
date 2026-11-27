import { useState } from "react";
import { X, CheckCircle2, RotateCcw, UserX, Calendar, Phone, Mail, ListTodo, Loader2, Ban, CalendarPlus, TrendingUp, TrendingDown } from "lucide-react";

const OUTCOME_OPTIONS = [
  { value: "completed", label: "Completed", icon: CheckCircle2, color: "text-green-600", ring: "ring-green-500/30", bg: "bg-green-50 dark:bg-green-950/20", border: "border-green-500", rebook: false },
  { value: "no_show", label: "No-Show", icon: UserX, color: "text-red-600", ring: "ring-red-500/30", bg: "bg-red-50 dark:bg-red-950/20", border: "border-red-500", rebook: true },
  { value: "rescheduled", label: "Rescheduled", icon: RotateCcw, color: "text-blue-600", ring: "ring-blue-500/30", bg: "bg-blue-50 dark:bg-blue-950/20", border: "border-blue-500", rebook: true },
  { value: "second_meeting", label: "Booked 2nd Meeting", icon: CalendarPlus, color: "text-purple-600", ring: "ring-purple-500/30", bg: "bg-purple-50 dark:bg-purple-950/20", border: "border-purple-500", rebook: true },
  { value: "won", label: "Won", icon: TrendingUp, color: "text-green-600", ring: "ring-green-500/30", bg: "bg-green-50 dark:bg-green-950/20", border: "border-green-500", rebook: false },
  { value: "lost", label: "Lost", icon: TrendingDown, color: "text-red-600", ring: "ring-red-500/30", bg: "bg-red-50 dark:bg-red-950/20", border: "border-red-500", rebook: false },
];

const TYPE_META = {
  meeting: { label: "Meeting", icon: Calendar, color: "text-green-600" },
  call: { label: "Call", icon: Phone, color: "text-blue-600" },
  email: { label: "Email", icon: Mail, color: "text-cyan-600" },
  task: { label: "Tasks", icon: ListTodo, color: "text-yellow-600" },
};

function getActivityDate(activity) {
  if (activity._type === "meeting") return activity.date;
  return activity.due_date;
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  const datePart = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const hasTime = d.getHours() !== 0 || d.getMinutes() !== 0;
  return hasTime ? `${datePart} at ${d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}` : datePart;
}

export default function ActivityCompletionModal({ activity, contactId, contactName, onComplete, onClose }) {
  const [outcome, setOutcome] = useState("completed");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const typeMeta = TYPE_META[activity._type] || TYPE_META.task;
  const TypeIcon = typeMeta.icon;
  const dateStr = formatDate(getActivityDate(activity));
  const selectedOption = OUTCOME_OPTIONS.find(o => o.value === outcome);
  const isRebook = selectedOption?.rebook;

  const handleComplete = async (rebook) => {
    setSaving(true);
    try {
      await onComplete(outcome, notes, rebook);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-muted">
              <TypeIcon className={`w-5 h-5 ${typeMeta.color}`} />
            </div>
            <div>
              <h3 className="font-syne font-bold text-sm">{typeMeta.label} Outcome</h3>
              {dateStr && <p className="text-xs text-muted-foreground">{dateStr}</p>}
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="px-3 py-2 bg-muted/50 rounded-lg">
            <p className="text-sm font-medium">{activity.title || activity.subject || activity.name || typeMeta.label}</p>
            {(activity.description || activity.followup_notes) && (
              <p className="text-xs text-muted-foreground mt-0.5 whitespace-pre-wrap break-words">{activity.description || activity.followup_notes}</p>
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-2">Outcome</label>
            <div className="grid grid-cols-2 gap-2">
              {OUTCOME_OPTIONS.map(opt => {
                const OptIcon = opt.icon;
                const selected = outcome === opt.value;
                return (
                  <button
                    key={opt.value}
                    onClick={() => setOutcome(opt.value)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border-2 transition-all ${selected ? `${opt.bg} ${opt.border} ${opt.color} ring-2 ${opt.ring}` : "border-border text-muted-foreground hover:bg-muted"}`}
                  >
                    <OptIcon className="w-4 h-4 flex-shrink-0" />
                    <span className="text-xs font-medium">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Notes</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={3}
              placeholder="Add notes about this activity..."
              className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
            />
          </div>
        </div>

        <div className="flex gap-2 p-4 border-t border-border bg-muted/30">
          <button onClick={() => handleComplete(false)} disabled={saving}
            className="flex-1 px-3 py-2.5 bg-red-600/10 text-red-600 rounded-xl text-sm font-medium hover:bg-red-600/20 disabled:opacity-50 flex items-center justify-center gap-1.5">
            <Ban className="w-4 h-4" /> Cancel Activity
          </button>
          {isRebook ? (
            <>
              <button onClick={() => handleComplete(false)} disabled={saving}
                className="flex-1 px-3 py-2.5 bg-muted border border-border text-foreground rounded-xl text-sm font-medium hover:bg-muted/80 disabled:opacity-50 flex items-center justify-center gap-1.5">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Close
              </button>
              <button onClick={() => handleComplete(true)} disabled={saving}
                className="flex-1 px-3 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarPlus className="w-4 h-4" />} Rebook & Close
              </button>
            </>
          ) : (
            <button onClick={() => handleComplete(false)} disabled={saving}
              className="flex-1 px-3 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />} Done
            </button>
          )}
        </div>
      </div>
    </div>
  );
}