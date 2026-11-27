import { useState, useRef, useEffect } from "react";
import { HelpCircle, X, Check, Pencil } from "lucide-react";

/**
 * PhaseInfoPopover — a question-mark icon on a Kanban column header that opens
 * a small popover showing the phase description, with an inline editor to set
 * or update it. Descriptions are persisted by the parent (localStorage + DB).
 */
export default function PhaseInfoPopover({ phase, description, onSave }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const handleSave = () => {
    onSave(text.trim());
    setEditing(false);
    setOpen(false);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o); setEditing(false); }}
        className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground"
        title="Phase info / description"
      >
        <HelpCircle className="w-3 h-3" />
      </button>
      {open && (
        <div className="absolute top-full right-0 mt-1 z-50 w-64 bg-card border border-border rounded-xl shadow-2xl p-3" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold truncate">{phase}</p>
            <button onClick={() => setOpen(false)} className="p-0.5 text-muted-foreground hover:text-foreground flex-shrink-0"><X className="w-3 h-3" /></button>
          </div>
          {editing ? (
            <div className="space-y-2">
              <textarea
                autoFocus
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Describe this phase — what it means, entry/exit criteria, or notes for the team…"
                rows={4}
                className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
              />
              <div className="flex gap-2">
                <button onClick={handleSave} className="flex-1 px-2 py-1 bg-primary text-white rounded-lg text-xs font-medium flex items-center justify-center gap-1"><Check className="w-3 h-3" /> Save</button>
                <button onClick={() => setEditing(false)} className="px-2 py-1 border border-border rounded-lg text-xs">Cancel</button>
              </div>
            </div>
          ) : (
            <div>
              {description ? (
                <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">{description}</p>
              ) : (
                <p className="text-xs text-muted-foreground italic">No description yet.</p>
              )}
              <button onClick={() => { setEditing(true); setText(description || ""); }} className="mt-2 flex items-center gap-1 text-xs text-primary hover:underline">
                <Pencil className="w-3 h-3" /> Edit description
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}