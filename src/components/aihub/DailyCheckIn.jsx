import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Sun, ClipboardCheck, AlertCircle, Lightbulb, History, Phone } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

// Daily check-in — Naomi's end-of-day briefing: what got done, what's waiting
// for approval, what needs the user's eyes, and recommendations for tomorrow.

function Section({ icon: Icon, title, items, color }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="bg-card rounded-2xl border border-border p-4">
      <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">
        <Icon className={`w-4 h-4 ${color}`} /> {title}
      </p>
      <ul className="space-y-1.5">
        {items.map((item, i) => <li key={i} className="text-sm">{item}</li>)}
      </ul>
    </div>
  );
}

export default function DailyCheckIn({ profile }) {
  const { toast } = useToast();
  const [briefing, setBriefing] = useState(null);
  const [running, setRunning] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const runCheckIn = async () => {
    setRunning(true);
    try {
      const res = await base44.functions.invoke("autonomyEngine", { action: "daily_check_in" });
      setBriefing(res.data?.briefing || null);
      if (res.data?.drafts_created > 0) {
        toast({ title: `${res.data.drafts_created} email${res.data.drafts_created === 1 ? "" : "s"} pre-written`, description: "Drafts for today's tasks are waiting in your Today review queue." });
      }
    } catch (e) {
      toast({ title: "Check-in failed", description: e?.response?.data?.error || e.message, variant: "destructive" });
    } finally { setRunning(false); }
  };

  const history = (profile?.checkin_history || []).slice().reverse().slice(0, 7);

  return (
    <section>
      <div className="flex items-end justify-between mb-1">
        <h3 className="font-syne font-bold">Daily check-in</h3>
        {profile?.last_check_in && <span className="text-[11px] text-muted-foreground">Last: {new Date(profile.last_check_in).toLocaleString()}</span>}
      </div>
      <p className="text-xs text-muted-foreground mb-3">One check-in a day: what the AI workforce did, what's waiting on you, and what's next.</p>

      <div className="flex flex-wrap items-center gap-2">
        <button onClick={runCheckIn} disabled={running}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sun className="w-4 h-4" />}
          {running ? "Putting your day together…" : "Run today's check-in"}
        </button>
        {history.length > 0 && (
          <button onClick={() => setShowHistory(h => !h)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted">
            <History className="w-3.5 h-3.5" /> Past check-ins ({history.length})
          </button>
        )}
      </div>

      {showHistory && (
        <div className="mt-3 bg-card rounded-2xl border border-border divide-y divide-border">
          {history.map((h, i) => (
            <div key={i} className="p-3">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{new Date(h.date).toLocaleString()}</p>
              <p className="text-xs mt-0.5">{h.summary}</p>
            </div>
          ))}
        </div>
      )}

      {briefing && (
        <div className="mt-4 space-y-3">
          {briefing.one_liner && (
            <div className="bg-gradient-to-r from-primary/10 to-primary/5 rounded-2xl border border-primary/20 p-4">
              <p className="text-sm font-semibold">{briefing.one_liner}</p>
            </div>
          )}
          <div className="grid md:grid-cols-2 gap-3">
            <Section icon={ClipboardCheck} title="Done today" items={briefing.done_today} color="text-green-600" />
            <Section icon={Sun} title="Waiting on you" items={briefing.pending_approval} color="text-amber-500" />
            <Section icon={AlertCircle} title="Needs attention" items={briefing.needs_attention} color="text-red-500" />
            <Section icon={Phone} title="Best times to call today" items={briefing.call_suggestions} color="text-green-600" />
            <Section icon={Lightbulb} title="For tomorrow" items={briefing.recommendations} color="text-primary" />
          </div>
        </div>
      )}
    </section>
  );
}