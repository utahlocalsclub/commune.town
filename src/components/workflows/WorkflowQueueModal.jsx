import { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, Loader2, Search, Users, Check, ListOrdered, AlertCircle } from "lucide-react";

const SPACINGS = [
  { min: 5, label: "Every 5 min" },
  { min: 15, label: "Every 15 min" },
  { min: 30, label: "Every 30 min" },
  { min: 60, label: "Every hour" },
  { min: 120, label: "Every 2 hours" },
];

export default function WorkflowQueueModal({ automation, onClose, onQueued }) {
  const ws = useWorkspaceEntities();
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState([]);
  const [spacing, setSpacing] = useState(30);
  const [queueing, setQueueing] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    ws.list("Contact", "-updated_date", 10000)
      .then((all) => setContacts((all || []).filter((c) => c.email && !c.do_not_call)))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [ws.isTeamMode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? contacts.filter((c) => [c.name, c.company, c.email].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)))
      : contacts;
    return list.slice(0, 200);
  }, [contacts, search]);

  const toggle = (id) => setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  const allShownSelected = filtered.length > 0 && filtered.every((c) => selected.includes(c.id));

  const handleQueue = async () => {
    if (!selected.length) return;
    setQueueing(true);
    setResult(null);
    try {
      const res = await base44.functions.invoke("queueWorkflowEnrollments", {
        automation_id: automation.id,
        contact_ids: selected,
        spacing_minutes: spacing,
      });
      setResult(res.data);
      setSelected([]);
      onQueued?.();
    } catch (e) {
      setResult({ error: e?.response?.data?.error || e?.message || "Could not queue these contacts" });
    } finally {
      setQueueing(false);
    }
  };

  const lastSpread = selected.length > 1 ? ((selected.length - 1) * spacing) / 60 : 0;

  return (
    <div className="fixed inset-0 bg-black/60 z-[80] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border max-h-[85vh] overflow-hidden flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div>
            <h3 className="font-syne font-bold text-lg flex items-center gap-2">
              <ListOrdered className="w-5 h-5 text-primary" />
              Queue People
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">{automation.name} — added gradually, not all at once</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-4 border-b border-border space-y-3">
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Send the queue</p>
            <div className="flex flex-wrap gap-1.5">
              {SPACINGS.map((s) => (
                <button key={s.min} onClick={() => setSpacing(s.min)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${spacing === s.min ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {s.label}
                </button>
              ))}
            </div>
            {selected.length > 1 && (
              <p className="text-[11px] text-muted-foreground mt-1.5">
                {selected.length} people spreads over about {lastSpread < 1 ? `${Math.round(lastSpread * 60)} min` : `${lastSpread.toFixed(1)} hours`}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 h-9 px-3 bg-background border border-border rounded-lg">
            <Search className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, company or email..." className="flex-1 bg-transparent border-0 text-xs focus:outline-none" />
          </div>
          <div className="flex items-center justify-between text-xs">
            <button onClick={() => setSelected((prev) => (allShownSelected ? prev.filter((id) => !filtered.some((c) => c.id === id)) : [...new Set([...prev, ...filtered.map((c) => c.id)])]))}
              className="text-primary font-medium hover:underline">
              {allShownSelected ? "Clear shown" : `Select all shown (${filtered.length})`}
            </button>
            <span className="text-muted-foreground">{selected.length} selected</span>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">No contacts with an email address match</p>
            </div>
          ) : (
            <div className="space-y-1">
              {filtered.map((c) => {
                const on = selected.includes(c.id);
                return (
                  <button key={c.id} onClick={() => toggle(c.id)}
                    className={`w-full flex items-center gap-3 p-2.5 rounded-xl border text-left transition-colors ${on ? "border-primary/40 bg-primary/5" : "border-border hover:bg-muted/50"}`}>
                    <span className={`w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 ${on ? "bg-primary border-primary text-white" : "border-border"}`}>
                      {on && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="text-sm font-medium block truncate">{c.name || c.email}</span>
                      <span className="text-[11px] text-muted-foreground block truncate">{c.company ? `${c.company} · ` : ""}{c.email}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {result && !result.error && (
          <div className="px-4 pb-2">
            <div className="p-3 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900 rounded-lg">
              <p className="text-xs font-medium text-green-700 dark:text-green-400">
                {result.queued} queued{result.skipped ? ` · ${result.skipped} skipped` : ""}
              </p>
              {result.first_at && (
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  First goes out {new Date(result.first_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · last {new Date(result.last_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </p>
              )}
              {(result.skipped_detail || []).slice(0, 5).map((s, i) => (
                <p key={i} className="text-[11px] text-muted-foreground mt-0.5">Skipped {s.name}: {s.reason}</p>
              ))}
            </div>
          </div>
        )}
        {result?.error && (
          <div className="px-4 pb-2">
            <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /> {result.error}
            </div>
          </div>
        )}

        <div className="flex gap-2 p-4 border-t border-border bg-muted/30">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Close</button>
          <button onClick={handleQueue} disabled={!selected.length || queueing}
            className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5">
            {queueing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListOrdered className="w-4 h-4" />}
            Queue {selected.length || ""} {selected.length === 1 ? "person" : "people"}
          </button>
        </div>
      </div>
    </div>
  );
}