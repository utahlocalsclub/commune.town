import { useState } from "react";
import { Eye } from "lucide-react";

/**
 * InfoEye — a tiny circled-eye info button. Click it for a short description
 * of what this feature/section is and what you get. Used on pricing bullets
 * and Tier Management route tiles. onMouseDown is stopped so it never starts
 * a drag on the tier board.
 */
export default function InfoEye({ description, title = "What is this?", className = "" }) {
  const [open, setOpen] = useState(false);
  if (!description) return null;
  return (
    <span className={`relative inline-flex flex-shrink-0 ${className}`}>
      <button
        type="button"
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(o => !o); }}
        onMouseDown={(e) => e.stopPropagation()}
        title={title}
        aria-label={`About ${title}`}
        className={`w-4 h-4 rounded-full border flex items-center justify-center transition-colors ${open ? "border-primary/50 bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-primary hover:border-primary/40"}`}
      >
        <Eye className="w-2.5 h-2.5" />
      </button>
      {open && (
        <>
          <span className="fixed inset-0 z-40" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(false); }} />
          <span className="absolute left-0 top-5 z-50 w-56 bg-card border border-border rounded-lg shadow-2xl p-2.5 text-left block">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-primary mb-0.5">{title}</p>
            <p className="text-[11px] text-muted-foreground leading-relaxed">{description}</p>
          </span>
        </>
      )}
    </span>
  );
}