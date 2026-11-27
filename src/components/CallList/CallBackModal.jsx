import { useState } from "react";
import { PhoneCall, X, CalendarClock } from "lucide-react";
import { getTimeOfDay } from "@/lib/callMetrics";

/**
 * Quick "Call Back" action — picks a date + time to schedule a callback
 * activity. If the contact has no pipeline opportunity, it auto-adds them
 * to the "Qualified" phase; if they're already in a pipeline, their phase
 * is left untouched.
 *
 * Not a metrics button — just a fast scheduler.
 */
export default function CallBackModal({ contactName, onConfirm, onClose }) {
  const now = new Date();
  // default: tomorrow 9:00am
  const def = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  def.setHours(9, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, "0");
  const defDate = `${def.getFullYear()}-${pad(def.getMonth() + 1)}-${pad(def.getDate())}`;
  const defTime = `${pad(def.getHours())}:${pad(def.getMinutes())}`;

  const [date, setDate] = useState(defDate);
  const [time, setTime] = useState(defTime);
  const [note, setNote] = useState("");

  const submit = () => {
    if (!date || !time) return;
    const datetime = new Date(`${date}T${time}`);
    onConfirm({
      datetime: datetime.toISOString(),
      note: note.trim(),
      time_of_day: getTimeOfDay(datetime),
    });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[65] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-sm w-full border border-border overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-border bg-gradient-to-r from-primary/10 to-transparent">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center"><CalendarClock className="w-4 h-4" /></div>
            <div>
              <h3 className="font-syne font-bold text-base">Schedule Call Back</h3>
              <p className="text-xs text-muted-foreground truncate">{contactName}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Date</label>
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Time</label>
              <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Note (optional)</label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Reason for call back..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none" />
          </div>
          <div className="bg-primary/5 border border-primary/15 rounded-lg px-3 py-2 text-[11px] text-muted-foreground">
            If this contact isn't in a pipeline yet, they'll be added to <span className="font-semibold text-primary">Qualified</span>. If already in a pipeline, their stage stays as-is.
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} className="flex-1 px-3 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted">Cancel</button>
            <button onClick={submit} disabled={!date || !time} className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-primary text-white rounded-xl text-sm font-bold hover:bg-primary/90 disabled:opacity-50">
              <PhoneCall className="w-4 h-4" /> Schedule
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}