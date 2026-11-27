import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, RefreshCw, Upload, Download, CheckCircle2, AlertCircle, Loader2, ExternalLink } from "lucide-react";
import SyncPreviewModal from "./SyncPreviewModal";

export default function OdooSyncModal({ onClose, onDone }) {
  const [form, setForm] = useState({
    odoo_url: localStorage.getItem("odoo_url") || "",
    odoo_db: localStorage.getItem("odoo_db") || "",
    odoo_username: localStorage.getItem("odoo_username") || "",
    odoo_password: "",
  });
  const [loading, setLoading] = useState(null); // "pull" | "push" | null
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [syncPreview, setSyncPreview] = useState(null);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const savePrefs = () => {
    localStorage.setItem("odoo_url", form.odoo_url);
    localStorage.setItem("odoo_db", form.odoo_db);
    localStorage.setItem("odoo_username", form.odoo_username);
  };

  const sync = async (action) => {
    if (!form.odoo_url || !form.odoo_db || !form.odoo_username || !form.odoo_password) {
      setError("Please fill in all Odoo connection fields.");
      return;
    }
    setLoading(action);
    setError("");
    setResult(null);
    savePrefs();
    try {
      // Pull uses preview mode first so the user can review what would be synced
      const res = await base44.functions.invoke("odooSync", { action, ...form, ...(action === "pull_contacts" ? { preview: true } : {}) });
      if (res.data?.preview) {
        setSyncPreview(res.data);
      } else if (res.data?.success) {
        setResult(res.data.summary);
        onDone?.();
      } else {
        setError(res.data?.error || "Sync failed. Check your credentials and Odoo URL.");
      }
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Sync failed. Check your credentials and Odoo URL.");
    } finally {
      setLoading(null);
    }
  };

  if (syncPreview) {
    return <SyncPreviewModal type="odoo" data={syncPreview} onClose={() => setSyncPreview(null)} onDone={(imported) => { setSyncPreview(null); setResult(`Imported ${imported || 0} records from Odoo.`); onDone?.(); }} />;
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border overflow-hidden" onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-[#714B67]/10 flex items-center justify-center">
              <RefreshCw className="w-4 h-4 text-[#714B67]" />
            </div>
            <h2 className="font-syne font-bold text-lg">Odoo Sync</h2>
          </div>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-4">
          <div className="bg-muted/50 rounded-xl p-3 text-xs text-muted-foreground">
            Connects to your Odoo instance via JSON-RPC. Make sure your Odoo user has CRM and Contacts access.{" "}
            <a href="https://www.odoo.com/documentation/17.0/developer/reference/external_api.html" target="_blank" rel="noreferrer" className="text-primary hover:underline inline-flex items-center gap-0.5">Odoo API docs <ExternalLink className="w-3 h-3" /></a>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Odoo URL</label>
              <input value={form.odoo_url} onChange={e => set("odoo_url", e.target.value)}
                placeholder="https://yourcompany.odoo.com"
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Database Name</label>
              <input value={form.odoo_db} onChange={e => set("odoo_db", e.target.value)}
                placeholder="yourcompany"
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Username / Email</label>
              <input value={form.odoo_username} onChange={e => set("odoo_username", e.target.value)}
                placeholder="admin@yourcompany.com"
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div className="col-span-2">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1">Password / API Key</label>
              <input type="password" value={form.odoo_password} onChange={e => set("odoo_password", e.target.value)}
                placeholder="Your Odoo password or API key"
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 text-destructive text-sm bg-destructive/10 px-3 py-2.5 rounded-xl">
              <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{error}
            </div>
          )}

          {result && (
            <div className="flex items-start gap-2 text-green-700 text-sm bg-green-50 px-3 py-2.5 rounded-xl border border-green-200">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />{result}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button onClick={() => sync("pull_contacts")} disabled={!!loading}
              className="flex items-center justify-center gap-2 py-3 bg-[#714B67] text-white rounded-xl text-sm font-medium hover:bg-[#714B67]/90 disabled:opacity-60 transition-all">
              {loading === "pull_contacts" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Pull from Odoo
            </button>
            <button onClick={() => sync("push_contacts")} disabled={!!loading}
              className="flex items-center justify-center gap-2 py-3 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-60 transition-all">
              {loading === "push_contacts" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
              Push to Odoo
            </button>
          </div>

          <div className="text-xs text-muted-foreground bg-muted rounded-xl p-3 space-y-1">
            <p><strong>Pull from Odoo</strong> — Imports all companies, contacts &amp; CRM leads from Odoo. Won't overwrite existing synced records.</p>
            <p><strong>Push to Odoo</strong> — Exports new companies &amp; contacts (not yet in Odoo) from this app to your Odoo instance.</p>
          </div>
        </div>
      </div>
    </div>
  );
}