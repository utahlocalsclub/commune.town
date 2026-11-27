import { useState } from "react";
import { X, Plus, Pencil, Trash2, Check, Columns } from "lucide-react";
import { useAllBoards, renameBoard, deleteBoard, addBoard } from "@/lib/kanbanColumns";

export default function PipelineManagerModal({ onClose, onChanged }) {
  const boards = useAllBoards();
  const [renamingKey, setRenamingKey] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [newName, setNewName] = useState("");
  const [showAdd, setShowAdd] = useState(false);

  const handleAdd = async () => {
    if (!newName.trim()) return;
    const key = newName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    const existing = boards.find(b => b.key === key);
    if (existing) { alert("A pipeline with that name already exists."); return; }
    await addBoard(key, newName.trim());
    setNewName("");
    setShowAdd(false);
    onChanged?.();
  };

  const handleRename = async (key) => {
    if (!renameValue.trim()) { setRenamingKey(null); return; }
    await renameBoard(key, renameValue.trim());
    setRenamingKey(null);
    setRenameValue("");
    onChanged?.();
  };

  const handleDelete = async (key, name) => {
    if (!confirm(`Delete "${name}"? Opportunities in it will remain in the database but won't be visible on the board.`)) return;
    await deleteBoard(key);
    onChanged?.();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md border border-border overflow-hidden max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <Columns className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-syne font-bold">Manage Pipelines</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-2 overflow-y-auto flex-1">
          {boards.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">No pipelines yet. Add one below.</p>
          )}
          {boards.map(b => (
            <div key={b.key} className="flex items-center gap-2 p-3 bg-muted/30 rounded-xl border border-border">
              {renamingKey === b.key ? (
                <>
                  <input
                    autoFocus
                    value={renameValue}
                    onChange={e => setRenameValue(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") handleRename(b.key); if (e.key === "Escape") setRenamingKey(null); }}
                    className="flex-1 px-2 py-1.5 bg-background border border-primary rounded-lg text-sm focus:outline-none"
                  />
                  <button onClick={() => handleRename(b.key)} className="p-1.5 text-green-600 hover:bg-green-50 dark:hover:bg-green-950/30 rounded-lg"><Check className="w-4 h-4" /></button>
                  <button onClick={() => setRenamingKey(null)} className="p-1.5 text-muted-foreground hover:bg-muted rounded-lg"><X className="w-4 h-4" /></button>
                </>
              ) : (
                <>
                  <span className="flex-1 text-sm font-medium">{b.name}</span>
                  <button onClick={() => { setRenamingKey(b.key); setRenameValue(b.name); }} className="p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg" title="Rename"><Pencil className="w-4 h-4" /></button>
                  <button onClick={() => handleDelete(b.key, b.name)} className="p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-lg" title="Delete"><Trash2 className="w-4 h-4" /></button>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="p-5 border-t border-border bg-muted/30">
          {showAdd ? (
            <div className="flex items-center gap-2">
              <input
                autoFocus
                value={newName}
                onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleAdd(); if (e.key === "Escape") { setShowAdd(false); setNewName(""); } }}
                placeholder="Pipeline name..."
                className="flex-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <button onClick={handleAdd} className="px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90"><Check className="w-4 h-4" /></button>
              <button onClick={() => { setShowAdd(false); setNewName(""); }} className="px-3 py-2 border border-border rounded-lg text-sm hover:bg-muted"><X className="w-4 h-4" /></button>
            </div>
          ) : (
            <button onClick={() => setShowAdd(true)} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border border-dashed border-border rounded-xl text-sm font-medium text-muted-foreground hover:text-foreground hover:border-primary hover:bg-primary/5 transition-all">
              <Plus className="w-4 h-4" /> Add Pipeline
            </button>
          )}
        </div>
      </div>
    </div>
  );
}