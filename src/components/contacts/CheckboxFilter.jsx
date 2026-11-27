import { useState } from "react";
import { ChevronDown, X, CheckSquare, Square, Search } from "lucide-react";

/**
 * Multi-select checkbox filter dropdown
 * options: [{ value, label, count }]
 * selected: Set of values
 * onToggle: (value) => void
 * onClear: () => void
 */
export default function CheckboxFilter({ label, icon: Icon, options, selected, onToggle, onClear }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const activeCount = selected.size;

  const filtered = options.filter(o => o.label.toLowerCase().includes(search.toLowerCase()));

  const toggleAll = () => {
    if (filtered.every(o => selected.has(o.value))) {
      filtered.forEach(o => { if (selected.has(o.value)) onToggle(o.value); });
    } else {
      filtered.forEach(o => { if (!selected.has(o.value)) onToggle(o.value); });
    }
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors w-full justify-between ${activeCount > 0 ? "bg-primary/10 text-primary border-primary/30" : "bg-background border-border text-muted-foreground hover:text-foreground"}`}
      >
        <span className="flex items-center gap-1.5 truncate">
          {Icon && <Icon className="w-3.5 h-3.5 flex-shrink-0" />}
          <span className="truncate">{label}</span>
        </span>
        <span className="flex items-center gap-1 flex-shrink-0">
          {activeCount > 0 && <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-primary text-white">{activeCount}</span>}
          <ChevronDown className="w-3.5 h-3.5" />
        </span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => { setOpen(false); setSearch(""); }} />
          <div className="absolute z-40 mt-1 bg-card border border-border rounded-xl shadow-2xl w-64 max-h-80 flex flex-col">
            <div className="p-2 border-b border-border">
              <div className="relative">
                <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-muted-foreground" />
                <input
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder={`Search ${label}...`}
                  className="w-full pl-7 pr-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-primary/30"
                />
              </div>
            </div>
            <div className="flex items-center justify-between px-2 py-1 border-b border-border text-xs">
              <button onClick={toggleAll} className="text-primary hover:underline font-medium">
                {filtered.every(o => selected.has(o.value)) ? "Uncheck All" : "Check All"}
              </button>
              {activeCount > 0 && <button onClick={onClear} className="text-muted-foreground hover:text-destructive">Clear</button>}
            </div>
            <div className="overflow-y-auto flex-1">
              {filtered.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-4">No options</p>
              ) : filtered.map(opt => (
                <button
                  key={opt.value}
                  onClick={() => onToggle(opt.value)}
                  className={`w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-muted/50 text-left ${selected.has(opt.value) ? "bg-primary/5" : ""}`}
                >
                  {selected.has(opt.value) ? <CheckSquare className="w-3.5 h-3.5 text-primary flex-shrink-0" /> : <Square className="w-3.5 h-3.5 text-muted-foreground/50 flex-shrink-0" />}
                  <span className="truncate flex-1">{opt.label}</span>
                  {opt.count != null && <span className="text-muted-foreground text-[10px] flex-shrink-0">{opt.count}</span>}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}