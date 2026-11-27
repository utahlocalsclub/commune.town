import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, Save, Loader2, MapPin, Car, Utensils, Receipt, Upload, Trash2 } from "lucide-react";

const MILEAGE_RATE = 0.70;

export default function TaxRecordModal({ record, homeAddress, contacts, onClose, onSaved }) {
  const [form, setForm] = useState(record || { type: "mileage", date: new Date().toISOString().split("T")[0], description: "", amount: "", miles: "", from_address: "", to_address: "", notes: "", status: "pending" });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (record) setForm(record);
  }, [record]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      set("receipt_urls", [...(form.receipt_urls || []), file_url]);
    } catch (e) { console.error(e); }
    finally { setUploading(false); }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        ...form,
        amount: form.type !== "mileage" ? parseFloat(form.amount) || 0 : 0,
        miles: form.type === "mileage" ? parseFloat(form.miles) || 0 : 0,
        from_address: form.type === "mileage" ? (form.from_address || homeAddress) : "",
        tax_year: form.date ? new Date(form.date).getFullYear() : new Date().getFullYear(),
      };
      if (form.id) {
        await base44.entities.TaxRecord.update(form.id, payload);
      } else {
        await base44.entities.TaxRecord.create(payload);
      }
      onSaved?.();
      onClose();
    } catch (e) { console.error(e); alert("Failed to save: " + (e?.message || "")); }
    finally { setSaving(false); }
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h3 className="font-syne font-bold text-sm">{form.id ? "Edit Tax Record" : "New Tax Record"}</h3>
          <button onClick={onClose}><X className="w-4 h-4 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto flex-1">
          <div className="flex gap-1 bg-muted p-1 rounded-lg">
            {[
              { v: "mileage", icon: Car, label: "Mileage" },
              { v: "meals", icon: Utensils, label: "Meals" },
              { v: "expense", icon: Receipt, label: "Expense" },
            ].map(t => (
              <button key={t.v} onClick={() => set("type", t.v)} className={`flex-1 px-2 py-1.5 rounded-md text-xs font-medium flex items-center justify-center gap-1 ${form.type === t.v ? "bg-card shadow-sm" : "text-muted-foreground"}`}>
                <t.icon className="w-3 h-3" /> {t.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Date</label>
              <input type="date" value={form.date || ""} onChange={e => set("date", e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Status</label>
              <select value={form.status || "pending"} onChange={e => set("status", e.target.value)} className={inputCls}>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Description</label>
            <input value={form.description || ""} onChange={e => set("description", e.target.value)} placeholder="Business travel, client lunch..." className={inputCls} />
          </div>

          {form.type === "mileage" ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">From Address</label>
                  <input value={form.from_address || homeAddress} onChange={e => set("from_address", e.target.value)} placeholder="Home address..." className={inputCls} />
                </div>
                <div>
                  <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">To Address</label>
                  <input value={form.to_address || ""} onChange={e => set("to_address", e.target.value)} placeholder="Meeting location..." className={inputCls} />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Miles (round trip)</label>
                <input type="number" step="0.1" value={form.miles || ""} onChange={e => set("miles", e.target.value)} placeholder="0.0" className={inputCls} />
                {form.miles > 0 && <p className="text-[10px] text-green-600 mt-0.5">Deduction: ${(parseFloat(form.miles) * MILEAGE_RATE).toFixed(2)}</p>}
              </div>
            </>
          ) : (
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Amount $</label>
              <input type="number" step="0.01" value={form.amount || ""} onChange={e => set("amount", e.target.value)} placeholder="0.00" className={inputCls} />
              {form.type === "meals" && form.amount > 0 && <p className="text-[10px] text-amber-600 mt-0.5">Deductible (50%): ${(parseFloat(form.amount) * 0.5).toFixed(2)}</p>}
            </div>
          )}

          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Contact</label>
            <select value={form.contact_id || ""} onChange={e => { const c = contacts[e.target.value]; set("contact_id", e.target.value); if (c) set("contact_name", c.name); }} className={inputCls}>
              <option value="">— No contact —</option>
              {Object.values(contacts).filter(c => !c.archived).sort((a, b) => (a.name || "").localeCompare(b.name || "")).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Notes</label>
            <textarea value={form.notes || ""} onChange={e => set("notes", e.target.value)} rows={2} className={inputCls + " resize-none"} />
          </div>

          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase block mb-0.5">Receipts</label>
            <div className="flex flex-wrap gap-1.5">
              {(form.receipt_urls || []).map((url, i) => (
                <div key={i} className="relative w-12 h-12 rounded-lg border border-border overflow-hidden group">
                  <img src={url} alt="Receipt" className="w-full h-full object-cover" />
                  <button onClick={() => set("receipt_urls", (form.receipt_urls || []).filter((_, idx) => idx !== i))} className="absolute top-0 right-0 p-0.5 bg-destructive text-white rounded-bl opacity-0 group-hover:opacity-100"><Trash2 className="w-2.5 h-2.5" /></button>
                </div>
              ))}
              <label className="w-12 h-12 rounded-lg border-2 border-dashed border-border flex items-center justify-center cursor-pointer hover:bg-muted/30">
                {uploading ? <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" /> : <Upload className="w-3 h-3 text-muted-foreground" />}
                <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleUpload(f); }} />
              </label>
            </div>
          </div>
        </div>

        <div className="flex gap-2 p-4 border-t border-border bg-muted/30">
          <button onClick={onClose} className="flex-1 px-4 py-2 border border-border rounded-lg text-xs font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1.5">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
          </button>
        </div>
      </div>
    </div>
  );
}