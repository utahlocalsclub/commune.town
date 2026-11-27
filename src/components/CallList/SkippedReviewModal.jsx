import { useState } from "react";
import { SkipForward, Loader2 } from "lucide-react";

// End-of-list review: everyone skipped this run, pre-checked for removal
// so they don't come back on the next round.
export default function SkippedReviewModal({ skipped, onConfirm, onKeepAll }) {
  const [selected, setSelected] = useState(() => new Set(skipped.map(s => s.contactId)));
  const [saving, setSaving] = useState(false);
  const toggle = (id) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const allOn = selected.size === skipped.length;

  const handleConfirm = async () => {
    setSaving(true);
    await onConfirm([...selected]);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="p-5 border-b border-border flex items-center gap-2">
          <SkipForward className="w-5 h-5 text-primary" />
          <div>
            <h2 className="font-syne font-bold text-lg">You skipped {skipped.length} {skipped.length === 1 ? "contact" : "contacts"}</h2>
            <p className="text-xs text-muted-foreground">Checked contacts are removed from this list, so they won't come up in round two.</p>
          </div>
        </div>
        <div className="p-3 overflow-y-auto space-y-1">
          <button onClick={() => setSelected(allOn ? new Set() : new Set(skipped.map(s => s.contactId)))} className="text-xs text-primary font-medium px-2 py-1 hover:underline">
            {allOn ? "Uncheck all" : "Check all"}
          </button>
          {skipped.map(s => (
            <label key={s.contactId} className="flex items-center gap-3 px-3 py-2 rounded-lg hover:bg-muted cursor-pointer">
              <input type="checkbox" checked={selected.has(s.contactId)} onChange={() => toggle(s.contactId)} className="w-4 h-4" />
              <span className="text-sm truncate">{s.contactName || "Unnamed contact"}</span>
            </label>
          ))}
        </div>
        <div className="flex gap-3 p-5 border-t border-border bg-muted/30">
          <button onClick={onKeepAll} disabled={saving} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted disabled:opacity-50">Keep all</button>
          <button onClick={handleConfirm} disabled={saving || selected.size === 0} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5">
            {saving && <Loader2 className="w-4 h-4 animate-spin" />} Remove {selected.size}
          </button>
        </div>
      </div>
    </div>
  );
}