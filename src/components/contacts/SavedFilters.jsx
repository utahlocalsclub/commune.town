import { useState } from "react";
import { Bookmark, Save, Trash2, ChevronDown, Check, Star } from "lucide-react";

const STORAGE_KEY = "contactsSavedFilters_v1";
export const DEFAULT_PRESET = "Default";

/** The saved Default layout — loaded automatically each time the Contacts page opens. */
export function getDefaultPreset() {
  try { return (JSON.parse(localStorage.getItem(STORAGE_KEY)) || {})[DEFAULT_PRESET] || null; } catch { return null; }
}

function loadPresets() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
}
function savePresets(presets) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(presets));
}

/**
 * SavedFilters — save and recall filter combinations on the Contacts page.
 * Stores filter state (search, sort, all filter Sets) as named presets in localStorage.
 */
export default function SavedFilters({ currentFilters, currentColumns, currentWidths, onLoadFilters, onLoadColumns }) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const [presets, setPresets] = useState(loadPresets);

  const presetNames = Object.keys(presets).filter(k => k !== "_active").sort((a, b) => (a === DEFAULT_PRESET ? -1 : b === DEFAULT_PRESET ? 1 : 0));
  const activeName = presets._active || null;

  const refresh = () => setPresets(loadPresets());

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const updated = { ...presets, [trimmed]: { ...currentFilters, _columns: currentColumns, _widths: currentWidths }, _active: trimmed };
    savePresets(updated);
    setPresets(updated);
    setName("");
    setSaving(false);
  };

  // Save the current columns + widths (+ filters) as the Default layout the
  // Contacts page auto-loads on every open.
  const handleSaveDefault = () => {
    const updated = { ...presets, [DEFAULT_PRESET]: { ...currentFilters, _columns: currentColumns, _widths: currentWidths } };
    savePresets(updated);
    setPresets(updated);
    setOpen(false);
  };

  const handleLoad = (presetName) => {
    const preset = presets[presetName];
    if (preset) {
      const { _columns, _widths, ...filters } = preset;
      if (onLoadFilters) onLoadFilters(filters);
      if (onLoadColumns && _columns) onLoadColumns(_columns, _widths || {});
    }
    const updated = { ...presets, _active: presetName };
    savePresets(updated);
    setPresets(updated);
    setOpen(false);
  };

  const handleDelete = (presetName) => {
    const updated = { ...presets };
    delete updated[presetName];
    if (updated._active === presetName) delete updated._active;
    savePresets(updated);
    setPresets(updated);
  };

  const handleClear = () => {
    const updated = { ...presets };
    delete updated._active;
    savePresets(updated);
    setPresets(updated);
  };

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${open ? "bg-primary text-white border-primary" : "bg-background border-border text-muted-foreground hover:text-foreground"}`}
      >
        <Bookmark className="w-3.5 h-3.5" />
        {activeName ? <span className="max-w-[100px] truncate">{activeName}</span> : "Saved Lists"}
        <ChevronDown className="w-3 h-3" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => { setOpen(false); setSaving(false); }} />
          <div className="absolute z-40 right-0 mt-1 bg-card border border-border rounded-xl shadow-2xl w-64 max-h-96 flex flex-col">
            {/* Save current */}
            <div className="p-3 border-b border-border">
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-1.5">Save Current Filters</p>
              {saving ? (
                <div className="flex items-center gap-2">
                  <input
                    value={name}
                    onChange={e => setName(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") handleSave(); if (e.key === "Escape") setSaving(false); }}
                    placeholder="List name..."
                    autoFocus
                    className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-primary/30"
                  />
                  <button onClick={handleSave} disabled={!name.trim()} className="px-2 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1">
                    <Save className="w-3 h-3" />
                  </button>
                  <button onClick={() => setSaving(false)} className="px-2 py-1.5 border border-border rounded-lg text-xs hover:bg-muted">Cancel</button>
                </div>
              ) : (
                <button onClick={() => setSaving(true)} className="w-full flex items-center gap-1.5 px-2 py-1.5 bg-primary/10 text-primary rounded-lg text-xs font-medium hover:bg-primary/20">
                  <Save className="w-3.5 h-3.5" /> Save current filters as...
                </button>
              )}
              <button onClick={handleSaveDefault} className="w-full flex items-center gap-1.5 px-2 py-1.5 mt-1.5 bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900 rounded-lg text-xs font-medium hover:bg-amber-100 dark:hover:bg-amber-900/30">
                <Star className="w-3.5 h-3.5" /> Save current layout as Default
              </button>
              <p className="text-[10px] text-muted-foreground mt-1">The Default layout loads automatically each time the Contacts page opens.</p>
            </div>

            {/* Saved presets */}
            {presetNames.length > 0 && (
              <div className="p-3 border-b border-border">
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-xs font-semibold text-muted-foreground uppercase">Saved Lists</p>
                  {activeName && <button onClick={handleClear} className="text-xs text-muted-foreground hover:text-foreground">Clear active</button>}
                </div>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {presetNames.map(presetName => (
                    <div key={presetName} className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-xs ${activeName === presetName ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"}`}>
                      <button onClick={() => handleLoad(presetName)} className="flex-1 text-left truncate flex items-center gap-1.5">
                        {activeName === presetName && <Check className="w-3 h-3 flex-shrink-0" />}
                        {presetName}
                      </button>
                      {presetName !== DEFAULT_PRESET && <button onClick={() => handleDelete(presetName)} className="p-0.5 text-muted-foreground hover:text-destructive flex-shrink-0"><Trash2 className="w-3 h-3" /></button>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {presetNames.length === 0 && (
              <div className="p-3 text-center text-xs text-muted-foreground">No saved lists yet. Apply filters and save them above.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}