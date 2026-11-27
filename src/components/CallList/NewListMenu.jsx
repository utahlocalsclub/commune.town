import { useState } from "react";
import { X, Plus, Filter, ClipboardPaste, Wand2, FileSpreadsheet, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function NewListMenu({ onClose, onCreateEmpty, onImportCRM, onPaste, onAI, onFile }) {
  const [showEmptyForm, setShowEmptyForm] = useState(false);
  const [listName, setListName] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleCreateEmpty = async () => {
    if (!listName.trim()) return;
    setSubmitting(true);
    try {
      const newList = await base44.entities.CallListGroup.create({ name: listName, contact_ids: [], source: "manual" });
      onCreateEmpty?.(newList);
      setListName("");
    } finally {
      setSubmitting(false);
    }
  };

  const options = [
    { icon: Plus, label: "New Empty List", desc: "Start a blank list and add contacts later", onClick: () => setShowEmptyForm(true), color: "text-primary" },
    { icon: Filter, label: "Import from CRM", desc: "Filter existing contacts by industry, city, phase", onClick: onImportCRM, color: "text-blue-600" },
    { icon: ClipboardPaste, label: "Paste from Sheets", desc: "Copy rows from Excel / Google Sheets", onClick: onPaste, color: "text-green-600" },
    { icon: Wand2, label: "AI Extract", desc: "Paste unstructured text — AI builds the contact", onClick: onAI, color: "text-purple-600" },
    { icon: FileSpreadsheet, label: "Import from File", desc: "Upload a CSV or Excel file", onClick: onFile, color: "text-orange-600" },
  ];

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card shadow-2xl w-full max-w-md border border-border overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
          <h2 className="font-semibold text-base">New List</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>

        {showEmptyForm ? (
          <div className="p-5 space-y-3">
            <label className="text-xs font-medium text-muted-foreground block">List Name</label>
            <input
              value={listName}
              onChange={e => setListName(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleCreateEmpty()}
              placeholder="e.g. Monday Calls"
              disabled={submitting}
              autoFocus
              className="w-full px-3 py-2 bg-background border border-border text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50"
            />
            <div className="flex gap-2">
              <button onClick={() => setShowEmptyForm(false)} disabled={submitting} className="flex-1 px-3 py-2 border border-border text-sm font-medium hover:bg-muted disabled:opacity-50">Back</button>
              <button onClick={handleCreateEmpty} disabled={submitting || !listName.trim()} className="flex-1 px-3 py-2 bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5">
                {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Create List"}
              </button>
            </div>
          </div>
        ) : (
          <div className="p-2">
            {options.map((opt, i) => (
              <button key={i} onClick={opt.onClick} className="w-full flex items-center gap-3 px-3 py-3 text-left hover:bg-muted transition-colors border-b border-border last:border-b-0">
                <div className="w-8 h-8 rounded flex items-center justify-center bg-muted flex-shrink-0">
                  <opt.icon className={`w-4 h-4 ${opt.color}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{opt.label}</p>
                  <p className="text-xs text-muted-foreground truncate">{opt.desc}</p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}