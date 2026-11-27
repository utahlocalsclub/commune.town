import { useState } from "react";
import { ChevronLeft, ChevronRight, Clock } from "lucide-react";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function WorkflowCalendar({ automations }) {
  const [cursor, setCursor] = useState(new Date());
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${today.getMonth()}-${today.getDate()}`;

  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < firstDay; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  // map scheduled/last-sent workflows onto day cells
  const byDay = {};
  (automations || []).forEach(a => {
    if (!a.last_sent) return;
    const dt = new Date(a.last_sent);
    if (dt.getFullYear() === year && dt.getMonth() === month) {
      const k = dt.getDate();
      byDay[k] = (byDay[k] || 0) + 1;
    }
  });

  return (
    <div className="bg-card rounded-xl border border-border p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <button onClick={() => setCursor(new Date(year, month - 1, 1))} className="p-1.5 hover:bg-muted rounded-lg"><ChevronLeft className="w-4 h-4" /></button>
          <button onClick={() => setCursor(new Date(year, month + 1, 1))} className="p-1.5 hover:bg-muted rounded-lg"><ChevronRight className="w-4 h-4" /></button>
          <button onClick={() => setCursor(new Date())} className="px-2.5 py-1 text-xs border border-border rounded-lg hover:bg-muted">Today</button>
          <h3 className="text-sm font-semibold ml-1">{cursor.toLocaleString("default", { month: "long" })} {year}</h3>
        </div>
        <span className="text-xs text-muted-foreground flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Month</span>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {WEEKDAYS.map(w => <div key={w} className="text-[10px] font-semibold text-muted-foreground text-center pb-1">{w}</div>)}
        {cells.map((d, i) => {
          if (d === null) return <div key={i} />;
          const isToday = `${year}-${month}-${d}` === todayKey;
          const count = byDay[d] || 0;
          return (
            <div key={i} className={`aspect-square rounded-lg border text-center pt-1.5 ${isToday ? "bg-primary text-white border-primary" : "border-border hover:bg-muted/40"}`}>
              <span className="text-xs">{d}</span>
              {count > 0 && <div className={`mt-1 mx-auto w-1 h-1 rounded-full ${isToday ? "bg-white" : "bg-primary"}`} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}