import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAiExtract } from "@/lib/aiBackend";
import { X, Upload, Loader2, FileSpreadsheet, Check, AlertCircle, Download, RefreshCw } from "lucide-react";

const LEAD_FIELDS = [
  { key: "name", label: "Contact Name", required: true },
  { key: "email", label: "Email" },
  { key: "phone", label: "Phone" },
  { key: "mobile", label: "Mobile" },
  { key: "company", label: "Company" },
  { key: "job_position", label: "Job Position" },
  { key: "street", label: "Street" },
  { key: "city", label: "City" },
  { key: "state", label: "State / Province" },
  { key: "zip", label: "ZIP / Postal Code" },
  { key: "country", label: "Country" },
  { key: "website", label: "Website" },
  { key: "status", label: "Status (new/contacted/qualified/won/lost)" },
  { key: "pipeline_stage", label: "Pipeline Stage" },
  { key: "expected_revenue", label: "Expected Revenue" },
  { key: "probability", label: "Probability %" },
  { key: "assigned_to", label: "Assigned To" },
  { key: "source", label: "Source" },
  { key: "medium", label: "Medium" },
  { key: "campaign", label: "Campaign" },
  { key: "next_followup", label: "Next Follow-up (date)" },
  { key: "tags", label: "Tags (comma-separated)" },
  { key: "notes", label: "Notes" },
  { key: "social_facebook", label: "Facebook" },
  { key: "social_instagram", label: "Instagram" },
  { key: "linkedin", label: "LinkedIn" },
];

function downloadTemplate() {
  const headers = LEAD_FIELDS.map(f => f.label);
  const example = ["John Smith", "john@company.com", "+1 555 000 0000", "+1 555 111 1111", "Acme Inc", "VP of Sales", "123 Main St", "Austin", "TX", "78701", "United States", "https://acme.com", "new", "Proposal", "5000", "40", "Jane Rep", "LinkedIn", "outreach", "Q3 Campaign", "2024-08-01", "vip, enterprise", "Met at SaaStr", "https://fb.com/john", "@johnsmith", "https://linkedin.com/in/john"];
  const csv = [headers, example].map(r => r.map(v => `"${v}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "DeckFlow_CRM_Leads_Template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (ch !== "\r") field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const headers = rows[0] || [];
  return rows.slice(1).map(r => { const o = {}; headers.forEach((h, i) => o[h] = (r[i] || "").trim()); return o; }).filter(r => Object.values(r).some(v => v));
}

export default function CRMImportModal({ onImported, onClose }) {
  const [tab, setTab] = useState("file");
  const [sheetsUrl, setSheetsUrl] = useState("");
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [fieldMap, setFieldMap] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const loadPreview = async () => {
    setLoading(true);
    setError("");
    try {
      let rows;

      if (tab === "file") {
        if (!file) { setError("Please select a file"); setLoading(false); return; }
        const validTypes = [".csv", ".xlsx", ".xls"];
        if (!validTypes.some(ext => file.name.toLowerCase().endsWith(ext))) {
          setError("Please upload a CSV or Excel file (.csv, .xlsx, .xls)");
          setLoading(false);
          return;
        }
        const res = await base44.integrations.Core.UploadFile({ file });
        const extracted = await invokeAiExtract({
          file_url: res.file_url,
          json_schema: { type: "object", properties: { name: { type: "string" }, email: { type: "string" }, phone: { type: "string" }, company: { type: "string" }, job_position: { type: "string" }, city: { type: "string" }, state: { type: "string" }, country: { type: "string" } } },
        });
        if (extracted.status !== "success") { setError(extracted.details || "Could not read file. Make sure it has headers and data rows."); setLoading(false); return; }
        rows = Array.isArray(extracted.output) ? extracted.output : [extracted.output];
      } else {
        const match = sheetsUrl.match(/\/d\/([\w-]+)/);
        if (!match) { setError("Invalid Google Sheets URL"); setLoading(false); return; }
        const csvUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
        let csvText;
        try {
          const r = await fetch(csvUrl);
          if (!r.ok) throw new Error("fetch failed");
          csvText = await r.text();
        } catch (e) {
          setError("Could not fetch the Google Sheet. Make sure it's shared as 'Anyone with the link can view'.");
          setLoading(false);
          return;
        }
        rows = parseCSV(csvText);
      }

      if (!rows || rows.length === 0) { setError("No data found. Make sure there are headers and at least one data row."); setLoading(false); return; }
      const headers = Object.keys(rows[0] || {});
      if (headers.length === 0) { setError("No columns found."); setLoading(false); return; }

      const autoMap = {};
      headers.forEach(h => {
        const lower = h.toLowerCase().replace(/[\s/_\-()%.]/g, "");
        const m = LEAD_FIELDS.find(f =>
          lower.includes(f.key.toLowerCase().replace(/_/g, "")) ||
          lower.includes(f.label.toLowerCase().replace(/[\s/_()\-%.]/g, "").substring(0, 8))
        );
        if (m) autoMap[h] = m.key;
      });

      setFieldMap(autoMap);
      setPreview({ headers, rows: rows.slice(0, 3), allRows: rows });
    } catch (err) {
      setError(err?.message || "Failed to process. Please check the file format and try again.");
    } finally {
      setLoading(false);
    }
  };

  const doImport = async () => {
    setLoading(true);
    let imported = 0, skipped = 0;
    for (const row of preview.allRows) {
      const lead = { status: "new" };
      Object.entries(fieldMap).forEach(([col, field]) => {
        if (!field || field === "_skip") return;
        const val = row[col];
        if (!val) return;
        if (field === "tags") {
          lead.tags = val.split(/[,;|#]/).map(t => t.trim().replace(/^#/, "")).filter(Boolean);
        } else if (field === "expected_revenue" || field === "probability") {
          lead[field] = parseFloat(val) || 0;
        } else {
          lead[field] = val;
        }
      });
      if (!lead.name && !lead.email) { skipped++; continue; }
      if (!lead.name) lead.name = lead.email;
      await base44.entities.CRMLead.create(lead);
      imported++;
    }
    setResult({ imported, skipped });
    setLoading(false);
    onImported?.();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Import CRM Leads</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        {result ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <h3 className="font-syne font-bold text-xl mb-2">Import Complete!</h3>
            <p className="text-muted-foreground">{result.imported} leads imported · {result.skipped} skipped</p>
            <button onClick={onClose} className="mt-6 px-6 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90">Done</button>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {!preview && (
              <>
                {/* Template download */}
                <div className="flex items-center justify-between bg-primary/5 border border-primary/20 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold">Download Template</p>
                    <p className="text-xs text-muted-foreground">CSV template with all Odoo CRM fields — fill it and upload back</p>
                  </div>
                  <button onClick={downloadTemplate}
                    className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-primary/90 flex-shrink-0">
                    <Download className="w-4 h-4" /> Template
                  </button>
                </div>

                <div className="flex gap-1 bg-muted rounded-xl p-1">
                  {[{ key: "file", label: "📄 Excel / CSV" }, { key: "sheets", label: "📊 Google Sheets" }].map(t => (
                    <button key={t.key} onClick={() => setTab(t.key)}
                      className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${tab === t.key ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>
                      {t.label}
                    </button>
                  ))}
                </div>

                {tab === "file" && (
                  <label className="flex flex-col items-center gap-3 p-8 border-2 border-dashed border-border rounded-2xl cursor-pointer hover:bg-muted">
                    <FileSpreadsheet className="w-10 h-10 text-muted-foreground" />
                    <div className="text-center">
                      <p className="font-medium text-sm">{file ? file.name : "Click to upload Excel or CSV"}</p>
                      <p className="text-xs text-muted-foreground mt-1">Supports .xlsx, .xls, .csv</p>
                    </div>
                    <input type="file" accept=".csv,.xlsx,.xls" className="hidden" onChange={e => { setFile(e.target.files[0]); setError(""); }} />
                  </label>
                )}

                {tab === "sheets" && (
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground block">Google Sheets URL</label>
                    <input value={sheetsUrl} onChange={e => setSheetsUrl(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                    <p className="text-xs text-muted-foreground">Sheet must be "Anyone with the link can view"</p>
                  </div>
                )}

                {error && (
                  <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-lg">
                    <AlertCircle className="w-4 h-4" />{error}
                  </div>
                )}

                <button onClick={loadPreview} disabled={loading || (tab === "file" && !file) || (tab === "sheets" && !sheetsUrl)}
                  className="w-full py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
                  {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Loading...</> : "Preview & Map Fields →"}
                </button>
              </>
            )}

            {preview && (
              <>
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
                          {LEAD_FIELDS.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">Preview (first 3 rows):</p>
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-xs">
                      <thead><tr className="bg-muted">{preview.headers.slice(0,5).map(h => <th key={h} className="px-2 py-1.5 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead>
                      <tbody>{preview.rows.map((row, i) => <tr key={i} className="border-t border-border">{preview.headers.slice(0,5).map(h => <td key={h} className="px-2 py-1.5 truncate max-w-24">{row[h] || "—"}</td>)}</tr>)}</tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{preview.allRows.length} total rows to import</p>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setPreview(null)} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">← Back</button>
                  <button onClick={doImport} disabled={loading}
                    className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
                    {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Importing...</> : `Import ${preview.allRows.length} Leads`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}