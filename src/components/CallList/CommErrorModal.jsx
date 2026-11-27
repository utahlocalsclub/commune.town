import { useState } from "react";
import { X, AlertTriangle, PhoneOff, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BadInfoPicker from "./BadInfoPicker";

const COMM_REASONS = [
  "Bad #",
  "Disconnected",
  "Wrong Number",
  "No Answer",
  "Number Not in Service",
  "Full Voicemail",
  "Phone Off",
  "Closed",
  "No Phone Listed",
  "Other",
];

export default function CommErrorModal({ contact, onClose, onSave }) {
  const [reason, setReason] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [badNumber, setBadNumber] = useState((contact.tags || []).includes("Bad #"));
  const [saving, setSaving] = useState(false);
  const [badInfo, setBadInfo] = useState([]);

  // Pre-fill from last comm_error activity log entry
  const lastError = (contact.activity_log || []).filter(e => e.type === "comm_error").pop();
  const [selectedReason, setSelectedReason] = useState(lastError?.details || "");

  const finalReason = reason === "Other" ? (customReason.trim() || "Other") : (reason || selectedReason || "");

  const handleSave = async () => {
    setSaving(true);
    if (badInfo.length && contact.id) {
      await base44.functions.invoke("findCorrectEmails", { contactId: contact.id, report: badInfo.map(({ kind, value }) => ({ kind, value })) }).catch(() => {});
    }
    await onSave({ reason: finalReason, badNumber: badNumber || badInfo.some(b => b.kind === "phone"), badInfo });
    setSaving(false);
    onClose();
  };

  const handleClear = async () => {
    setSaving(true);
    await onSave({ reason: "", badNumber: false, clear: true });
    setSaving(false);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-sm w-full border border-border max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-red-500" /> Communication Error
          </h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-muted-foreground">
            What's the problem communicating with <span className="font-medium text-foreground">{contact.name}</span>?
          </p>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Reason</label>
            <div className="flex flex-wrap gap-1.5">
              {COMM_REASONS.map(r => (
                <button key={r} onClick={() => { setReason(r === selectedReason ? "" : r); setSelectedReason(r === selectedReason ? "" : r); }}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${selectedReason === r ? "bg-red-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
                  {r === "Bad #" && <PhoneOff className="w-3 h-3 inline mr-1" />}{r}
                </button>
              ))}
            </div>
            {selectedReason === "Other" && (
              <input value={customReason} onChange={e => setCustomReason(e.target.value)} placeholder="Describe the problem..." className="w-full mt-2 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500/30" />
            )}
          </div>
          <BadInfoPicker contact={contact} selected={badInfo} onChange={setBadInfo} />
          <label className="flex items-center gap-2 text-sm cursor-pointer p-2.5 bg-red-50 dark:bg-red-950/20 rounded-lg border border-red-200 dark:border-red-900">
            <input type="checkbox" checked={badNumber} onChange={e => setBadNumber(e.target.checked)} className="w-4 h-4" />
            <span className="flex items-center gap-1"><PhoneOff className="w-3.5 h-3.5 text-red-500" /> Mark as Bad Number</span>
          </label>
        </div>
        <div className="flex gap-2 p-5 border-t border-border">
          {lastError && (
            <button onClick={handleClear} disabled={saving} className="px-3 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted text-muted-foreground">Clear</button>
          )}
          <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={!finalReason || saving} className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <AlertTriangle className="w-4 h-4" />} Save
          </button>
        </div>
      </div>
    </div>
  );
}