import { useState } from "react";
import { AlertTriangle, Loader2, CalendarCheck, X } from "lucide-react";
import { mergeContacts, pickKeeper } from "@/lib/contactMerge";
import { base44 } from "@/api/base44Client";

/**
 * After a Google sync fills in this card, the same business may already
 * exist as another contact. Offer to merge them right away so the sync never
 * quietly leaves two copies of one business.
 */
export default function GoogleDuplicatePrompt({ contactId, matches, pendingUpdates, embedded, onClose }) {
  const [merging, setMerging] = useState(false);

  const merge = async () => {
    setMerging(true);
    // Save the synced fields first so they're part of the merge.
    if (pendingUpdates && Object.keys(pendingUpdates).length) await base44.entities.Contact.update(contactId, pendingUpdates).catch(() => {});
    const current = await base44.entities.Contact.get(contactId);
    const keepId = await mergeContacts([current, ...matches]);
    if (embedded) window.location.reload();
    else window.location.href = `/add-lead?id=${keepId}`;
  };

  const keeper = pickKeeper(matches);
  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-border bg-amber-50 dark:bg-amber-950/20">
          <h3 className="font-syne font-bold text-base flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-600" /> This business is already in your contacts</h3>
          <button onClick={onClose} disabled={merging}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-sm text-muted-foreground">The Google info matches {matches.length === 1 ? "another contact" : `${matches.length} other contacts`}. Merge them so there's only one record with all the history.</p>
          {matches.map(m => (
            <div key={m.id} className="flex items-center gap-2 text-xs border border-border rounded-lg px-3 py-2">
              <span className="font-medium flex-1 truncate">{m.name}</span>
              {m.phone && <span className="text-muted-foreground">{m.phone}</span>}
              {(m.meetings_count || 0) > 0 && <span className="text-sky-700 flex items-center gap-0.5"><CalendarCheck className="w-3 h-3" />{m.meetings_count}</span>}
              <span className="text-muted-foreground">{m.pipeline_phase || "New"}</span>
            </div>
          ))}
          {(keeper?.meetings_count || 0) > 0 && <p className="text-xs text-sky-700">A meeting is already booked with this business.</p>}
          <div className="flex gap-2 pt-1">
            <button onClick={onClose} disabled={merging} className="flex-1 px-3 py-2.5 border border-border rounded-xl text-sm font-medium hover:bg-muted disabled:opacity-50">Keep separate</button>
            <button onClick={merge} disabled={merging} className="flex-1 px-3 py-2.5 bg-primary text-white rounded-xl text-sm font-bold hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5">
              {merging && <Loader2 className="w-4 h-4 animate-spin" />} {merging ? "Merging..." : "Merge"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}