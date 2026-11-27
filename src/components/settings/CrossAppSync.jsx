import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { RefreshCw, Loader2, Check, AlertCircle, ArrowRight, Building2 } from "lucide-react";
import { Link } from "react-router-dom";

const SALES_HQ_FIELDS = ["name","email","phone","mobile","company","job_position","role","street","street2","city","state","zip","country","website","linkedin","facebook","instagram","twitter","notes","priority","pipeline_phase","source","category","sub_industry","business_description","star_rating","google_maps_url","google_business_url","photo_url"];

export default function CrossAppSync() {
  const [entityName, setEntityName] = useState("Contact");
  const [dryRun, setDryRun] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  // Field mapping: Commune.town field -> Partner App field (persisted in localStorage)
  const [partnerFields, setUlcFields] = useState([]);
  const [fieldMap, setFieldMap] = useState(() => { try { return JSON.parse(localStorage.getItem("ulc_field_map")) || {}; } catch { return {}; } });
  const [loadingFields, setLoadingFields] = useState(false);
  const [fieldsError, setFieldsError] = useState("");
  const [showMapping, setShowMapping] = useState(false);

  const loadFields = async () => {
    setLoadingFields(true);
    setFieldsError("");
    try {
      const res = await base44.functions.invoke("syncContacts", { entityName, action: "fields" });
      setUlcFields(res.data?.fields || []);
    } catch (err) {
      const d = err?.response?.data || {};
      setFieldsError([d.error, d.url ? `URL: ${d.url}` : "", d.hint, d.details].filter(Boolean).join("\n") || err?.message || "Could not load fields");
    } finally {
      setLoadingFields(false);
    }
  };

  const setMap = (salesField, partnerField) => {
    const next = { ...fieldMap, [salesField]: partnerField };
    setFieldMap(next);
    localStorage.setItem("ulc_field_map", JSON.stringify(next));
  };

  const runSync = async () => {
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const res = await base44.functions.invoke("syncContacts", { entityName, dryRun, fieldMap });
      if (res.data?.error) {
        const parts = [res.data.error];
        if (res.data.url) parts.push(`URL: ${res.data.url}`);
        if (res.data.hint) parts.push(res.data.hint);
        if (res.data.details) parts.push(res.data.details);
        setError(parts.join("\n"));
      } else {
        setResult(res.data);
      }
    } catch (err) {
      const d = err?.response?.data || {};
      const parts = [];
      if (d.error) parts.push(d.error);
      if (d.url) parts.push(`URL: ${d.url}`);
      if (d.hint) parts.push(d.hint);
      if (d.details) parts.push(d.details);
      setError(parts.join("\n") || err?.message || "Sync failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm space-y-5">
      <div>
        <h2 className="font-syne font-bold text-lg flex items-center gap-2">
          <Building2 className="w-5 h-5 text-primary" /> Cross-App Sync — Partner App
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Pull contacts &amp; leads from your <strong>Partner App</strong> app into this CRM. Matches by email or phone — new records are created, existing ones are filled in (never overwritten). Imported contacts are tagged <code className="text-xs bg-muted px-1.5 py-0.5 rounded">from:Partner App</code>.
        </p>
      </div>

      <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl p-3 text-xs text-amber-700 dark:text-amber-400 space-y-1">
        <p><strong>Setup (one-time):</strong> this is configured with two app secrets — <code>PARTNER_API_KEY</code> (your Base44 account API key) and <code>PARTNER_APP_ID</code> (the Partner App app ID).</p>
        <p>Find the app ID in Partner App's editor → <strong>Dashboard → API</strong>; the code sample URL contains <code>apps/&lt;APP_ID&gt;/entities/…</code>.</p>
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Partner App entity to pull</label>
          <input
            value={entityName}
            onChange={e => setEntityName(e.target.value)}
            placeholder="Contact"
            className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
          <p className="text-[11px] text-muted-foreground mt-1">Use the exact entity name from Partner App (e.g. <code>Contact</code> or <code>Lead</code>).</p>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input type="checkbox" checked={dryRun} onChange={e => setDryRun(e.target.checked)} className="w-4 h-4" />
            <span className="text-sm font-medium">Dry run first (preview count, write nothing)</span>
          </label>
        </div>
      </div>

      {/* Field mapping */}
      <div className="border border-border rounded-xl p-4 space-y-3">
        <button onClick={() => { setShowMapping(s => { const n = !s; if (n && !partnerFields.length) loadFields(); return n; }); }} className="flex items-center justify-between w-full text-left">
          <span className="text-sm font-semibold">Configure field mapping (Commune.town ← Partner App)</span>
          <span className="text-xs text-muted-foreground">{showMapping ? "Hide" : "Show"}</span>
        </button>
        {showMapping && (
          <div className="space-y-2 pt-2 border-t border-border">
            <p className="text-xs text-muted-foreground">Map each Commune.town field to the matching field in Partner App. "Ignore" skips a field; unmapped Commune.town fields stay empty.</p>
            <button onClick={loadFields} disabled={loadingFields} className="flex items-center gap-2 text-xs bg-primary/10 text-primary px-3 py-1.5 rounded-lg hover:bg-primary/20">
              {loadingFields ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} {partnerFields.length ? "Reload Partner App fields" : "Load Partner App fields"}
            </button>
            {fieldsError && <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><span className="break-words whitespace-pre-line">{fieldsError}</span></div>}
            {partnerFields.length > 0 && (
              <div className="space-y-1.5 max-h-72 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2 text-[10px] font-semibold text-muted-foreground uppercase">
                  <span>Commune.town field</span><span>Partner App field</span>
                </div>
                {SALES_HQ_FIELDS.map(sf => (
                  <div key={sf} className="grid grid-cols-2 gap-2 items-center">
                    <span className="text-xs font-mono text-foreground truncate">{sf}</span>
                    <select value={fieldMap[sf] || ""} onChange={e => setMap(sf, e.target.value)} className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs">
                      <option value="">— Ignore —</option>
                      {partnerFields.map(uf => <option key={uf} value={uf}>{uf}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            )}
            {partnerFields.length === 0 && !loadingFields && !fieldsError && <p className="text-xs text-muted-foreground italic">Click "Load Partner App fields" — this requires a correct <code>PARTNER_APP_ID</code>.</p>}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={runSync}
          disabled={loading || !entityName.trim()}
          className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-all disabled:opacity-60"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          {dryRun ? "Preview Sync" : "Run Sync Now"}
        </button>
        {result && !dryRun && (
          <Link to="/contacts" className="flex items-center gap-1 text-sm text-primary hover:underline">
            View imported contacts <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2.5 rounded-xl">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span className="break-words">{error}</span>
        </div>
      )}

      {result && (
        <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900 rounded-xl p-4 space-y-2">
          <p className="flex items-center gap-2 text-sm font-semibold text-green-700 dark:text-green-400">
            <Check className="w-4 h-4" />
            {result.dryRun ? "Dry run complete — nothing was written" : "Sync complete"}
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
            <Stat label="Pulled from Partner App" value={result.pulled} />
            {!result.dryRun && <Stat label="Created" value={result.created} />}
            {!result.dryRun && <Stat label="Updated" value={result.updated} />}
            {!result.dryRun && <Stat label="Skipped" value={result.skipped} />}
          </div>
          {result.sample && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer hover:text-foreground">Sample record from Partner App</summary>
              <pre className="mt-2 bg-muted rounded-lg p-2 overflow-x-auto whitespace-pre-wrap break-words">{JSON.stringify(result.sample, null, 2).slice(0, 600)}</pre>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="bg-card rounded-lg p-2 border border-border text-center">
      <p className="text-xl font-bold">{value ?? 0}</p>
      <p className="text-[10px] text-muted-foreground uppercase">{label}</p>
    </div>
  );
}