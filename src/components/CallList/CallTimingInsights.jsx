import { useMemo } from "react";
import { Clock, TrendingUp, Briefcase, Sunrise, Sun, Sunset, Moon } from "lucide-react";
import { TIME_OF_DAY_ORDER, TIME_OF_DAY_LABELS, getContactIndustry } from "@/lib/callMetrics";

// Builds call-timing insights from CallSession.session_log entries.
// Each entry now carries time_of_day + industry + called_at + callMade +
// spokenTo, so we can answer "when do I call the most" and "which times
// actually connect" and "which industries pick up."
//
// Falls back to contact records (call_history) for the all-time view when
// session logs are thin.

const TOD_META = {
  morning: { Icon: Sunrise, color: "text-amber-600", bar: "bg-amber-500" },
  afternoon: { Icon: Sun, color: "text-blue-600", bar: "bg-blue-500" },
  evening: { Icon: Sunset, color: "text-purple-600", bar: "bg-purple-500" },
  off_hours: { Icon: Moon, color: "text-slate-500", bar: "bg-slate-400" },
};

export default function CallTimingInsights({ sessionLog = [], contacts = [] }) {
  const data = useMemo(() => {
    // Gather every call entry that has time-of-day metadata.
    // Session log entries: callMade=true means a call was placed.
    const entries = (sessionLog || []).filter(e => e.callMade || e.call_made);

    // Bucket by time-of-day
    const byTod = {};
    TIME_OF_DAY_ORDER.forEach(t => { byTod[t] = { calls: 0, answered: 0 }; });
    entries.forEach(e => {
      const tod = e.time_of_day || bucketFromTimestamp(e.called_at || e.timestamp);
      if (tod && byTod[tod]) {
        byTod[tod].calls += 1;
        if (e.spokenTo || e.spoken_to) byTod[tod].answered += 1;
      }
    });

    // All-time fallback from contact call_history (for richer industry data)
    const industryMap = {};
    (contacts || []).forEach(c => {
      const ind = getContactIndustry(c) || "Unknown";
      if (!industryMap[ind]) industryMap[ind] = { calls: 0, answered: 0 };
      (c.call_history || []).forEach(h => {
        const tod = h.time_of_day || bucketFromTimestamp(h.timestamp || h.called_at);
        const i = h.industry || ind;
        if (!industryMap[i]) industryMap[i] = { calls: 0, answered: 0 };
        industryMap[i].calls += 1;
        if (tod) {
          if (!byTod[tod]) byTod[tod] = { calls: 0, answered: 0 };
          byTod[tod].calls += 1;
          // call_history entries with outcome 'spoken_to' count as answered
          if (h.outcome === "spoken_to") { byTod[tod].answered += 1; industryMap[i].answered += 1; }
        }
      });
    });

    const totalCalls = Object.values(byTod).reduce((a, b) => a + b.calls, 0);
    const totalAnswered = Object.values(byTod).reduce((a, b) => a + b.answered, 0);

    // Best time = highest answer-rate bucket with at least 3 calls (else most calls)
    let bestTod = null;
    TIME_OF_DAY_ORDER.forEach(t => {
      const b = byTod[t];
      if (!b.calls) return;
      const rate = b.calls >= 3 ? (b.answered / b.calls) : -1;
      if (!bestTod || rate > bestTod.rate) bestTod = { tod: t, rate, calls: b.calls, answered: b.answered };
    });

    // Top industries by call volume
    const topIndustries = Object.entries(industryMap)
      .filter(([, v]) => v.calls > 0)
      .sort((a, b) => b[1].calls - a[1].calls)
      .slice(0, 5)
      .map(([name, v]) => ({ name, ...v, rate: v.calls ? (v.answered / v.calls) : 0 }));

    const maxTodCalls = Math.max(1, ...TIME_OF_DAY_ORDER.map(t => byTod[t].calls));
    const maxIndCalls = Math.max(1, ...topIndustries.map(i => i.calls));

    return { byTod, totalCalls, totalAnswered, bestTod, topIndustries, maxTodCalls, maxIndCalls };
  }, [sessionLog, contacts]);

  if (data.totalCalls === 0) {
    return (
      <div className="bg-muted/20 rounded-xl p-4 border border-border">
        <h3 className="text-sm font-syne font-bold mb-1 flex items-center gap-1.5"><Clock className="w-4 h-4 text-primary" /> Call Timing Insights</h3>
        <p className="text-xs text-muted-foreground italic">No call timing data yet. Insights appear once you log calls with time-of-day metadata.</p>
      </div>
    );
  }

  return (
    <div className="bg-muted/20 rounded-xl p-4 border border-border space-y-4">
      <h3 className="text-sm font-syne font-bold flex items-center gap-1.5"><Clock className="w-4 h-4 text-primary" /> Call Timing Insights</h3>

      {data.bestTod && (
        <div className="flex items-start gap-2 p-2.5 bg-primary/5 rounded-lg border border-primary/20">
          <TrendingUp className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
          <p className="text-xs">
            <span className="font-semibold text-primary">Best time to call: </span>
            {TIME_OF_DAY_LABELS[data.bestTod.tod]}
            {data.bestTod.calls >= 3 && data.bestTod.calls > 0 ? (
              <> — {Math.round(data.bestTod.rate * 100)}% answer rate ({data.bestTod.answered}/{data.bestTod.calls})</>
            ) : (
              <> — most calls placed ({data.bestTod.calls})</>
            )}
          </p>
        </div>
      )}

      {/* Calls by time-of-day */}
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">Calls by Time of Day ({data.totalCalls} calls · {data.totalAnswered} answered)</p>
        <div className="space-y-1.5">
          {TIME_OF_DAY_ORDER.map(t => {
            const b = data.byTod[t];
            const meta = TOD_META[t];
            const pct = b.calls ? Math.round((b.answered / b.calls) * 100) : 0;
            const widthPct = Math.round((b.calls / data.maxTodCalls) * 100);
            return (
              <div key={t} className="flex items-center gap-2">
                <div className="flex items-center gap-1 w-32 flex-shrink-0">
                  <meta.Icon className={`w-3.5 h-3.5 ${meta.color}`} />
                  <span className="text-[11px] font-medium truncate">{TIME_OF_DAY_LABELS[t].split(" (")[0]}</span>
                </div>
                <div className="flex-1 h-6 bg-card rounded-md border border-border overflow-hidden relative">
                  <div className={`h-full ${meta.bar} opacity-70 transition-all`} style={{ width: `${widthPct}%` }} />
                  <span className="absolute inset-0 flex items-center px-2 text-[10px] font-medium">
                    {b.calls} calls{b.calls > 0 ? ` · ${pct}% answer` : ""}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Top industries */}
      {data.topIndustries.length > 0 && (
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1"><Briefcase className="w-3 h-3" /> Top Industries Called</p>
          <div className="space-y-1">
            {data.topIndustries.map(ind => {
              const widthPct = Math.round((ind.calls / data.maxIndCalls) * 100);
              return (
                <div key={ind.name} className="flex items-center gap-2">
                  <span className="text-[11px] font-medium w-28 truncate flex-shrink-0" title={ind.name}>{ind.name}</span>
                  <div className="flex-1 h-5 bg-card rounded-md border border-border overflow-hidden relative">
                    <div className="h-full bg-indigo-400 opacity-70 transition-all" style={{ width: `${widthPct}%` }} />
                    <span className="absolute inset-0 flex items-center px-2 text-[10px] font-medium">
                      {ind.calls}{ind.answered > 0 ? ` · ${Math.round(ind.rate * 100)}% answer` : ""}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Fallback: derive time-of-day from a timestamp when the entry lacks it
// (older session logs / call_history without explicit metadata).
function bucketFromTimestamp(ts) {
  if (!ts) return null;
  const h = new Date(ts).getHours();
  if (isNaN(h)) return null;
  if (h >= 6 && h < 11) return "morning";
  if (h >= 11 && h < 15) return "afternoon";
  if (h >= 15 && h < 20) return "evening";
  return "off_hours";
}