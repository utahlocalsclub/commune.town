import { X, Minus, Plus, Clock } from "lucide-react";

/**
 * Counter history popup — every timestamped press of one interaction counter,
 * with manual +/- adjust and per-press removal (removing a press also lowers
 * the count by 1).
 *
 * Props:
 *   cfg            — counter config { key, label, icon, countField, ... }
 *   count          — current count value
 *   entries        — [{ ...activityLogEntry, _idx }] newest first
 *   onAdjust       — (delta) => void — manually raise/lower the count
 *   onRemoveEntry  — (_idx) => void — mark the press removed + decrement count
 */
export default function CounterHistoryModal({ cfg, count, entries, onAdjust, onRemoveEntry, onClose }) {
  const Icon = cfg.icon;
  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border overflow-hidden max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h3 className="font-syne font-bold text-lg flex items-center gap-2">
            <Icon className={`w-5 h-5 ${cfg.color || "text-primary"}`} /> {cfg.label}
          </h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Manual adjust */}
          <div className="flex items-center justify-center gap-4 py-1">
            <button onClick={() => onAdjust(-1)} className="w-9 h-9 rounded-xl border border-border hover:bg-muted flex items-center justify-center" title="Lower count"><Minus className="w-4 h-4" /></button>
            <span className="text-3xl font-syne font-bold min-w-12 text-center">{count}</span>
            <button onClick={() => onAdjust(1)} className="w-9 h-9 rounded-xl border border-border hover:bg-muted flex items-center justify-center" title="Raise count"><Plus className="w-4 h-4" /></button>
          </div>
          <p className="text-[11px] text-muted-foreground text-center -mt-2">Manually adjust for calls made outside the system.</p>

          {/* Timestamped presses */}
          <div>
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1 mb-2">
              <Clock className="w-3.5 h-3.5" /> When it was pushed ({entries.length})
            </p>
            {entries.length === 0 ? (
              <p className="text-xs text-muted-foreground italic text-center py-4">
                No recorded presses yet{count > 0 ? ` — the ${count} on record came from before tracking or another page.` : "."}
              </p>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {entries.map(e => (
                  <div key={e._idx} className="flex items-center gap-2 text-xs p-2 rounded-lg border border-border/60 bg-muted/20">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-foreground">{new Date(e.timestamp).toLocaleString()}</p>
                      <p className="text-muted-foreground truncate">{e.note || cfg.label}</p>
                    </div>
                    <button onClick={() => onRemoveEntry(e._idx)} className="p-1 text-muted-foreground hover:text-destructive flex-shrink-0" title="Remove this press (lowers the count)"><X className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}