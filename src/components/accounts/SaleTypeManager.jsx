import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAiExtract } from "@/lib/aiBackend";
import { X, Plus, Trash2, Upload, Loader2, Sparkles } from "lucide-react";

export default function SaleTypeManager({ onClose, onChanged }) {
  const [saleTypes, setSaleTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ name: "", description: "", default_commission_rate: "", fields_to_track: "" });
  const [extracting, setExtracting] = useState(false);

  const load = () => { setLoading(true); base44.entities.SaleType.list("-updated_date", 100).then(setSaleTypes).finally(() => setLoading(false)); };
  useEffect(() => { load(); }, []);

  const addSaleType = async () => {
    if (!form.name.trim()) return;
    await base44.entities.SaleType.create({ name: form.name.trim(), description: form.description, default_commission_rate: Number(form.default_commission_rate) || 0, fields_to_track: form.fields_to_track.split(",").map(s => s.trim()).filter(Boolean) });
    setForm({ name: "", description: "", default_commission_rate: "", fields_to_track: "" });
    onChanged?.(); load();
  };

  const removeSaleType = async (id) => { await base44.entities.SaleType.delete(id); onChanged?.(); load(); };

  const handleExtract = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setExtracting(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const res = await invokeAiExtract({
        file_url,
        json_schema: { type: "object", properties: { sale_types: { type: "array", items: { type: "object", properties: { name: { type: "string" }, description: { type: "string" }, default_commission_rate: { type: "number" }, fields_to_track: { type: "array", items: { type: "string" } } } } } } }
      });
      const list = res.output?.sale_types || [];
      for (const st of list) { if (st.name) await base44.entities.SaleType.create({ name: st.name, description: st.description || "", default_commission_rate: st.default_commission_rate || 0, fields_to_track: st.fields_to_track || [] }); }
      onChanged?.(); load();
    } finally { setExtracting(false); }
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-xl border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Sale Types / Company Offerings</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="p-3 bg-primary/5 border border-primary/20 rounded-xl">
            <p className="text-sm font-medium mb-1">Upload your offerings document</p>
            <p className="text-xs text-muted-foreground mb-2">AI will read it and create a sale type for each offering, tracking the fields each one needs.</p>
            <label className="flex items-center gap-2 px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium cursor-pointer hover:bg-primary/90 w-fit">
              {extracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} Upload & Extract
              <input type="file" className="hidden" onChange={handleExtract} disabled={extracting} />
            </label>
          </div>

          <div>
            <h3 className="text-sm font-semibold mb-2">Your Sale Types ({saleTypes.length})</h3>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : saleTypes.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">No sale types yet. Upload a doc or add one manually below.</p>
            ) : (
              <div className="space-y-1.5">
                {saleTypes.map(s => (
                  <div key={s.id} className="flex items-start justify-between gap-2 bg-muted/30 rounded-lg p-2.5 border border-border">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{s.name} {s.default_commission_rate ? <span className="text-xs text-muted-foreground">· {s.default_commission_rate}% commission</span> : null}</p>
                      {s.description && <p className="text-xs text-muted-foreground truncate">{s.description}</p>}
                      {s.fields_to_track?.length > 0 && <p className="text-[10px] text-muted-foreground">Tracks: {s.fields_to_track.join(", ")}</p>}
                    </div>
                    <button onClick={() => removeSaleType(s.id)} className="p-1 text-muted-foreground hover:text-destructive flex-shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-3 space-y-2">
            <h3 className="text-sm font-semibold">Add Sale Type Manually</h3>
            <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Sale type name (e.g. Annual Membership)" className={inputCls} />
            <input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="Description" className={inputCls} />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" value={form.default_commission_rate} onChange={e => setForm(f => ({ ...f, default_commission_rate: e.target.value }))} placeholder="Default commission %" className={inputCls} />
              <input value={form.fields_to_track} onChange={e => setForm(f => ({ ...f, fields_to_track: e.target.value }))} placeholder="Fields to track (comma-separated)" className={inputCls} />
            </div>
            <button onClick={addSaleType} disabled={!form.name.trim()} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2"><Plus className="w-4 h-4" /> Add Sale Type</button>
          </div>
        </div>
      </div>
    </div>
  );
}