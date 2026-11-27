import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { fetchAllContacts } from "@/lib/allContacts";
import { invokeAiExtract } from "@/lib/aiBackend";
import { X, Upload, Loader2, FileSpreadsheet, Check, AlertCircle, Download, ClipboardPaste, RefreshCw, Mail } from "lucide-react";
import { IMPORT_FIELDS, autoMapFields, buildImportJsonSchema } from "@/lib/importFields";
import { isDoNotContact } from "@/lib/doNotContact";
import { countAccurate } from "@/lib/accurateCount";
import PhotoImportModal from "./PhotoImportModal";

const CONTACT_LIMIT = 10000;

function downloadTemplate() {
  const headers = IMPORT_FIELDS.map(f => f.label);
  const exampleRow = IMPORT_FIELDS.map(f => {
    const examples = {
      name: "Jane Smith", company: "Acme Inc", job_position: "Sales Manager", role: "Decision Maker",
      email: "jane@company.com", email_secondary: "jane.backup@company.com",
      phone: "+1 555 000 0000", phone_secondary: "+1 555 222 2222", mobile: "+1 555 111 1111",
      street: "123 Main St", street2: "Suite 200", city: "New York", state: "NY", zip: "10001",
      country: "United States", website: "https://company.com", linkedin: "https://linkedin.com/in/jane",
      twitter: "@janesmith", instagram: "@janesmith", facebook: "https://facebook.com/jane",
      call_list_industry: "Technology", sub_industry: "SaaS", category: "Prospect", priority: "high", source: "LinkedIn",
      pipeline_phase: "New", notes: "Met at conference", vat: "",
    };
    return examples[f.key] || "";
  });
  const csv = [headers, exampleRow].map(r => r.map(v => `"${v}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "DeckFlow_Contacts_Template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

export default function ContactImportModal({ onImported, onImportComplete, onClose, onOdooSync, onGmailSync }) {
  const [tab, setTab] = useState("file");
  const [sheetsUrl, setSheetsUrl] = useState("");
  const [file, setFile] = useState(null);
  const [pastedData, setPastedData] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [fieldMap, setFieldMap] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [dupReview, setDupReview] = useState(null);
  const [mergeSelections, setMergeSelections] = useState({});

  const normalizePhone = (p) => (p || "").replace(/\D/g, "").slice(-10);

  const detectDelimiter = (text) => {
    const firstLine = text.split("\n")[0] || "";
    const tabCount = (firstLine.match(/\t/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const semicolonCount = (firstLine.match(/;/g) || []).length;
    if (tabCount >= commaCount && tabCount >= semicolonCount && tabCount > 0) return "\t";
    if (semicolonCount > commaCount && semicolonCount > 0) return ";";
    return ",";
  };

  const parseDelimited = (text) => {
    const delimiter = detectDelimiter(text);
    const lines = text.trim().split("\n").filter(l => l.trim());
    if (lines.length === 0) return { headers: [], rows: [] };
    const parseLine = (line) => {
      const cells = [];
      let current = "", inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (inQuotes) {
          if (ch === '"' && line[i + 1] === '"') { current += '"'; i++; }
          else if (ch === '"') inQuotes = false;
          else current += ch;
        } else if (ch === '"') inQuotes = true;
        else if (ch === delimiter) { cells.push(current.trim()); current = ""; }
        else current += ch;
      }
      cells.push(current.trim());
      return cells;
    };
    const firstCells = parseLine(lines[0]).map(h => h.toLowerCase());
    const hasHeader = firstCells.some(h => /name|email|phone|company|city|state|zip|street|website|position|job|source|notes|linked|mobile|industry|cell|address/.test(h));
    const dataLines = hasHeader ? lines.slice(1) : lines;
    const headers = hasHeader ? parseLine(lines[0]) : ["Name", "Email", "Phone", "Company", "City", "State", "Zip", "Website", "Job Position"];
    const rows = dataLines.map(line => {
      const cells = parseLine(line);
      const row = {};
      headers.forEach((h, i) => { row[h] = cells[i] || ""; });
      return row;
    }).filter(r => Object.values(r).some(v => v));
    return { headers, rows };
  };

  const loadPreview = async () => {
    setLoading(true);
    setError("");
    try {
      if (tab === "paste") {
        const { headers, rows } = parseDelimited(pastedData);
        if (rows.length === 0) {
          setError("No data found. Paste rows from Excel/Google Sheets (with or without headers).");
          setLoading(false);
          return;
        }
        setFieldMap(autoMapFields(headers));
        setPreview({ headers, rows: rows.slice(0, 3), allRows: rows });
        setLoading(false);
        return;
      }

      let fileUrl;
      
      if (tab === "file") {
        if (!file) {
          setError("Please select a file");
          setLoading(false);
          return;
        }
        
        const validTypes = [".csv", ".xlsx", ".xls"];
        const fileName = file.name.toLowerCase();
        const isValid = validTypes.some(ext => fileName.endsWith(ext));
        
        if (!isValid) {
          setError("Please upload a CSV or Excel file (.csv, .xlsx, .xls)");
          setLoading(false);
          return;
        }

        const res = await base44.integrations.Core.UploadFile({ file });
        fileUrl = res.file_url;
      } else {
        const match = sheetsUrl.match(/\/d\/([\w-]+)/);
        if (!match) {
          setError("Invalid Google Sheets URL");
          setLoading(false);
          return;
        }
        fileUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
      }

      const extracted = await invokeAiExtract({
        file_url: fileUrl,
        json_schema: buildImportJsonSchema(),
      });

      if (extracted.status !== "success") {
        setError(extracted.details || "Could not read file. Make sure it has headers and data rows.");
        setLoading(false);
        return;
      }

      const rows = Array.isArray(extracted.output) ? extracted.output : [extracted.output];
      if (!rows || rows.length === 0) {
        setError("No data found in file. Make sure it has headers and at least one data row.");
        setLoading(false);
        return;
      }

      const headers = Object.keys(rows[0] || {});
      if (headers.length === 0) {
        setError("No columns found in file.");
        setLoading(false);
        return;
      }

      setFieldMap(autoMapFields(headers));
      setPreview({ headers, rows: rows.slice(0, 3), allRows: rows });
    } catch (err) {
      setError(err?.message || "Failed to process. Please check the format and try again.");
    } finally {
      setLoading(false);
    }
  };

  const doImport = async () => {
    setLoading(true);
    const sourceName = file?.name || (tab === "sheets" ? "Google Sheets" : tab === "paste" ? "Pasted Data" : "Import");
    const toCreate = [];
    let skipped = 0;
    for (const row of preview.allRows) {
      const contact = { created_method: tab === "paste" ? "paste_import" : "excel_import", created_source_name: sourceName };
      Object.entries(fieldMap).forEach(([col, field]) => {
        if (!field || field === "_skip") return;
        let val = row[col];
        if (val === undefined || val === null || val === "") return;
        // Number-typed fields (Google Rating, Rating Count) must be real numbers.
        // Strip commas (1,250 → 1250) and ignore leading minus signs (-5 → 5)
        // since Google review counts/ratings can never be negative.
        const fieldDef = IMPORT_FIELDS.find(f => f.key === field);
        if (fieldDef?.type === "number") {
          const cleaned = String(val).replace(/,/g, "").replace(/-/g, "").trim();
          const n = Number(cleaned);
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
    // Storage cap — protects the platform from bulk uploads (a million-row
    // spreadsheet would tank performance and get the sender's domain flagged
    // for spam). Accounts hold up to 10,000 contacts total.
    if (toCreate.length) {
      try {
        const currentCount = await countAccurate("Contact");
        if (currentCount + toCreate.length > CONTACT_LIMIT) {
          setError(`Import blocked: accounts hold up to ${CONTACT_LIMIT.toLocaleString()} contacts and you have ${currentCount.toLocaleString()}. Delete contacts you no longer need, or import a smaller batch.`);
          setLoading(false);
          return;
        }
      } catch (e) { console.error("Contact count check failed:", e); }
    }
    // Check for duplicates against existing contacts (by phone/email)
    if (toCreate.length) {
      try {
        const existing = await fetchAllContacts();
        const phoneMap = new Map();
        const emailMap = new Map();
        existing.forEach(c => {
          [c.phone, c.mobile, c.phone_secondary].filter(Boolean).forEach(p => { const k = normalizePhone(p); if (k && k.length >= 7) phoneMap.set(k, c); });
          if (c.email) emailMap.set(c.email.toLowerCase(), c);
        });
        const dups = [];
        const nonDups = [];
        toCreate.forEach(c => {
          const pk = normalizePhone(c.phone || c.mobile || c.phone_secondary);
          const ek = (c.email || "").toLowerCase();
          const match = (pk && phoneMap.get(pk)) || (ek && emailMap.get(ek));
          if (match) dups.push({ newContact: c, existing: match });
          else nonDups.push(c);
        });
        // Matches against EXCLUDED contacts are never merged over, never
        // duplicated, and never added to a list — their status and history
        // stay intact. They're skipped automatically.
        const excludedDups = dups.filter(d => isDoNotContact(d.existing));
        const reviewDups = dups.filter(d => !isDoNotContact(d.existing));
        if (reviewDups.length > 0 || excludedDups.length > 0) {
          setDupReview({ dups: reviewDups, nonDups, sourceName, excludedCount: excludedDups.length });
          // Default each duplicate to "fill empty fields only" — fields the
          // existing contact already has are unchecked so nothing is overwritten.
          const init = {};
          reviewDups.forEach((d, i) => {
            const set = new Set();
            IMPORT_FIELDS.forEach(f => {
              if (f.key === "name") return;
              const nv = d.newContact[f.key];
              const ev = d.existing[f.key];
              const hasNew = nv != null && String(nv).trim() !== "";
              const existingEmpty = ev == null || String(ev).trim() === "";
              if (hasNew && existingEmpty) set.add(f.key);
            });
            init[i] = set;
          });
          setMergeSelections(init);
          setLoading(false);
          return;
        }
      } catch (e) { console.error("Duplicate check error:", e); }
    }
    await proceedWithImport(toCreate, sourceName);
  };

  const proceedWithImport = async (contacts, sourceName, extraSkipped = 0) => {
    setLoading(true);
    let imported = 0, skipped = 0 + extraSkipped;
    const createdRecords = [];
    if (contacts.length) {
      try {
        for (let i = 0; i < contacts.length; i += 500) {
          const batch = contacts.slice(i, i + 500);
          const batchResult = await base44.entities.Contact.bulkCreate(batch);
          if (Array.isArray(batchResult)) createdRecords.push(...batchResult);
          imported += batch.length;
        }
      } catch (err) {
        for (const c of contacts) {
          try { const r = await base44.entities.Contact.create(c); if (r) createdRecords.push(r); imported++; } catch { skipped++; }
        }
      }
    }
    setResult({ imported, skipped });
    setLoading(false);
    setDupReview(null);
    if (onImportComplete && createdRecords.length > 0) {
      onImportComplete(createdRecords, sourceName);
    } else {
      onImported?.();
    }
  };

  const toggleMergeField = (i, key) => {
    setMergeSelections(prev => {
      const set = new Set(prev[i] || []);
      set.has(key) ? set.delete(key) : set.add(key);
      return { ...prev, [i]: set };
    });
  };

  // Merge the user's selected fields into each existing duplicate (filling only
  // the chosen empty fields) then import the non-duplicate contacts as new.
  const mergeAndImport = async () => {
    setLoading(true);
    for (let i = 0; i < dupReview.dups.length; i++) {
      const d = dupReview.dups[i];
      const sel = mergeSelections[i] || new Set();
      const updates = {};
      sel.forEach(f => {
        const nv = d.newContact[f];
        if (nv != null && nv !== "") {
          const fieldDef = IMPORT_FIELDS.find(x => x.key === f);
          updates[f] = fieldDef?.type === "number" ? (Number(String(nv).replace(/[^0-9.]/g, "")) || nv) : nv;
        }
      });
      if (Object.keys(updates).length) {
        try { await base44.entities.Contact.update(d.existing.id, updates); }
        catch (e) { console.error("Merge update failed:", e); }
      }
    }
    await proceedWithImport(dupReview.nonDups, dupReview.sourceName, dupReview.excludedCount || 0);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Import Contacts</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        {result ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <h3 className="font-syne font-bold text-xl mb-2">Import Complete!</h3>
            <p className="text-muted-foreground">{result.imported} contacts imported · {result.skipped} skipped</p>
            <button onClick={onClose} className="mt-6 px-6 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90">Done</button>
          </div>
        ) : dupReview ? (
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-amber-700 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl px-3 py-2">
              <AlertCircle className="w-4 h-4" />
              <span className="text-sm font-medium">{dupReview.dups.length} potential duplicate{dupReview.dups.length > 1 ? "s" : ""} found (matching phone or email)</span>
            </div>
            <p className="text-xs text-muted-foreground">For each duplicate, pick which fields to add to the existing contact. Fields it already has are unchecked by default so you never overwrite good data. Use "Merge &amp; Import" to fill only the empty fields you've selected.</p>
            <div className="max-h-[40vh] overflow-y-auto space-y-3">
              {dupReview.dups.map((d, i) => {
                const fields = IMPORT_FIELDS.filter(f => f.key !== "name" && d.newContact[f.key] != null && String(d.newContact[f.key]).trim() !== "");
                return (
                  <div key={i} className="border border-border rounded-xl p-3">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <p className="text-sm font-medium truncate">{d.newContact.name} {d.newContact.company ? `· ${d.newContact.company}` : ""}</p>
                      <span className="text-[10px] text-muted-foreground flex-shrink-0">vs {d.existing.name}</span>
                    </div>
                    <p className="text-xs text-muted-foreground truncate mb-2">New: {[d.newContact.phone, d.newContact.email].filter(Boolean).join(" · ") || "—"} <span className="text-primary">· Existing: {[d.existing.phone, d.existing.email].filter(Boolean).join(" · ") || "—"}</span></p>
                    {fields.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">No extra fields to merge.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                        {fields.map(f => {
                          const ev = d.existing[f.key];
                          const existingEmpty = ev == null || String(ev).trim() === "";
                          const checked = (mergeSelections[i] || new Set()).has(f.key);
                          return (
                            <label key={f.key} className={`flex items-center gap-1.5 text-xs px-2 py-1.5 rounded-lg border cursor-pointer ${checked ? "border-primary bg-primary/5" : "border-border"}`}>
                              <input type="checkbox" checked={checked} onChange={() => toggleMergeField(i, f.key)} className="w-3.5 h-3.5 flex-shrink-0" />
                              <span className="font-medium w-16 flex-shrink-0 truncate">{f.label}</span>
                              <span className={`truncate flex-1 ${existingEmpty ? "text-muted-foreground italic" : "text-foreground line-through opacity-50"}`}>{existingEmpty ? "empty" : String(ev)}</span>
                              <span className="text-muted-foreground flex-shrink-0">→</span>
                              <span className="text-primary truncate flex-1">{String(d.newContact[f.key])}</span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">{dupReview.nonDups.length} new (non-duplicate) contacts will be imported.</p>
            {dupReview.excludedCount > 0 && <p className="text-xs text-red-600 font-medium">{dupReview.excludedCount} matched contact{dupReview.excludedCount > 1 ? "s are" : " is"} excluded (Not Interested / Not a Good Fit / Do Not Call) — skipped with their status and history kept.</p>}
            <div className="flex flex-wrap gap-2">
              <button onClick={() => setDupReview(null)} disabled={loading} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Back</button>
              <button onClick={() => proceedWithImport(dupReview.nonDups, dupReview.sourceName, dupReview.excludedCount || 0)} disabled={loading} className="flex-1 py-2.5 bg-card border border-border rounded-xl text-sm font-medium hover:bg-muted flex items-center justify-center gap-1.5">{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : `Skip dups (${dupReview.nonDups.length})`}</button>
              <button onClick={mergeAndImport} disabled={loading} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 flex items-center justify-center gap-1.5">{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Merge & Import (selected)"}</button>
              <button onClick={() => { const all = [...dupReview.nonDups, ...dupReview.dups.map(d => d.newContact)]; proceedWithImport(all, dupReview.sourceName, dupReview.excludedCount || 0); }} disabled={loading} className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 flex items-center justify-center gap-1.5">{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : `Import all (${dupReview.nonDups.length + dupReview.dups.length})`}</button>
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {!preview && (
              <>
                {/* All import methods in one place */}
                {(onOdooSync || onGmailSync) && (
                  <div className="flex gap-2">
                    {onOdooSync && <button onClick={onOdooSync} className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 bg-[#714B67] text-white rounded-xl text-sm font-medium hover:bg-[#714B67]/90"><RefreshCw className="w-4 h-4" /> Sync from Odoo</button>}
                    {onGmailSync && <button onClick={onGmailSync} className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 bg-primary/10 text-primary rounded-xl text-sm font-medium hover:bg-primary/20"><Mail className="w-4 h-4" /> Sync from Gmail</button>}
                  </div>
                )}
                {/* Template download */}
                <div className="flex items-center justify-between bg-primary/5 border border-primary/20 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold">Download Template</p>
                    <p className="text-xs text-muted-foreground">Get a CSV template with all Odoo-compatible fields pre-filled</p>
                  </div>
                  <button onClick={downloadTemplate}
                    className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-primary/90 flex-shrink-0">
                    <Download className="w-4 h-4" /> Template
                  </button>
                </div>

                <div className="flex gap-1 bg-muted rounded-xl p-1">
                  {[{ key: "file", label: "📄 Excel / CSV" }, { key: "sheets", label: "📊 Google Sheets" }, { key: "paste", label: "📋 Bulk Paste" }, { key: "photos", label: "📷 Photo Upload" }].map(t => (
                    <button key={t.key} onClick={() => setTab(t.key)}
                      className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${tab === t.key ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>
                      {t.label}
                    </button>
                  ))}
                </div>

                {tab === "photos" && (
                  <PhotoImportModal
                    onImported={() => { onImported?.(); onClose(); }}
                    onClose={() => setTab("file")}
                  />
                )}

                {tab === "paste" && (
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground block">Paste from Excel or Google Sheets</label>
                    <textarea value={pastedData} onChange={e => setPastedData(e.target.value)} rows={7}
                      placeholder={"Name\tEmail\tPhone\tCompany\tCity\nJohn Smith\tjohn@acme.com\t555-1234\tAcme Inc\tAustin"}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none" />
                    <p className="text-xs text-muted-foreground">Copy rows directly from Excel/Sheets (Ctrl+C) and paste here. Tab, comma, or semicolon separated. Headers auto-detected.</p>
                  </div>
                )}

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
                    <p className="text-xs text-muted-foreground">Sheet must be set to "Anyone with the link can view"</p>
                  </div>
                )}

                {error && (
                  <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-lg">
                    <AlertCircle className="w-4 h-4" />{error}
                  </div>
                )}

                <button onClick={loadPreview} disabled={loading || tab === "photos" || (tab === "file" && !file) || (tab === "sheets" && !sheetsUrl) || (tab === "paste" && !pastedData.trim())}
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
                      <thead><tr className="bg-muted">{preview.headers.slice(0,5).map(h => <th key={h} className="px-2 py-1.5 text-left font-medium text-muted-foreground">{h}</th>)}</tr></thead>
                      <tbody>{preview.rows.map((row, i) => <tr key={i} className="border-t border-border">{preview.headers.slice(0,5).map(h => <td key={h} className="px-2 py-1.5 truncate max-w-24">{row[h] || "—"}</td>)}</tr>)}</tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{preview.allRows.length} total rows</p>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setPreview(null)} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">← Back</button>
                  <button onClick={doImport} disabled={loading}
                    className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
                    {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Importing...</> : `Import ${preview.allRows.length} Contacts`}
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