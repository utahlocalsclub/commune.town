import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { fetchAllContacts } from "@/lib/allContacts";
import { invokeAiExtract } from "@/lib/aiBackend";
import { Upload, X, Loader2, AlertCircle, Check, FileSpreadsheet } from "lucide-react";
import { IMPORT_FIELDS, autoMapFields, buildImportJsonSchema } from "@/lib/importFields";

export default function CallListImportModal({ onClose, onImported }) {
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(null);
  const [fieldMap, setFieldMap] = useState({});
  const [result, setResult] = useState(null);

  const normalizePhone = (p) => (p || "").replace(/\D/g, "").slice(-10);

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;

    const fileName = f.name.toLowerCase();
    if (![".csv", ".xlsx", ".xls"].some(ext => fileName.endsWith(ext))) {
      setError("Please upload a CSV or Excel file (.csv, .xlsx, .xls)");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file: f });

      const extracted = await invokeAiExtract({
        file_url,
        json_schema: buildImportJsonSchema(),
      });

      if (extracted.status !== "success") {
        throw new Error(extracted.details || "Failed to parse file");
      }

      const rows = Array.isArray(extracted.output) ? extracted.output : [extracted.output];
      if (!rows || rows.length === 0) {
        setError("No data found in file. Make sure it has headers and at least one data row.");
        setLoading(false);
        return;
      }

      const headers = Object.keys(rows[0] || {});
      setFieldMap(autoMapFields(headers));
      setPreview({ headers, rows: rows.slice(0, 3), allRows: rows });
      setFile(f);
    } catch (err) {
      setError(err?.message || "Failed to process file");
    } finally {
      setLoading(false);
    }
  };

  const doImport = async () => {
    setLoading(true);
    setError("");
    try {
      const sourceName = file?.name || "Call List Import";
      const toCreate = [];
      let skipped = 0;

      for (const row of preview.allRows) {
        const contact = { call_list_status: "pending", created_method: "call_list_import", created_source_name: sourceName };
        Object.entries(fieldMap).forEach(([col, field]) => {
          if (!field || field === "_skip") return;
          let val = row[col];
          if (val === undefined || val === null || val === "") return;
          const fieldDef = IMPORT_FIELDS.find(f => f.key === field);
          if (fieldDef?.type === "number") {
            // Ratings/review counts can never be negative — strip any "-" symbols.
            const n = Number(String(val).replace(/[^0-9.]/g, ""));
            if (isNaN(n)) return;
            val = n;
          }
          contact[field] = val;
        });
        if (!contact.name && !contact.company && !contact.email && !contact.phone) { skipped++; continue; }
        if (!contact.name) {
          if (contact.company) { contact.name = contact.company; contact.is_company = true; }
          else contact.name = contact.email || contact.phone || "Unknown";
        }
        contact.last_activity = new Date().toISOString();
        toCreate.push(contact);
      }

      if (toCreate.length === 0) {
        setError("No valid contacts found (name, phone, or email is required).");
        setLoading(false);
        return;
      }

      // Check for duplicates against existing contacts (by phone/email)
      let nonDups = toCreate;
      let merged = 0;
      try {
        const existing = await fetchAllContacts();
        const phoneMap = new Map();
        const emailMap = new Map();
        existing.forEach(c => {
          [c.phone, c.mobile, c.phone_secondary].filter(Boolean).forEach(p => {
            const k = normalizePhone(p);
            if (k && k.length >= 7) phoneMap.set(k, c);
          });
          if (c.email) emailMap.set(c.email.toLowerCase(), c);
        });

        nonDups = [];
        const dups = [];
        toCreate.forEach(c => {
          const pk = normalizePhone(c.phone || c.mobile || c.phone_secondary);
          const ek = (c.email || "").toLowerCase();
          const match = (pk && phoneMap.get(pk)) || (ek && emailMap.get(ek));
          if (match) dups.push({ newContact: c, existing: match });
          else nonDups.push(c);
        });

        // Merge: fill empty fields on existing contacts
        for (const d of dups) {
          const updates = {};
          IMPORT_FIELDS.forEach(f => {
            if (f.key === "name") return;
            const nv = d.newContact[f.key];
            const ev = d.existing[f.key];
            if (nv != null && String(nv).trim() !== "" && (ev == null || String(ev).trim() === "")) {
              updates[f.key] = nv;
            }
          });
          // Always update call_list_status to pending for call list imports
          updates.call_list_status = "pending";
          if (Object.keys(updates).length > 1) {
            try { await base44.entities.Contact.update(d.existing.id, updates); merged++; } catch {}
          }
        }
      } catch (e) { console.error("Duplicate check error:", e); }

      // Bulk create non-duplicates (batched at 500)
      let imported = 0;
      for (let i = 0; i < nonDups.length; i += 500) {
        const batch = nonDups.slice(i, i + 500);
        try {
          await base44.entities.Contact.bulkCreate(batch);
          imported += batch.length;
        } catch {
          // Fallback to individual creates
          for (const c of batch) {
            try { await base44.entities.Contact.create(c); imported++; } catch { skipped++; }
          }
        }
      }

      setResult({ imported, merged, skipped, total: imported + merged });
    } catch (err) {
      setError("Failed to import contacts: " + (err?.message || ""));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">📥 Import Call List</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        {result ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <h3 className="font-syne font-bold text-xl mb-2">Import Complete!</h3>
            <p className="text-muted-foreground">
              {result.imported} new · {result.merged} merged into existing · {result.skipped} skipped
            </p>
            <button onClick={() => { onImported(result.total); onClose(); }} className="mt-6 px-6 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90">Done</button>
          </div>
        ) : !preview ? (
          <div className="p-6 space-y-4">
            <div className="text-sm text-muted-foreground">
              <p className="mb-2">Upload a CSV or Excel file with contact data. Columns are auto-detected and mapped.</p>
              <p className="text-xs">Supported columns: name, phone, email, company, city, state, Google rating &amp; review count, Google Maps / Business Profile links, and many more.</p>
            </div>

            <label className="flex flex-col items-center gap-3 p-8 border-2 border-dashed border-primary/30 rounded-2xl cursor-pointer hover:border-primary/50 transition-colors">
              <FileSpreadsheet className="w-10 h-10 text-muted-foreground" />
              <div className="text-center">
                <p className="font-medium text-sm">{file ? file.name : "Click to upload CSV or Excel"}</p>
                <p className="text-xs text-muted-foreground mt-1">Supports .xlsx, .xls, .csv</p>
              </div>
              <input type="file" accept=".csv,.xlsx,.xls" onChange={handleFile} disabled={loading} className="hidden" />
            </label>

            {error && (
              <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{error}
              </div>
            )}

            {loading && (
              <div className="flex items-center justify-center gap-2 p-4">
                <Loader2 className="w-4 h-4 animate-spin text-primary" />
                <span className="text-sm text-muted-foreground">Processing file...</span>
              </div>
            )}
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <div>
              <h3 className="font-semibold mb-1">Map Columns to Fields</h3>
              <p className="text-xs text-muted-foreground mb-3">Auto-detected. Adjust as needed.</p>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {preview.headers.map(h => (
                  <div key={h} className="flex items-center gap-3">
                    <span className="text-sm font-medium w-40 flex-shrink-0 truncate">{h}</span>
                    <span className="text-muted-foreground text-xs">→</span>
                    <select value={fieldMap[h] || "_skip"} onChange={e => setFieldMap(m => ({ ...m, [h]: e.target.value }))}
                      className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none">
                      <option value="_skip">— Skip —</option>
                      {IMPORT_FIELDS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium text-muted-foreground mb-2">Preview (first 3 rows):</p>
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead><tr className="bg-muted">{preview.headers.slice(0, 5).map(h => <th key={h} className="px-2 py-1.5 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead>
                  <tbody>{preview.rows.map((row, i) => <tr key={i} className="border-t border-border">{preview.headers.slice(0, 5).map(h => <td key={h} className="px-2 py-1.5 truncate max-w-24">{row[h] || "—"}</td>)}</tr>)}</tbody>
                </table>
              </div>
              <p className="text-xs text-muted-foreground mt-1">{preview.allRows.length} total rows · duplicates auto-merged</p>
            </div>
            {error && <div className="flex items-start gap-2 text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-lg"><AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />{error}</div>}
            <div className="flex gap-3">
              <button onClick={() => { setPreview(null); setFile(null); }} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">← Back</button>
              <button onClick={doImport} disabled={loading}
                className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
                {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Importing...</> : `Import ${preview.allRows.length} Contacts`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}