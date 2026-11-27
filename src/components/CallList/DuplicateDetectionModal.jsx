import { useState } from "react";
import { X, AlertCircle, Check } from "lucide-react";

export default function DuplicateDetectionModal({ duplicates, onConfirm, onCancel }) {
  const [selected, setSelected] = useState(new Set());

  const cleanPhoneNumber = (phone) => {
    return (phone || "").replace(/\D/g, "");
  };

  const toggleDuplicate = (index) => {
    const newSet = new Set(selected);
    if (newSet.has(index)) {
      newSet.delete(index);
    } else {
      newSet.add(index);
    }
    setSelected(newSet);
  };

  const handleConfirm = () => {
    const toImport = duplicates.map((group, i) => group[0]); // Import first of each group
    onConfirm(toImport);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border bg-orange-50 dark:bg-orange-950/20">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-orange-600" />
            <h2 className="text-lg font-syne font-bold">⚠️ Duplicate Phone Numbers Detected</h2>
          </div>
          <button onClick={onCancel} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {duplicates.map((group, groupIndex) => (
            <div key={groupIndex} className="border border-orange-200 dark:border-orange-900/30 rounded-xl overflow-hidden">
              <div className="bg-orange-50 dark:bg-orange-950/20 px-4 py-3 border-b border-orange-200 dark:border-orange-900/30">
                <p className="text-sm font-semibold text-orange-900 dark:text-orange-400">
                  {cleanPhoneNumber(group[0].phone)} — {group.length} duplicates found
                </p>
              </div>

              <div className="divide-y divide-border">
                {group.map((contact, i) => (
                  <div key={i} className="p-3 flex items-start gap-3 hover:bg-muted/30 transition-colors">
                    <input
                      type="checkbox"
                      checked={selected.has(`${groupIndex}-${i}`)}
                      onChange={() => toggleDuplicate(`${groupIndex}-${i}`)}
                      className="mt-1 w-4 h-4 rounded border-border text-primary focus:ring-2 focus:ring-primary/30 cursor-pointer"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium">{contact.name}</p>
                      <p className="text-xs text-muted-foreground">{contact.phone}</p>
                      {contact.company && <p className="text-xs text-muted-foreground">{contact.company}</p>}
                      {contact.email && <p className="text-xs text-muted-foreground">{contact.email}</p>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="border-t border-border p-4 bg-muted/30 flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted transition-colors"
          >
            Cancel Import
          </button>
          <button
            onClick={handleConfirm}
            className="flex-1 px-4 py-2.5 bg-orange-600 text-white rounded-xl text-sm font-medium hover:bg-orange-700 transition-colors flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            Continue Import
          </button>
        </div>
      </div>
    </div>
  );
}