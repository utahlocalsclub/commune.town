import React from "react";
import { Plus, X } from "lucide-react";

const INPUT_CLS =
  "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";

export function Section({ title, action, children, className = "" }) {
  return (
    <div className={`bg-card border border-border rounded-2xl p-4 ${className}`}>
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{title}</h3>
        {action}
      </div>
      {children}
    </div>
  );
}

export function Field({ label, value, onChange, placeholder, type = "text", multiline = false, rows = 3, className = "", mono = false }) {
  return (
    <div className={className}>
      {label && (
        <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">
          {label}
        </label>
      )}
      {multiline ? (
        <textarea
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rows}
          className={INPUT_CLS + " resize-y"}
        />
      ) : (
        <input
          type={type}
          value={value ?? ""}
          onChange={(e) => onChange(type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)}
          placeholder={placeholder}
          className={INPUT_CLS + (mono ? " font-mono text-xs" : "")}
        />
      )}
    </div>
  );
}

export function TagEditor({ values = [], onChange, placeholder = "Add and press Enter..." }) {
  const [draft, setDraft] = React.useState("");
  const add = () => {
    const v = draft.trim();
    if (!v || values.includes(v)) return;
    onChange([...values, v]);
    setDraft("");
  };
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2">
        {values.length === 0 && <span className="text-xs text-muted-foreground italic">None yet</span>}
        {values.map((v) => (
          <span key={v} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">
            {v}
            <button onClick={() => onChange(values.filter((x) => x !== v))} className="hover:text-destructive">
              <X className="w-3 h-3" />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }}
          placeholder={placeholder}
          className={INPUT_CLS}
        />
        <button onClick={add} className="px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex items-center gap-1 flex-shrink-0">
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </div>
    </div>
  );
}

export function Stat({ label, value, hint }) {
  return (
    <div className="bg-muted/40 border border-border rounded-xl px-3 py-2.5">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">{label}</p>
      <p className="text-lg font-syne font-bold leading-tight">{value}</p>
      {hint && <p className="text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}