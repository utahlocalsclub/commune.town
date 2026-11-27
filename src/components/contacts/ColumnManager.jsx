import { useState } from "react";
import { Settings2, Plus, Save, Trash2, Check, Maximize2 } from "lucide-react";
import { ALL_COLUMNS, getSavedViewNames, saveViewConfig, deleteView, getViewConfig } from "@/lib/contactColumns";

/**
 * Column manager dropdown - add/remove columns, adjust widths, save/load views
 */
export default function ColumnManager({ activeView, columns, colWidths, onSetWidth, onAutoFit, onChangeView, onToggleColumn, onLoadView, onSaveView, onResetToStandard }) {
  const [open, setOpen] = useState(false);
  const [newViewName, setNewViewName] = useState("");
  const [savedViews, setSavedViews] = useState(getSavedViewNames());
  const [widthTab, setWidthTab] = useState(false);

  const refreshViews = () => setSavedViews(getSavedViewNames());

  const handleSaveView = () => {
    const name = newViewName.trim();
    if (!name) return;
    if (onSaveView) onSaveView(name);
    setNewViewName("");
    refreshViews();
    onChangeView(name);
  };

  const handleLoadView = (name) => {
    const config = getViewConfig(name);
    onChangeView(name);
    if (onLoadView) onLoadView(config.columns, config.widths || {}, config.filters);
    setOpen(false);
  };

  const handleDeleteView = (name) => {
    deleteView(name);
    refreshViews();
    if (activeView === name) onResetToStandard();
  };

  const availableToAdd = ALL_COLUMNS.filter(c => c.removable && !columns.includes(c.key));
  const removableColumns = ALL_COLUMNS.filter(c => c.removable && columns.includes(c.key));
  const widthableColumns = ALL_COLUMNS.filter(c => columns.includes(c.key) && c.key !== "select");

  return (
    <div className="relative">
      <button
        onClick={() => setOpen(!open)}
        className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${open ? "bg-primary text-white border-primary" : "bg-background border-border text-muted-foreground hover:text-foreground"}`}
      >
        <Settings2 className="w-3.5 h-3.5" />
        Columns
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute z-40 right-0 mt-1 bg-card border border-border rounded-xl shadow-2xl w-80 max-h-[32rem] flex flex-col">
            {/* Tabs: Columns / Widths */}
            <div className="flex border-b border-border">
              <button onClick={() => setWidthTab(false)} className={`flex-1 px-3 py-2.5 text-xs font-semibold uppercase ${!widthTab ? "text-primary border-b-2 border-primary" : "text-muted-foreground"}`}>Columns</button>
              <button onClick={() => setWidthTab(true)} className={`flex-1 px-3 py-2.5 text-xs font-semibold uppercase ${widthTab ? "text-primary border-b-2 border-primary" : "text-muted-foreground"}`}>Widths</button>
            </div>

            <div className="overflow-y-auto flex-1">
              {/* WIDTHS TAB */}
              {widthTab ? (
                <div className="p-3 space-y-3">
                  <p className="text-xs text-muted-foreground">Slide to adjust each column's width. Click ↕ to auto-fit to content.</p>
                  {widthableColumns.map(col => {
                    const w = colWidths?.[col.key] || col.defaultWidth;
                    return (
                      <div key={col.key} className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium truncate">{col.label}</span>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="text-[10px] text-muted-foreground font-mono w-8 text-right">{Math.round(w)}px</span>
                            <button
                              onClick={() => onAutoFit?.(col.key)}
                              className="p-1 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded"
                              title="Auto-fit to content"
                            >
                              <Maximize2 className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => onSetWidth?.(col.key, col.defaultWidth)}
                              className="text-[10px] text-muted-foreground hover:text-primary px-1"
                              title="Reset to default"
                            >↺</button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={40}
                          max={500}
                          step={5}
                          value={w}
                          onChange={e => onSetWidth?.(col.key, Number(e.target.value))}
                          className="w-full accent-primary cursor-pointer"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <>
                  {/* Current view */}
                  <div className="p-3 border-b border-border">
                    <p className="text-xs font-semibold text-muted-foreground uppercase mb-1.5">Current View</p>
                    <div className="flex items-center gap-2">
                      <input
                        value={newViewName || activeView}
                        onChange={e => setNewViewName(e.target.value)}
                        placeholder="View name..."
                        className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-primary/30"
                      />
                      <button onClick={handleSaveView} disabled={!newViewName.trim()} className="px-2 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-1">
                        <Save className="w-3 h-3" /> Save
                      </button>
                    </div>
                  </div>

                  {/* Saved views */}
                  {savedViews.length > 0 && (
                    <div className="p-3 border-b border-border">
                      <p className="text-xs font-semibold text-muted-foreground uppercase mb-1.5">Saved Views</p>
                      <div className="space-y-1 max-h-32 overflow-y-auto">
                        <button onClick={() => { onResetToStandard(); setOpen(false); }} className={`w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs ${activeView === "Standard" ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"}`}>
                          <span>Standard</span>
                          {activeView === "Standard" && <Check className="w-3 h-3" />}
                        </button>
                        {savedViews.map(name => (
                          <div key={name} className={`flex items-center justify-between px-2 py-1.5 rounded-lg text-xs ${activeView === name ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"}`}>
                            <button onClick={() => handleLoadView(name)} className="flex-1 text-left truncate">{name}</button>
                            <button onClick={() => handleDeleteView(name)} className="p-0.5 text-muted-foreground hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Active columns (removable) */}
                  <div className="p-3 border-b border-border">
                    <p className="text-xs font-semibold text-muted-foreground uppercase mb-1.5">Active Columns ({removableColumns.length})</p>
                    <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                      {removableColumns.map(col => (
                        <button key={col.key} onClick={() => onToggleColumn(col.key)} className="flex items-center gap-1 px-2 py-1 bg-primary/10 text-primary rounded-lg text-xs hover:bg-destructive/10 hover:text-destructive">
                          {col.label} <Trash2 className="w-2.5 h-2.5" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Available columns to add */}
                  <div className="p-3">
                    <p className="text-xs font-semibold text-muted-foreground uppercase mb-1.5">Add Columns ({availableToAdd.length})</p>
                    {availableToAdd.length === 0 ? (
                      <p className="text-xs text-muted-foreground">All columns active</p>
                    ) : (
                      <div className="flex flex-wrap gap-1 max-h-32 overflow-y-auto">
                        {availableToAdd.map(col => (
                          <button key={col.key} onClick={() => onToggleColumn(col.key)} className="flex items-center gap-1 px-2 py-1 bg-muted text-muted-foreground rounded-lg text-xs hover:bg-primary/10 hover:text-primary">
                            <Plus className="w-2.5 h-2.5" /> {col.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}