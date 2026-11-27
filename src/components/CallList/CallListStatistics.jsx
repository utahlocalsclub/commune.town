import { useState, useEffect, useMemo } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Loader2, ArrowUp, ArrowDown, ArrowUpDown } from "lucide-react";

const PRESETS = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 days" },
  { id: "30d", label: "Last 30 days" },
  { id: "month", label: "This Month" },
  { id: "custom", label: "Custom" },
];
const GROUPS = [
  { id: "day", label: "Daily" },
  { id: "week", label: "Weekly" },
  { id: "month", label: "Monthly" },
];

const startOfDay = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };

function bucketKey(date, group) {
  const d = startOfDay(date);
  if (group === "day") return d.toISOString().split("T")[0];
  if (group === "month") return d.toISOString().slice(0, 7);
  const sun = new Date(d); sun.setDate(d.getDate() - d.getDay());
  return sun.toISOString().split("T")[0];
}

function bucketLabel(key, group) {
  if (group === "month") return new Date(key + "-01").toLocaleDateString("en-US", { month: "long", year: "numeric" });
  if (group === "week") return `Week of ${new Date(key).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;
  return new Date(key).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const fmtTime = (s) => { const m = Math.floor(s / 60); return `${m}m ${Math.round(s % 60)}s`; };

const COLS = [
  { key: "date", label: "Date" },
  { key: "calls", label: "Calls" },
  { key: "left_vm", label: "Left VM" },
  { key: "left_message", label: "Left Msg" },
  { key: "texts", label: "Texts" },
  { key: "comm_errors", label: "Comm Errors" },
  { key: "meetings", label: "Meetings" },
  { key: "emails", label: "Emails" },
  { key: "todos", label: "To-Dos" },
  { key: "sessions", label: "Sessions" },
  { key: "contacts_called", label: "Contacts Called" },
  { key: "total_time", label: "Total Time" },
];

// activity_log entry type → bucket field
const TYPE_FIELD = {
  call: "calls", left_vm: "left_vm", left_message: "left_message", text: "texts",
  comm_error: "comm_errors", meeting: "meetings", email: "emails",
  todo: "todos", call_back: "todos",
};

export default function CallListStatistics() {
  const ws = useWorkspaceEntities();
  const [preset, setPreset] = useState("7d");
  const [groupBy, setGroupBy] = useState("day");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sessions, setSessions] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sortKey, setSortKey] = useState("date");
  const [sortDir, setSortDir] = useState("asc");

  useEffect(() => {
    (async () => {
      try {
        const [s, c, o] = await Promise.all([
          ws.list("CallSession", "-completed_at", 500).catch(() => []),
          ws.list("Contact", "-updated_date", 10000).catch(() => []),
          ws.list("Opportunity", "-updated_date", 1000).catch(() => []),
        ]);
        setSessions(s || []); setContacts(c || []); setOpportunities(o || []);
      } catch {} finally { setLoading(false); }
    })();
  }, [ws.isTeamMode]);

  // Dated activity entries from every contact + opportunity activity_log — the authoritative
  // source for button pushes (Spoke To, Left VM, Left Message, Sent Text, Comm Error, Meeting,
  // Email, To-Do). These are written by logActivity for every action, so this captures everything.
  const activityEntries = useMemo(() => {
    const entries = [];
    const push = (log) => {
      (log || []).forEach(e => {
        if (e.removed || !e.timestamp) return;
        const field = TYPE_FIELD[e.type];
        if (field) entries.push({ ts: e.timestamp, field });
      });
    };
    contacts.forEach(c => push(c.activity_log));
    opportunities.forEach(o => push(o.activity_log));
    return entries;
  }, [contacts, opportunities]);

  const range = useMemo(() => {
    const now = new Date();
    let f; const t = new Date(now); t.setHours(23, 59, 59, 999);
    if (preset === "today") f = startOfDay(now);
    else if (preset === "7d") { f = startOfDay(now); f.setDate(f.getDate() - 6); }
    else if (preset === "30d") { f = startOfDay(now); f.setDate(f.getDate() - 29); }
    else if (preset === "month") f = new Date(now.getFullYear(), now.getMonth(), 1);
    else { f = from ? new Date(from) : new Date(0); t.setTime(to ? new Date(to + "T23:59:59").getTime() : now.getTime()); }
    return { f: f.getTime(), t: t.getTime() };
  }, [preset, from, to]);

  const buckets = useMemo(() => {
    const map = new Map();
    const ensure = (key) => { if (!map.has(key)) map.set(key, { date: key, calls: 0, meetings: 0, emails: 0, todos: 0, left_vm: 0, left_message: 0, texts: 0, comm_errors: 0, sessions: 0, contacts_called: 0, total_time: 0 }); return map.get(key); };
    activityEntries.forEach(a => {
      const d = new Date(a.ts).getTime();
      if (d < range.f || d > range.t) return;
      const b = ensure(bucketKey(a.ts, groupBy));
      b[a.field]++;
    });
    sessions.forEach(s => {
      const dt = s.started_at || s.completed_at || s.created_date;
      const d = new Date(dt).getTime();
      if (d < range.f || d > range.t) return;
      const b = ensure(bucketKey(dt, groupBy));
      b.sessions++;
      b.contacts_called += s.contacts_called || 0;
      b.total_time += s.total_seconds || 0;
    });
    return [...map.values()];
  }, [activityEntries, sessions, range, groupBy]);

  const sorted = useMemo(() => {
    const arr = [...buckets];
    arr.sort((a, b) => {
      let cmp = sortKey === "date" ? a.date.localeCompare(b.date) : (a[sortKey] || 0) - (b[sortKey] || 0);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [buckets, sortKey, sortDir]);

  const toggleSort = (k) => { if (sortKey === k) setSortDir(d => d === "asc" ? "desc" : "asc"); else { setSortKey(k); setSortDir("desc"); } };

  const totals = buckets.reduce((acc, b) => { Object.keys(b).forEach(k => { if (k !== "date") acc[k] = (acc[k] || 0) + b[k]; }); return acc; }, {});

  const summaryCards = [
    ["Calls", totals.calls], ["Left VM", totals.left_vm], ["Left Msg", totals.left_message], ["Texts", totals.texts], ["Comm Errors", totals.comm_errors],
    ["Meetings", totals.meetings], ["Emails", totals.emails], ["To-Dos", totals.todos], ["Sessions", totals.sessions], ["Total Time", fmtTime(totals.total_time || 0)],
  ];

  // Per-session breakdown: each session's individual stats
  const sessionRows = useMemo(() => {
    return sessions
      .filter(s => {
        const dt = s.started_at || s.completed_at || s.created_date;
        const d = new Date(dt).getTime();
        return d >= range.f && d <= range.t;
      })
      .map(s => {
        const log = (s.session_log || []).map(e => ({
          ...e,
          callMade: e.callMade ?? e.call_made,
          spokenTo: e.spokenTo ?? e.spoken_to,
          leftVM: e.leftVM ?? e.left_vm,
          leftMessage: e.leftMessage ?? e.left_message,
          sentText: e.sentText ?? e.sent_text,
          commError: e.commError ?? e.comm_error,
          meetingBooked: e.meetingBooked ?? e.meeting_booked,
          todoAdded: e.todoAdded ?? e.todo_added,
        }));
        return {
          id: s.id,
          listName: s.list_name || "—",
          startedAt: s.started_at,
          completedAt: s.completed_at,
          calls: log.filter(e => e.callMade).length,
          spokenTo: log.filter(e => e.spokenTo).length,
          leftVM: log.filter(e => e.leftVM).length,
          leftMessage: log.filter(e => e.leftMessage).length,
          sentText: log.filter(e => e.sentText).length,
          commErrors: log.filter(e => e.commError).length,
          meetings: log.filter(e => e.meetingBooked).length,
          todos: log.filter(e => e.todoAdded).length,
          totalTime: s.total_seconds || 0,
          isActive: s.is_active !== false && !s.completed_at,
        };
      })
      .sort((a, b) => new Date(b.startedAt || 0) - new Date(a.startedAt || 0));
  }, [sessions, range]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex gap-1 bg-muted rounded-xl p-1">
          {PRESETS.map(p => <button key={p.id} onClick={() => setPreset(p.id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${preset === p.id ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>{p.label}</button>)}
        </div>
        <div className="flex gap-1 bg-muted rounded-xl p-1">
          {GROUPS.map(g => <button key={g.id} onClick={() => setGroupBy(g.id)} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${groupBy === g.id ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>{g.label}</button>)}
        </div>
        {preset === "custom" && (
          <div className="flex items-center gap-1">
            <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
            <span className="text-xs text-muted-foreground">to</span>
            <input type="date" value={to} onChange={e => setTo(e.target.value)} className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs" />
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {summaryCards.map(([l, v]) => (
          <div key={l} className="bg-card border border-border rounded-xl p-3"><p className="text-xs text-muted-foreground">{l}</p><p className="text-xl font-syne font-bold">{v}</p></div>
        ))}
      </div>

      <div className="bg-card rounded-xl border border-border overflow-hidden">
        {loading ? <div className="p-8 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" /></div> : sorted.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">No statistics in this range</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  {COLS.map(c => (
                    <th key={c.key} onClick={() => toggleSort(c.key)} className="px-3 py-2.5 text-left font-semibold cursor-pointer select-none whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">{c.label}{sortKey === c.key ? (sortDir === "asc" ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />) : <ArrowUpDown className="w-3 h-3 opacity-30" />}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map(b => (
                  <tr key={b.date} className="border-b border-border hover:bg-muted/20">
                    <td className="px-3 py-2 text-muted-foreground">{bucketLabel(b.date, groupBy)}</td>
                    <td className="px-3 py-2">{b.calls}</td>
                    <td className="px-3 py-2">{b.left_vm}</td>
                    <td className="px-3 py-2">{b.left_message}</td>
                    <td className="px-3 py-2">{b.texts}</td>
                    <td className="px-3 py-2">{b.comm_errors}</td>
                    <td className="px-3 py-2">{b.meetings}</td>
                    <td className="px-3 py-2">{b.emails}</td>
                    <td className="px-3 py-2">{b.todos}</td>
                    <td className="px-3 py-2">{b.sessions}</td>
                    <td className="px-3 py-2">{b.contacts_called}</td>
                    <td className="px-3 py-2">{fmtTime(b.total_time)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Per-Session Breakdown */}
      <div>
        <h3 className="text-sm font-syne font-bold mb-2">Per-Session Breakdown</h3>
        <div className="bg-card rounded-xl border border-border overflow-hidden">
          {sessionRows.length === 0 ? (
            <div className="p-6 text-center text-sm text-muted-foreground">No sessions in this range</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">List</th>
                    <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">Date</th>
                    <th className="px-3 py-2 text-left font-semibold whitespace-nowrap">Status</th>
                    <th className="px-3 py-2 text-right font-semibold">Calls</th>
                    <th className="px-3 py-2 text-right font-semibold">Spoke</th>
                    <th className="px-3 py-2 text-right font-semibold">VM</th>
                    <th className="px-3 py-2 text-right font-semibold">Msg</th>
                    <th className="px-3 py-2 text-right font-semibold">Texts</th>
                    <th className="px-3 py-2 text-right font-semibold">Errors</th>
                    <th className="px-3 py-2 text-right font-semibold">Meetings</th>
                    <th className="px-3 py-2 text-right font-semibold">Tasks</th>
                    <th className="px-3 py-2 text-right font-semibold">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {sessionRows.map(s => (
                    <tr key={s.id} className="border-b border-border hover:bg-muted/20">
                      <td className="px-3 py-2 font-medium truncate max-w-[150px]">{s.listName}</td>
                      <td className="px-3 py-2 text-muted-foreground whitespace-nowrap">{s.startedAt ? new Date(s.startedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + new Date(s.startedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : "—"}</td>
                      <td className="px-3 py-2"><span className={`text-xs px-1.5 py-0.5 rounded ${s.isActive ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" : "bg-muted text-muted-foreground"}`}>{s.isActive ? "Active" : "Done"}</span></td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.calls}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.spokenTo}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.leftVM}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.leftMessage}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.sentText}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.commErrors}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.meetings}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{s.todos}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{fmtTime(s.totalTime)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}