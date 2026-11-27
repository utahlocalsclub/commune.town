import { useState, useRef, useEffect } from "react";
import { HelpCircle } from "lucide-react";

const ROWS = [
  { color: "#EF4444", label: "Card outline — Lost opportunity or \"Not Interested\"" },
  { color: "#000000", label: "Card outline — \"Not a Good Fit\"" },
  { color: "#F59E0B", label: "Card outline — \"Comm Error\" / Bad #" },
  { color: "#38BDF8", label: "Card outline — In a pipeline (any opportunity)" },
  { color: "#16a34a", label: "Call button — Standard" },
  { color: "#EF4444", label: "Call button — Bad #, Comm Error, Not a Good Fit, Not Interested, or Lost phase" },
  { color: "#38BDF8", label: "Call button — In a pipeline (not Lost)" },
];

export default function CardColorLegend() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div className="relative flex-shrink-0" ref={ref}>
      <button
        onClick={() => setOpen(o => !o)}
        className="p-1.5 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-lg"
        title="Color code legend"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 w-72 bg-card border border-border rounded-xl shadow-2xl p-3 space-y-2">
          <p className="text-xs font-syne font-bold uppercase text-muted-foreground">Color Code Legend</p>
          {ROWS.map((r, i) => (
            <div key={i} className="flex items-start gap-2">
              <span className="w-4 h-4 rounded border border-border flex-shrink-0 mt-0.5" style={{ backgroundColor: r.color }} />
              <p className="text-[11px] text-foreground leading-snug">{r.label}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}