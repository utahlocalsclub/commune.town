import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, AlertCircle, Loader2, CalendarCheck, Phone, Check } from "lucide-react";
import { mergeContacts, pickKeeper } from "@/lib/contactMerge";

// Shown after an import when new contacts match people already in the system.
// Merge keeps the record with the real history (meetings, calls, pipeline)
// and moves everything from the duplicate onto it.
export default function DuplicateResolveModal({ duplicates, onClose, onResolved }) {
  const [groups, setGroups] = useState(null);
  const [skip, setSkip] = useState(new Set());
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState("");

  useEffect(() => {
    let active = true;
    const ids = [...new Set(duplicates.flat())];
    base44.entities.Contact.filter({ id: { $in: ids } }, "-created_date", ids.length).then(cs => {
      if (!active) return;
      const byId = Object.fromEntries((cs || []).map(c => [c.id, c]));
      setGroups(duplicates.map(g => g.map(id => byId[id]).filter(Boolean)).filter(g => g.length > 1));
    }).catch(() => active && setGroups([]));
    return () => { active = false; };
  }, [duplicates]);

  const handleMerge = async () => {
    setLoading(true);
    const gone = new Set();
    try {
      const todo = groups.filter((_, i) => !skip.has(i));
      for (let i = 0; i < todo.length; i++) {
        setProgress(`Merging ${i + 1} of ${todo.length}...`);
        const g = todo[i].filter(c => !gone.has(c.id));
        if (g.length < 2) continue;
        const keepId = await mergeContacts(g);
        g.forEach(c => { if (c.id !== keepId) gone.add(c.id); });
      }
      onResolved?.();
    } finally { setLoading(false); setProgress(""); }
  };

  const toggleSkip = (i) => setSkip(prev => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-amber-600" />
            <h2 className="font-syne font-bold text-lg">Already in Your Contacts</h2>
          </div>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto flex-1">
          {!groups ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Checking duplicates...</div>
          ) : groups.length === 0 ? (
            <p className="text-sm text-muted-foreground">No duplicates left.</p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">{groups.length} imported {groups.length === 1 ? "contact matches" : "contacts match"} someone already in the system. Merging keeps the record with the history (meetings, calls, pipeline) and moves everything onto it, including call list spots.</p>
              {groups.map((g, i) => {
                const keeper = pickKeeper(g);
                const skipped = skip.has(i);
                return (
                  <div key={i} className={`rounded-lg border p-3 space-y-1.5 ${skipped ? "opacity-50 border-border" : "border-amber-300 bg-amber-50/50 dark:bg-amber-950/10"}`}>
                    {g.map(c => (
                      <div key={c.id} className="flex items-center gap-2 text-xs">
                        <span className="font-medium truncate flex-1">{c.name}</span>
                        {c.phone && <span className="text-muted-foreground flex items-center gap-0.5"><Phone className="w-3 h-3" />{c.phone}</span>}
                        {(c.meetings_count || 0) > 0 && <span className="text-sky-700 flex items-center gap-0.5"><CalendarCheck className="w-3 h-3" />{c.meetings_count}</span>}
                        <span className="text-muted-foreground">{c.pipeline_phase || "New"}</span>
                        {c.id === keeper.id && !skipped && <span className="text-[10px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded-full font-semibold flex items-center gap-0.5"><Check className="w-3 h-3" />Keep</span>}
                      </div>
                    ))}
                    <button onClick={() => toggleSkip(i)} className="text-[11px] text-primary hover:underline">{skipped ? "Merge this one" : "Keep these separate"}</button>
                  </div>
                );
              })}
            </>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} disabled={loading} className="flex-1 px-4 py-2 rounded-lg border border-border hover:bg-muted disabled:opacity-50">Not now</button>
          <button onClick={handleMerge} disabled={loading || !groups?.length || skip.size === groups.length}
            className="flex-1 px-4 py-2 rounded-lg bg-primary text-white font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {loading ? progress || "Merging..." : "Merge Duplicates"}
          </button>
        </div>
      </div>
    </div>
  );
}