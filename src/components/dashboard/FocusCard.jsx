import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { computeTaskStats } from "@/lib/taskStats";
import { fetchAllRecords } from "@/lib/fetchAllRecords";
import { useActivityDetail } from "@/hooks/useActivityDetail";
import { AlertCircle, Clock, Calendar, Loader2 } from "lucide-react";

const MAX_PER_GROUP = 10;

function fmtDay(item) {
  if (!item.date) return "";
  const d = new Date(item.date + (item.time ? "T" + item.time : ""));
  if (isNaN(d)) return item.date;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

// Today's Focus — overdue, due today, and upcoming meetings, all deduplicated
// by the shared task-stats utility. Every item opens the site-wide activity
// detail window (same modal as the Activities page).
export default function FocusCard({ sharedData }) {
  const [data, setData] = useState(sharedData || null);
  const [loading, setLoading] = useState(!sharedData);

  const refresh = async () => {
    setLoading(true);
    try {
      const [contacts, activities, todos, events, opportunities] = await Promise.all([
        fetchAllRecords("Contact", {}, "-updated_date").catch(() => []),
        fetchAllRecords("Activity").catch(() => []),
        fetchAllRecords("TodoItem", {}, "-due_date").catch(() => []),
        fetchAllRecords("CalendarEvent", {}, "-date").catch(() => []),
        fetchAllRecords("Opportunity", {}, "-updated_date").catch(() => []),
      ]);
      setData({ contacts, activities, todos, events, opportunities });
    } finally { setLoading(false); }
  };

  useEffect(() => { if (!sharedData) refresh(); }, []);
  useEffect(() => { if (sharedData) setData(sharedData); }, [sharedData]);

  const { open, modal } = useActivityDetail(refresh);

  const stats = useMemo(() => computeTaskStats(data || {}), [data]);
  const now = new Date();
  const meetings = useMemo(() => (data?.events || [])
    .filter(e => e.status === "scheduled" && e.date && new Date(e.date + "T" + (e.time || "09:00")) >= now)
    .sort((a, b) => `${a.date}${a.time || ""}`.localeCompare(`${b.date}${b.time || ""}`))
    .slice(0, MAX_PER_GROUP), [data]);

  const groups = [
    { label: "Overdue", items: stats.overdue.slice(0, MAX_PER_GROUP), icon: AlertCircle, color: "text-red-500", badge: "bg-red-500 text-white" },
    { label: "Due Today", items: stats.dueToday.slice(0, MAX_PER_GROUP), icon: Clock, color: "text-orange-500", badge: "bg-orange-500 text-white" },
    { label: "Upcoming Meetings", items: meetings, icon: Calendar, color: "text-purple-500", badge: "bg-purple-500 text-white", entity: "CalendarEvent" },
  ];

  if (loading) return <div className="flex items-center justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  const totalItems = stats.overdue.length + stats.dueToday.length + meetings.length;

  return (
    <div className="space-y-3">
      {totalItems === 0 && <p className="text-xs text-muted-foreground text-center py-6">All clear — nothing due today! 🎉</p>}
      {groups.map(g => g.items.length === 0 ? null : (
        <div key={g.label}>
          <div className="flex items-center gap-1.5 mb-1.5">
            <g.icon className={`w-3.5 h-3.5 ${g.color}`} />
            <span className="text-[11px] font-bold uppercase tracking-wide text-muted-foreground">{g.label}</span>
            <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${g.badge}`}>{g.label === "Overdue" ? stats.overdue.length : g.items.length}</span>
          </div>
          <div className="space-y-1">
            {g.items.map(item => (
              <button
                key={item.id}
                type="button"
                onClick={() => open(item, g.entity)}
                className="w-full flex items-center gap-2 p-1.5 rounded-lg hover:bg-muted/60 transition-colors text-left group"
                title="Open details"
              >
                <g.icon className={`w-3.5 h-3.5 flex-shrink-0 ${g.color}`} />
                <span className="text-xs flex-1 truncate group-hover:text-primary transition-colors">
                  {item.title}
                  {item.contact_name && item.title !== item.contact_name ? <span className="text-muted-foreground"> · {item.contact_name}</span> : null}
                </span>
                {item.type === "meeting" && item.time && <span className="text-[9px] text-muted-foreground flex-shrink-0">{item.time}</span>}
                <span className="text-[9px] text-muted-foreground flex-shrink-0">{fmtDay(item)}</span>
                {g.label === "Overdue" && <span className="text-[8px] text-red-500 font-bold flex-shrink-0">OVERDUE</span>}
              </button>
            ))}
          </div>
        </div>
      ))}
      {modal}
    </div>
  );
}