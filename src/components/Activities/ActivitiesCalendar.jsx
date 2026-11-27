import { useState } from "react";
import { Phone, Mail, Users, MessageSquare, FileText, CheckCircle, ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { colorHex } from "@/lib/calendarOutcomeColors";

const TYPE_ICONS = { call: Phone, email: Mail, meeting: Users, text: MessageSquare, whatsapp: MessageSquare, note: FileText, task: CheckCircle };
const TYPE_COLORS = { call: "bg-green-100 text-green-700", email: "bg-blue-100 text-blue-700", meeting: "bg-purple-100 text-purple-700", text: "bg-cyan-100 text-cyan-700", whatsapp: "bg-emerald-100 text-emerald-700", note: "bg-gray-100 text-gray-600", task: "bg-yellow-100 text-yellow-700" };
const TYPE_DOT = { call: "bg-green-500", email: "bg-blue-500", meeting: "bg-purple-500", text: "bg-cyan-500", whatsapp: "bg-emerald-500", note: "bg-gray-400", task: "bg-yellow-500" };
const COMM_TYPES = ["email", "text", "whatsapp"];

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Bucket by the day the activity actually happened: events by their scheduled
// date, everything else by when it was logged/sent (created_date).
const dateKey = (item) => {
  if (item._kind === "event" && item._date) return item._date.slice(0, 10);
  return (item.created_date || item._date || "").slice(0, 10);
};
const timeStr = (item) => {
  const iso = item._kind === "event" ? item._date : (item.created_date || item._date);
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
};

export default function ActivitiesCalendar({ items, onOpenComm, onSelect }) {
  const today = ymd(new Date());
  const [cursor, setCursor] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [selected, setSelected] = useState(today);

  const byDay = {};
  for (const it of items) {
    const k = dateKey(it);
    if (!k) continue;
    (byDay[k] = byDay[k] || []).push(it);
  }
  for (const k in byDay) byDay[k].sort((a, b) => (timeStr(a) || "").localeCompare(timeStr(b) || ""));

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const startWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(ymd(new Date(year, month, d)));
  while (cells.length % 7 !== 0) cells.push(null);

  const dayItems = byDay[selected] || [];
  const monthLabel = cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const weekdayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-4">
      {/* Calendar grid */}
      <div className="bg-card rounded-2xl border border-border shadow-sm p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-syne font-bold text-lg">{monthLabel}</h3>
          <div className="flex items-center gap-1">
            <button onClick={() => setCursor(new Date())} className="px-2 py-1 text-xs rounded-lg border border-border hover:bg-muted">Today</button>
            <button onClick={() => setCursor(new Date(year, month - 1, 1))} className="p-1.5 rounded-lg hover:bg-muted"><ChevronLeft className="w-4 h-4" /></button>
            <button onClick={() => setCursor(new Date(year, month + 1, 1))} className="p-1.5 rounded-lg hover:bg-muted"><ChevronRight className="w-4 h-4" /></button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 mb-1">
          {weekdayLabels.map(w => <div key={w} className="text-[10px] font-semibold text-muted-foreground text-center uppercase">{w}</div>)}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {cells.map((k, i) => {
            if (!k) return <div key={i} className="min-h-[68px] rounded-lg bg-muted/20" />;
            const dayNum = +k.slice(8);
            const list = byDay[k] || [];
            const isToday = k === today;
            const isSel = k === selected;
            return (
              <button key={i} onClick={() => setSelected(k)} className={`min-h-[68px] rounded-lg border p-1.5 text-left flex flex-col gap-1 transition-colors ${isSel ? "border-primary bg-primary/5" : "border-border hover:bg-muted/30"}`}>
                <span className={`text-[11px] font-semibold w-5 h-5 flex items-center justify-center rounded-full ${isToday ? "bg-primary text-white" : "text-muted-foreground"}`}>{dayNum}</span>
                <div className="flex flex-wrap gap-0.5">
                  {list.slice(0, 4).map((it, idx) => {
                    const evColor = it._kind === "event" && it.calendar_color ? colorHex(it.calendar_color) : null;
                    return evColor
                      ? <span key={idx} className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: evColor }} />
                      : <span key={idx} className={`w-1.5 h-1.5 rounded-full ${TYPE_DOT[it._type] || "bg-gray-400"}`} />;
                  })}
                </div>
                {list.length > 0 && <span className="text-[9px] text-muted-foreground">{list.length} item{list.length === 1 ? "" : "s"}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Day detail */}
      <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden flex flex-col max-h-[70vh]">
        <div className="p-4 border-b border-border">
          <h3 className="font-syne font-bold text-base">{new Date(selected + "T00:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}</h3>
          <p className="text-xs text-muted-foreground mt-0.5">{dayItems.length} item{dayItems.length === 1 ? "" : "s"} this day</p>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-border">
          {dayItems.length === 0 ? (
            <div className="text-center py-12 text-sm text-muted-foreground">Nothing logged this day</div>
          ) : dayItems.map(a => {
            const Icon = TYPE_ICONS[a._type] || FileText;
            const isComm = COMM_TYPES.includes(a._type);
            return (
              <div key={a._kind + "-" + a._id} onClick={() => isComm ? onOpenComm(a) : onSelect(a)} className={`flex items-start gap-3 p-3 hover:bg-muted/30 cursor-pointer transition-colors ${isComm ? "bg-blue-50/30 dark:bg-blue-950/10" : ""}`}>
                <div className={`relative w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${TYPE_COLORS[a._type] || "bg-gray-100"}`}>
                  <Icon className="w-3.5 h-3.5" />
                  {a._kind === "event" && a.calendar_color && (
                    <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full ring-2 ring-card" style={{ backgroundColor: colorHex(a.calendar_color) }} title={`Outcome: ${(a.outcome || "").replace("_", " ")}`} />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">{timeStr(a)}</span>
                    <span className="text-[9px] uppercase font-semibold text-muted-foreground/70">{a._type}</span>
                    {isComm && <ExternalLink className="w-3 h-3 text-primary ml-auto" />}
                  </div>
                  <p className="text-sm font-medium mt-0.5 truncate">{a._title}</p>
                  {a._contact && <p className="text-xs text-primary truncate">{a._contact}</p>}
                  {(a.description || a.outcome) && <p className="text-xs text-muted-foreground mt-1 line-clamp-3">{a.description || a.outcome}</p>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}