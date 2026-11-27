import { useState, useRef, useEffect } from "react";
import { Clock, Sunrise, Sun, Sunset, Check, PencilLine } from "lucide-react";

// Preferred times to call — one tap records when a contact asked to be called:
// Morning 8–11 AM · Afternoon 11 AM–2 PM · Evening 3–6 PM, or a custom note
// ("only after 4", "Tuesdays", an exact time...). Sits LEFT of the call
// button on every contact card. Default icon is a clock; once a preference is
// set the icon shows a sunrise / sun / sunset. Hover any icon for its meaning.

const OPTIONS = [
  { value: "morning", label: "Mornings", range: "8:00 – 11:00 AM", Icon: Sunrise, cls: "text-amber-500", desc: "Prefers calls in the morning (8–11 AM)" },
  { value: "afternoon", label: "Afternoons", range: "11:00 AM – 2:00 PM", Icon: Sun, cls: "text-amber-500", desc: "Prefers calls in the afternoon (11 AM–2 PM)" },
  { value: "evening", label: "Evenings", range: "3:00 – 6:00 PM", Icon: Sunset, cls: "text-orange-500", desc: "Prefers calls in the evening (3–6 PM)" },
  { value: "custom", label: "Custom time", range: "", Icon: PencilLine, cls: "text-primary", desc: "A specific time or rule — write it in the note" },
];

export function prefLabel(v) { return OPTIONS.find(o => o.value === v)?.label || ""; }

export default function PreferredCallTimeButton({ value = "", note = "", onChange, size = "md" }) {
  const [open, setOpen] = useState(false);
  const [customNote, setCustomNote] = useState(note || "");
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  useEffect(() => { setCustomNote(note || ""); }, [note]);

  const cur = OPTIONS.find(o => o.value === value);
  const CurIcon = cur && cur.value !== "custom" ? cur.Icon : (cur ? PencilLine : Clock);
  const hoverText = value === "custom"
    ? `Custom: ${note || "no note yet"}`
    : cur ? cur.desc
    : "Preferred time to call — not set";

  const iconCls = size === "sm" ? "w-4 h-4" : "w-5 h-5";
  const btnCls = size === "sm" ? "px-2 py-1.5" : "px-3 py-2.5";

  const pick = (v) => {
    if (v === "custom") { onChange?.({ preferred_call_time: "custom", preferred_call_time_note: customNote }); return; }
    onChange?.({ preferred_call_time: v, preferred_call_time_note: "" });
    setOpen(false);
  };

  return (
    <span ref={ref} className="relative inline-flex">
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
        title={hoverText}
        className={`${btnCls} inline-flex items-center gap-1.5 rounded-xl border text-xs font-medium transition-colors flex-shrink-0 ${cur ? (cur.cls + " border-current bg-current/5") : "border-border text-muted-foreground hover:text-primary hover:bg-primary/5"}`}
      >
        <CurIcon className={iconCls} />
        <span className="hidden sm:inline">{cur ? cur.label : "Call time"}</span>
      </button>

      {open && (
        <span className="absolute top-full left-0 mt-1 z-50 w-64 bg-card border border-border rounded-xl shadow-2xl py-1.5 text-left block">
          <p className="px-3 py-1 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">Preferred times to call</p>
          {OPTIONS.map(o => {
            const Icon = o.Icon;
            return (
              <button key={o.value} type="button" onClick={(e) => { e.stopPropagation(); pick(o.value); }}
                title={o.desc}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-muted text-left">
                <Icon className={`w-4 h-4 flex-shrink-0 ${o.cls}`} />
                <span className="flex-1 min-w-0">
                  <span className="block font-medium text-foreground">{o.label}{value === o.value && o.value !== "custom" ? " ✓" : ""}</span>
                  <span className="block text-[10px] text-muted-foreground">{o.desc}</span>
                </span>
                {value === o.value && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
              </button>
            );
          })}
          <div className="px-3 pb-2 pt-1 border-t border-border mt-1">
            <input
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              placeholder='Specific time or rule, e.g. "only after 4pm"'
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => { if (e.key === "Enter") pick("custom"); }}
              className="w-full px-2.5 py-1.5 bg-background border border-border rounded-lg text-[11px] focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <button type="button" onClick={(e) => { e.stopPropagation(); pick("custom"); }}
              className="mt-1.5 w-full py-1.5 bg-primary text-white rounded-lg text-[11px] font-semibold hover:bg-primary/90 flex items-center justify-center gap-1">
              <PencilLine className="w-3 h-3" /> Save custom time
            </button>
          </div>
        </span>
      )}
    </span>
  );
}