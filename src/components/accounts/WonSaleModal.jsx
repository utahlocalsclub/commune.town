import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { X, Loader2, Upload, Sparkles, FileText, DollarSign } from "lucide-react";

export default function WonSaleModal({ opportunity, contact, onClose, onSaved }) {
  const [saleTypes, setSaleTypes] = useState([]);
  const [form, setForm] = useState({
    sale_type: "", custom_sale_type: "",
    sale_amount: opportunity?.expected_revenue || "",
    commission_rate: "", commission_amount: "",
    contract_start_date: "", contract_end_date: "",
    items_included: "", contract_file_url: "",
  });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);

  useEffect(() => { base44.entities.SaleType.list("-updated_date", 100).then(setSaleTypes).catch(() => {}); }, []);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const handleUpload = async (e) => {
    const file = e.target.files?.[0]; if (!file) return;
    setUploading(true);
    try { const { file_url } = await base44.integrations.Core.UploadFile({ file }); set("contract_file_url", file_url); } finally { setUploading(false); }
  };

  const aiAssist = async () => {
    setAiLoading(true);
    try {
      const offerings = saleTypes.map(s => `- ${s.name}: ${s.description || ""} (default commission ${s.default_commission_rate || 0}%)`).join("\n");
      const res = await invokeAi({
        prompt: `You are helping record a won sale. Based on the company's offerings and the deal info, suggest sale details as JSON.\n\nOfferings:\n${offerings || "(none uploaded yet)"}\n\nDeal: ${opportunity?.name || ""}\nContact: ${contact?.name || ""} · ${contact?.company || ""}\nExpected revenue: ${opportunity?.expected_revenue || "unknown"}\n\nReturn JSON: sale_type (pick from offerings if possible), sale_amount (number), commission_rate (number percent), commission_amount (number), items_included (string: what was sold), contract_start_date (YYYY-MM-DD), contract_end_date (YYYY-MM-DD, ~12 months out if unknown).`,
        response_json_schema: { type: "object", properties: { sale_type: { type: "string" }, sale_amount: { type: "number" }, commission_rate: { type: "number" }, commission_amount: { type: "number" }, items_included: { type: "string" }, contract_start_date: { type: "string" }, contract_end_date: { type: "string" } } }
      });
      setForm(f => ({ ...f, ...res, custom_sale_type: res.sale_type && !saleTypes.find(s => s.name === res.sale_type) ? res.sale_type : f.custom_sale_type, sale_type: saleTypes.find(s => s.name === res.sale_type) ? res.sale_type : "__custom" }));
    } finally { setAiLoading(false); }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const saleType = form.sale_type === "__custom" ? form.custom_sale_type : form.sale_type;
      const saleAmount = Number(form.sale_amount) || 0;
      const commAmount = Number(form.commission_amount) || Math.round(saleAmount * (Number(form.commission_rate || 0) / 100));
      let account = null;
      if (contact?.account_id) { try { account = await base44.entities.Account.get(contact.account_id); } catch {} }
      if (!account && contact?.company) { const existing = await base44.entities.Account.filter({ name: contact.company }); account = existing?.[0]; }
      const payload = {
        name: account?.name || contact?.company || contact?.name || opportunity?.name,
        status: "active",
        revenue: saleAmount,
        sale_amount: saleAmount,
        commission_amount: commAmount,
        commission_rate: Number(form.commission_rate) || 0,
        contract_start_date: form.contract_start_date || null,
        contract_end_date: form.contract_end_date || null,
        contract_file_url: form.contract_file_url,
        sale_type: saleType || "",
        items_included: form.items_included,
        sale_date: new Date().toISOString(),
        opportunity_id: opportunity?.id || "",
        industry: account?.industry || contact?.category || (contact?.industries || [])[0] || "",
        website: account?.website || contact?.website || "",
        phone: account?.phone || contact?.phone || "",
        email: account?.email || contact?.email || "",
        city: account?.city || contact?.city || "",
        state: account?.state || contact?.state || "",
        country: account?.country || contact?.country || "",
      };
      if (account) await base44.entities.Account.update(account.id, payload);
      else account = await base44.entities.Account.create(payload);
      if (contact && !contact.account_id) { try { await base44.entities.Contact.update(contact.id, { account_id: account.id }); } catch {} }
      if (opportunity) { try { await base44.entities.Opportunity.update(opportunity.id, { expected_revenue: saleAmount, status: "won" }); } catch {} }
      onSaved?.(account);
      onClose();
    } finally { setSaving(false); }
  };

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border bg-emerald-50 dark:bg-emerald-950/20">
          <div>
            <h2 className="font-syne font-bold text-lg flex items-center gap-2">🎉 Won! Record the Sale</h2>
            <p className="text-xs text-muted-foreground">{opportunity?.name} · {contact?.name || contact?.company || ""}</p>
          </div>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto">
          <button onClick={aiAssist} disabled={aiLoading} className="w-full px-3 py-2 bg-primary/10 text-primary rounded-lg text-sm font-medium hover:bg-primary/20 flex items-center justify-center gap-2 disabled:opacity-50">
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} AI Assist — fill from offerings
          </button>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Sale Type</label>
            <div className="flex gap-2">
              <select value={form.sale_type} onChange={e => set("sale_type", e.target.value)} className={inputCls}>
                <option value="">Select...</option>
                {saleTypes.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                <option value="__custom">+ Custom</option>
              </select>
              {form.sale_type === "__custom" && <input value={form.custom_sale_type} onChange={e => set("custom_sale_type", e.target.value)} placeholder="Custom sale type" className={inputCls} />}
            </div>
            {saleTypes.length === 0 && <p className="text-[10px] text-amber-600 mt-1">No sale types yet — add them in Accounts → Upload Offerings Doc.</p>}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Sale Amount ($)</label>
              <input type="number" value={form.sale_amount} onChange={e => set("sale_amount", e.target.value)} placeholder="0" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Commission Rate (%)</label>
              <input type="number" value={form.commission_rate} onChange={e => set("commission_rate", e.target.value)} placeholder="0" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Commission Amount ($)</label>
              <input type="number" value={form.commission_amount} onChange={e => set("commission_amount", e.target.value)} placeholder="auto from rate" className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Sale Date</label>
              <input type="date" value={form.contract_start_date} onChange={e => set("contract_start_date", e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Contract End Date</label>
              <input type="date" value={form.contract_end_date} onChange={e => set("contract_end_date", e.target.value)} className={inputCls} />
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">What was included in the sale</label>
            <textarea value={form.items_included} onChange={e => set("items_included", e.target.value)} rows={2} placeholder="e.g. 12-month membership, 2 events, digital ads package..." className={inputCls + " resize-none"} />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Contract (upload signed copy)</label>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-2 px-3 py-2 bg-background border border-border rounded-lg text-sm cursor-pointer hover:bg-muted flex-1">
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                <span className="truncate">{form.contract_file_url ? "Contract uploaded ✓" : "Upload contract"}</span>
                <input type="file" className="hidden" onChange={handleUpload} />
              </label>
              {form.contract_file_url && <a href={form.contract_file_url} target="_blank" rel="noreferrer" className="p-2 border border-border rounded-lg hover:bg-muted"><FileText className="w-4 h-4" /></a>}
            </div>
          </div>
        </div>

        <div className="flex gap-2 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} disabled={saving} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm font-medium hover:bg-muted disabled:opacity-50">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2.5 bg-emerald-600 text-white rounded-lg text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />} Save Sale & Create Account
          </button>
        </div>
      </div>
    </div>
  );
}