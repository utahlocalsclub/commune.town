import { useState } from "react";
import { X, Mail, Phone, Users, FileText, CheckSquare } from "lucide-react";
import { base44 } from "@/api/base44Client";

const TYPES = [
  { label: "To Do", value: "task", icon: CheckSquare },
  { label: "Email", value: "email", icon: Mail },
  { label: "Call", value: "call", icon: Phone },
  { label: "Meeting", value: "meeting", icon: Users },
  { label: "Document", value: "document", icon: FileText },
];

export default function ScheduleActivityModal({ leadId, onClose, onSave }) {
  const [type, setType] = useState("task");
  const [dueDate, setDueDate] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!dueDate) return;
    setSaving(true);
    try {
      await base44.entities.Activity.create({
        type,
        subject: `${type.charAt(0).toUpperCase() + type.slice(1)} - ${new Date(dueDate).toLocaleDateString()}`,
        description: notes,
        status: "planned",
        due_date: new Date(dueDate).toISOString(),
        lead_id: leadId,
        owner: assignedTo,
      });
      onSave?.();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const selectedIcon = TYPES.find(t => t.value === type)?.icon;
  const Icon = selectedIcon;

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Schedule Activity</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Type tabs */}
          <div className="flex gap-2 flex-wrap">
            {TYPES.map(t => {
              const TIcon = t.icon;
              return (
                <button
                  key={t.value}
                  onClick={() => setType(t.value)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                    type === t.value
                      ? "bg-primary text-white"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <TIcon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Summary section header */}
          <div className="flex gap-2 border-b border-border">
            <button className="px-3 py-2 text-xs font-medium border-b-2 border-primary text-primary">Summary</button>
            <button className="px-3 py-2 text-xs font-medium text-muted-foreground border-b-2 border-transparent">{TYPES.find(t => t.value === type)?.label}</button>
          </div>

          {/* Fields */}
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Due Date</label>
              <input
                type="date"
                value={dueDate}
                onChange={e => setDueDate(e.target.value)}
                className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Assigned to</label>
              <input
                value={assignedTo}
                onChange={e => setAssignedTo(e.target.value)}
                placeholder="Name or email"
                className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Note</label>
              <textarea
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Log a note..."
                rows={3}
                className="w-full px-3 py-2 bg-background border border-border rounded-xl text-xs focus:outline-none resize-none"
              />
            </div>
          </div>
        </div>

        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted transition-colors">
            Discard
          </button>
          <button onClick={() => { setType("task"); setDueDate(""); setAssignedTo(""); setNotes(""); }} className="flex-1 px-4 py-2 rounded-xl border border-border text-xs font-medium hover:bg-muted transition-colors">
            Mark Done
          </button>
          <button
            onClick={handleSave}
            disabled={!dueDate || saving}
            className="flex-1 px-4 py-2 bg-primary text-white rounded-xl text-xs font-medium hover:bg-primary/90 disabled:opacity-50 transition-colors"
          >
            {saving ? "Saving..." : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}