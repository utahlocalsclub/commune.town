import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Play, Timer } from "lucide-react";

const OPTIONS = [5, 10, 15, 30, 60];

const timeAgo = (iso) => {
  if (!iso) return "not yet";
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
};

/** How often the workflow queue is checked, and a way to release it right now. */
export default function QueueProcessorBar({ onRan }) {
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [note, setNote] = useState("");

  const load = () => base44.entities.QueueSettings.list("-updated_date", 5)
    .then((rows) => setSettings((rows || [])[0] || null))
    .catch(() => {});

  useEffect(() => { load(); }, []);

  const every = settings?.process_every_minutes || 5;

  const save = async (minutes) => {
    setSaving(true);
    setNote("");
    try {
      if (settings?.id) setSettings(await base44.entities.QueueSettings.update(settings.id, { process_every_minutes: minutes }));
      else setSettings(await base44.entities.QueueSettings.create({ process_every_minutes: minutes }));
    } catch (e) {
      setNote(e?.response?.data?.error || "Could not save that");
    } finally { setSaving(false); }
  };

  const runNow = async () => {
    setRunning(true);
    setNote("");
    try {
      const res = await base44.functions.invoke("processNurtureQueue", { force: true });
      const d = res.data || {};
      setNote(d.processed ? `${d.processed} released · ${d.sent} sent${d.replies ? ` · ${d.replies} replied` : ""}` : "Nothing was due");
      await load();
      onRan?.();
    } catch (e) {
      setNote(e?.response?.data?.error || "Could not run the queue");
    } finally { setRunning(false); }
  };

  return (
    <div className="flex items-center gap-2 flex-wrap bg-card border border-border rounded-xl px-3 py-2">
      <Timer className="w-3.5 h-3.5 text-primary flex-shrink-0" />
      <span className="text-xs font-medium">Queue check</span>
      <div className="flex items-center gap-1.5">
        <span className="text-xs text-muted-foreground">every</span>
        <select
          value={every}
          onChange={(e) => save(Number(e.target.value))}
          disabled={saving}
          className="px-2 py-1 bg-background border border-border rounded-lg text-xs disabled:opacity-50"
        >
          {OPTIONS.map((m) => <option key={m} value={m}>{m} min</option>)}
        </select>
        {saving && <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />}
      </div>
      <span className="text-[11px] text-muted-foreground">
        · last run {timeAgo(settings?.last_run_at)}{settings?.last_run_summary ? ` — ${settings.last_run_summary}` : ""}
      </span>
      <button
        onClick={runNow}
        disabled={running}
        className="ml-auto flex items-center gap-1 px-2.5 py-1 border border-border rounded-lg text-xs font-medium hover:bg-muted disabled:opacity-50"
      >
        {running ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Run now
      </button>
      {note && <span className="text-[11px] text-muted-foreground w-full">{note}</span>}
    </div>
  );
}