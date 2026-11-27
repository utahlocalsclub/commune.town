import { useState } from "react";
import { X, Loader2, Check, AlertCircle, Wand2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { fetchAllContacts, normPhone } from "@/lib/allContacts";
import { invokeAi } from "@/lib/aiBackend";
import { dedupeByPhone } from "./CallList/dedupe";
import { IMPORT_FIELDS, autoMapFields, buildImportJsonSchema } from "@/lib/importFields";
import { isDoNotContact, normalizePhone } from "@/lib/doNotContact";

export default function PasteImportModal({ onImported, onClose, initialTab }) {
  const [tab, setTab] = useState(initialTab || "paste");
  const [pastedData, setPastedData] = useState("");
  const [aiChat, setAiChat] = useState("");
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(null);
  const [fieldMap, setFieldMap] = useState({});
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [review, setReview] = useState(null);
  const [listName, setListName] = useState(`Import ${new Date().toLocaleDateString()}`);
  const [finalizing, setFinalizing] = useState(false);

  const detectDelimiter = (text) => {
    const firstLine = text.split("\n")[0] || "";
    const tabCount = (firstLine.match(/\t/g) || []).length;
    const commaCount = (firstLine.match(/,/g) || []).length;
    const semicolonCount = (firstLine.match(/;/g) || []).length;
    if (tabCount >= commaCount && tabCount >= semicolonCount && tabCount > 0) return "\t";
    if (semicolonCount > commaCount && semicolonCount > 0) return ";";
    return ",";
  };

  const parseLine = (line, delimiter) => {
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

  const parseTableData = (text) => {
    const delimiter = detectDelimiter(text);
    const lines = text.trim().split("\n").filter(l => l.trim());
    if (lines.length === 0) return { headers: [], rows: [] };
    const firstCells = parseLine(lines[0], delimiter).map(h => h.toLowerCase());
    const hasHeader = firstCells.some(h => /name|email|phone|company|city|state|zip|street|website|position|job|source|notes|linked|mobile|industry|cell|address/.test(h));
    if (hasHeader) {
      const headers = parseLine(lines[0], delimiter);
      const rows = lines.slice(1).map(line => {
        const cells = parseLine(line, delimiter);
        const row = {};
        headers.forEach((h, i) => { row[h] = cells[i] || ""; });
        return row;
      }).filter(r => Object.values(r).some(v => v));
      return { headers, rows };
    }
    const headers = ["Name", "Email", "Phone", "Company", "City", "State", "Zip", "Website", "Job Position"];
    const rows = lines.map(line => {
      const cells = parseLine(line, delimiter);
      const row = {};
      headers.forEach((h, i) => { row[h] = cells[i] || ""; });
      return row;
    }).filter(r => Object.values(r).some(v => v));
    return { headers, rows };
  };

  const handlePastePreview = () => {
    setError("");
    try {
      const { headers, rows } = parseTableData(pastedData);
      if (rows.length === 0) {
        setError("No data found. Please paste data from Excel/Sheets (headers + rows, tab-separated).");
        return;
      }
      const map = autoMapFields(headers);
      setFieldMap(map);
      setPreview({ headers, rows: rows.slice(0, 3), allRows: rows });
    } catch (err) {
      setError("Could not parse pasted data. Make sure to copy directly from Excel/Sheets.");
    }
  };

  const handleAiExtract = async () => {
    if (!aiChat.trim()) {
      setError("Please paste or type contact information.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const fieldList = IMPORT_FIELDS.map(f => `${f.key} (${f.label})`).join(", ");
      const response = await invokeAi({
        prompt: `Extract contact information from the following text and return a JSON object with these fields (only include fields that are present): ${fieldList}. If a field is not mentioned, omit it. Return ONLY valid JSON, no markdown or extra text.\n\nText:\n${aiChat}`,
        response_json_schema: buildImportJsonSchema(),
      });

      const contact = response || {};
      const name = contact.name || contact.company || contact.phone || contact.email;
      if (name) {
        // Never create a duplicate: check for an existing person or business
        // first (phone / email match). An excluded match keeps its status and
        // history — nothing is reset and no duplicate is created.
        const existing = await fetchAllContacts();
        const pk = normalizePhone(contact.phone || contact.mobile || contact.phone_secondary);
        const ek = (contact.email || "").trim().toLowerCase();
        const match = (existing || []).find(c =>
          (pk && pk.length >= 7 && [c.phone, c.mobile, c.phone_secondary].some(p => normalizePhone(p) === pk)) ||
          (ek && (c.email || "").trim().toLowerCase() === ek)
        );
        if (match) {
          setError(isDoNotContact(match)
            ? `Already in your contacts: ${match.name} — this record is excluded (Not Interested / Not a Good Fit / Do Not Call), so its status was kept. No duplicate was created.`
            : `Already in your contacts: ${match.name}. Use the existing record instead of creating a duplicate.`);
          return;
        }
        const created = await base44.entities.Contact.create({
          ...contact,
          name,
          call_list_status: "pending",
          created_method: "ai_extract",
          last_activity: new Date().toISOString(),
        });
        if (created?.id) {
          await base44.entities.CallListGroup.create({
            name: listName || `AI Import ${new Date().toLocaleDateString()}`,
            contact_ids: [created.id],
            total_contacts: 1,
            source: "import",
          });
        }
        setResult({ imported: 1, skipped: 0 });
        setAiChat("");
        onImported?.();
      } else {
        setError("Could not extract contact information. Try being more specific.");
      }
    } catch (err) {
      setError(err?.message || "Failed to extract contact data.");
    } finally {
      setLoading(false);
    }
  };

  const detectDuplicates = async (newContacts) => {
    const allExisting = await fetchAllContacts();
    const phoneMap = new Map();
    
    allExisting.forEach(c => {
      [c.phone, c.mobile, c.phone_secondary].filter(Boolean).map(normPhone).forEach(p => {
        if (!phoneMap.has(p)) phoneMap.set(p, []);
        phoneMap.get(p).push(c.id);
      });
    });

    newContacts.forEach((c, idx) => {
      [c.phone, c.mobile, c.phone_secondary].filter(Boolean).map(normPhone).forEach(p => {
        if (!phoneMap.has(p)) phoneMap.set(p, []);
        phoneMap.get(p).push(`new_${idx}`);
      });
    });

    const dups = [];
    phoneMap.forEach((ids, phone) => {
      if (ids.length > 1) dups.push({ phone, ids });
    });
    return dups;
  };

  const normalizePhone = (p) => (p || "").replace(/\D/g, "").slice(-10);

  const buildContacts = () => {
    const contacts = [];
    for (const row of preview.allRows) {
      const contact = { call_list_status: "pending" };
      Object.entries(fieldMap).forEach(([col, field]) => {
        if (!field || field === "_skip") return;
        let val = row[col];
        if (!val) return;
        // Number-typed fields (Google Rating, Rating Count): strip commas (1,250 → 1250)
        // and ignore minus signs (-5 → 5) since review counts/ratings can't be negative.
        const fieldDef = IMPORT_FIELDS.find(f => f.key === field);
        if (fieldDef?.type === "number") {
          const cleaned = String(val).replace(/,/g, "").replace(/-/g, "").trim();
          const n = Number(cleaned);
          if (isNaN(n)) return;
          val = n;
        }
        contact[field] = val;
      });
      if (!contact.name && !contact.company && !contact.email && !contact.phone) continue;
      if (!contact.name) {
        // If we have a company but no person name, this is a business contact
        if (contact.company) { contact.name = contact.company; contact.is_company = true; }
        else contact.name = contact.email || contact.phone || "Unknown";
      }
      contacts.push(contact);
    }
    return contacts;
  };

  const mergeContact = (existing, incoming) => {
    const merged = { ...existing };
    for (const key of Object.keys(incoming)) {
      if (["name", "id", "created_date", "updated_date", "created_by_id"].includes(key)) continue;
      if (Array.isArray(merged[key])) merged[key] = [...new Set([...(merged[key] || []), ...(incoming[key] || [])])];
      else if (!merged[key] && incoming[key]) merged[key] = incoming[key];
    }
    return merged;
  };

  const startImport = async () => {
    setLoading(true);
    setError("");
    try {
      const contacts = buildContacts();
      const existing = await fetchAllContacts();
      const phoneMap = new Map();
      const emailMap = new Map();
      existing.forEach(c => {
        [c.phone, c.mobile, c.phone_secondary].filter(Boolean).forEach(p => { const k = normalizePhone(p); if (k && k.length >= 7) phoneMap.set(k, c); });
        if (c.email) emailMap.set(c.email.toLowerCase(), c);
      });
      const dups = [];
      const nonDups = [];
      contacts.forEach(c => {
        const pk = normalizePhone(c.phone || c.mobile || c.phone_secondary);
        const ek = (c.email || "").toLowerCase();
        const match = (pk && phoneMap.get(pk)) || (ek && emailMap.get(ek));
        // A matching contact that is already EXCLUDED is never merged over or
        // duplicated — its status and history stay exactly as they are.
        if (match) dups.push({ newContact: c, existing: match, excluded: isDoNotContact(match), choice: isDoNotContact(match) ? "ignore" : "merge" });
        else nonDups.push(c);
      });
      if (dups.length === 0) {
        await finalizeImport("nondups", contacts, [], listName);
      } else {
        setReview({ dups, nonDups });
      }
    } catch (err) {
      setError(err?.message || "Failed to prepare import.");
    } finally {
      setLoading(false);
    }
  };

  const finalizeImport = async (option, nonDups, dups, name) => {
    setFinalizing(true);
    setError("");
    try {
      const listIds = [];
      const now = new Date().toISOString();

      const addDupEntries = dups.filter(d => d.choice === "add_duplicate");
      const sourceName = name || listName;
      const toCreate = [
        ...nonDups.map(c => ({ ...c, created_method: "paste_import", created_source_name: sourceName, last_activity: now })),
        ...addDupEntries.map(d => ({ ...d.newContact, created_method: "paste_import", created_source_name: sourceName, last_activity: now })),
      ];
      if (toCreate.length) {
        // bulkCreate caps at 500 per call — batch for larger imports
        let createdRecords = [];
        for (let i = 0; i < toCreate.length; i += 500) {
          const batch = toCreate.slice(i, i + 500);
          const batchResult = await base44.entities.Contact.bulkCreate(batch);
          if (Array.isArray(batchResult)) createdRecords = createdRecords.concat(batchResult);
        }
        createdRecords.forEach(r => listIds.push(r.id));
      }

      const mergeEntries = dups.filter(d => d.choice === "merge");
      if (mergeEntries.length) {
        // Group by existing.id to avoid "Duplicate entity IDs" error when multiple
        // new contacts match the same existing record
        const grouped = {};
        mergeEntries.forEach(d => {
          const id = d.existing.id;
          if (!grouped[id]) grouped[id] = { existing: d.existing, incoming: [] };
          grouped[id].incoming.push(d.newContact);
        });
        const updates = Object.values(grouped).map(g => {
          let merged = { ...g.existing };
          for (const incoming of g.incoming) {
            for (const key of Object.keys(incoming)) {
              if (["name", "id", "created_date", "updated_date", "created_by_id"].includes(key)) continue;
              if (Array.isArray(merged[key])) merged[key] = [...new Set([...(merged[key] || []), ...(incoming[key] || [])])];
              else if (!merged[key] && incoming[key]) merged[key] = incoming[key];
            }
          }
          const { created_date, updated_date, created_by_id, ...clean } = merged;
          return clean;
        });
        await base44.entities.Contact.bulkUpdate(updates);
        // Excluded matches never join the new call list — their exclusion
        // persists across every list this import creates.
        if (option === "merged") Object.entries(grouped).forEach(([id, g]) => { if (!isDoNotContact(g.existing)) listIds.push(id); });
      }

      const ignored = dups.filter(d => d.choice === "ignore").length;

      if (listIds.length > 0) {
        await base44.entities.CallListGroup.create({ name: name || listName, contact_ids: listIds, total_contacts: listIds.length, source: "import" });
      }
      setResult({ imported: nonDups.length + addDupEntries.length, merged: mergeEntries.length, ignored, duplicated: addDupEntries.length, total: listIds.length });
      setReview(null);
      onImported?.();
    } catch (err) {
      setError(err?.message || "Failed to finalize import.");
    } finally {
      setFinalizing(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Import Contacts</h2>
          <button onClick={onClose}>
            <X className="w-5 h-5 text-muted-foreground" />
          </button>
        </div>

        {result ? (
          <div className="p-8 text-center space-y-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
              <Check className="w-8 h-8 text-green-600" />
            </div>
            <div>
              <h3 className="font-syne font-bold text-xl mb-2">Import Complete!</h3>
              <p className="text-muted-foreground">
                {result.imported} new · {result.merged || 0} merged · {result.ignored || 0} ignored · {result.duplicated || 0} added as duplicates
              </p>
              <p className="text-sm text-primary font-medium">{result.total} contacts added to the call list</p>
            </div>
            <button
              onClick={onClose}
              className="w-full px-6 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90"
            >
              Done
            </button>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            {!preview && (
              <>
                <div className="flex gap-1 bg-muted rounded-xl p-1">
                  {[
                    { key: "paste", label: "📋 Paste from Excel/Sheets" },
                    { key: "ai", label: "🤖 AI Chat" },
                  ].map((t) => (
                    <button
                      key={t.key}
                      onClick={() => setTab(t.key)}
                      className={`flex-1 py-2 rounded-lg text-xs font-medium transition-all ${
                        tab === t.key
                          ? "bg-card shadow-sm text-foreground"
                          : "text-muted-foreground"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {tab === "paste" && (
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground block">
                      Paste Excel or Google Sheets (Tab-Separated)
                    </label>
                    <textarea
                      value={pastedData}
                      onChange={(e) => setPastedData(e.target.value)}
                      placeholder="Copy headers + rows from Excel/Sheets and paste here..."
                      rows={6}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none resize-none"
                    />
                    <p className="text-xs text-muted-foreground">
                      How to: Copy from Excel/Sheets (Ctrl+C), paste here, then click Preview
                    </p>
                    {error && (
                      <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-lg">
                        <AlertCircle className="w-4 h-4" />
                        {error}
                      </div>
                    )}
                    <button
                      onClick={handlePastePreview}
                      disabled={loading || !pastedData.trim()}
                      className="w-full py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Processing...
                        </>
                      ) : (
                        "Preview & Map Fields →"
                      )}
                    </button>
                  </div>
                )}

                {tab === "ai" && (
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground block">
                      Paste Contact Info (AI will extract fields)
                    </label>
                    <textarea
                      value={aiChat}
                      onChange={(e) => setAiChat(e.target.value)}
                      placeholder="e.g. John Smith, VP at Acme Inc, john@acme.com, 555-1234, Austin TX, VP of Sales, from LinkedIn..."
                      rows={5}
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none resize-none"
                    />
                    {error && (
                      <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-lg">
                        <AlertCircle className="w-4 h-4" />
                        {error}
                      </div>
                    )}
                    <button
                      onClick={handleAiExtract}
                      disabled={loading || !aiChat.trim()}
                      className="w-full py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                      {loading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" /> Extracting...
                        </>
                      ) : (
                        <>
                          <Wand2 className="w-4 h-4" /> Extract & Create Contact
                        </>
                      )}
                    </button>
                  </div>
                )}
              </>
            )}

            {preview && (
              <>
                <div>
                  <h3 className="font-semibold mb-1">Map Columns to Fields</h3>
                  <p className="text-xs text-muted-foreground mb-3">Auto-detected. Adjust as needed.</p>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {preview.headers.map((h) => (
                      <div key={h} className="flex items-center gap-3">
                        <span className="text-sm font-medium w-40 flex-shrink-0 truncate">{h}</span>
                        <span className="text-muted-foreground text-xs">→</span>
                        <select
                          value={fieldMap[h] || "_skip"}
                          onChange={(e) =>
                            setFieldMap((m) => ({ ...m, [h]: e.target.value }))
                          }
                          className="flex-1 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none"
                        >
                          <option value="_skip">— Skip —</option>
                          {IMPORT_FIELDS.map((f) => (
                            <option key={f.key} value={f.key}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-2">
                    Preview (first 3 rows):
                  </p>
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-muted">
                          {preview.headers.slice(0, 5).map((h) => (
                            <th
                              key={h}
                              className="px-2 py-1.5 text-left font-medium text-muted-foreground"
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {preview.rows.map((row, i) => (
                          <tr key={i} className="border-t border-border">
                            {preview.headers.slice(0, 5).map((h) => (
                              <td
                                key={h}
                                className="px-2 py-1.5 truncate max-w-24"
                              >
                                {row[h] || "—"}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    {preview.allRows.length} total rows
                  </p>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => setPreview(null)}
                    className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted"
                  >
                    ← Back
                  </button>
                  <button
                    onClick={startImport}
                    disabled={loading}
                    className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Importing...
                      </>
                    ) : (
                      `Import ${preview.allRows.length} Contacts`
                    )}
                  </button>
                </div>
              </>
            )}

            {review && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-amber-700 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl px-3 py-2">
                  <AlertCircle className="w-4 h-4" />
                  <span className="text-sm font-medium">{review.dups.length} potential duplicate{review.dups.length > 1 ? "s" : ""} found (matching phone or email)</span>
                </div>
                <div className="max-h-64 overflow-y-auto space-y-2">
                  {review.dups.map((d, i) => (
                    <div key={i} className="border border-border rounded-xl p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{d.newContact.name} {d.newContact.company ? `· ${d.newContact.company}` : ""}</p>
                          <p className="text-xs text-muted-foreground truncate">New: {[d.newContact.phone, d.newContact.email].filter(Boolean).join(" · ") || "—"}</p>
                          <p className="text-xs text-primary truncate">Existing: {d.existing.name} · {[d.existing.phone, d.existing.email].filter(Boolean).join(" · ")}</p>
                          {d.excluded && <p className="text-[10px] text-red-600 font-medium mt-0.5">Existing record is EXCLUDED (Not Interested / Not a Good Fit / Do Not Call) — skipped, status kept</p>}
                        </div>
                        {d.excluded ? (
                          <span className="px-2 py-1.5 rounded-lg text-[10px] font-medium bg-red-50 dark:bg-red-950/30 text-red-600 flex-shrink-0">Skipped — excluded</span>
                        ) : (
                        <select value={d.choice} onChange={e => setReview(r => ({ ...r, dups: r.dups.map((x, j) => j === i ? { ...x, choice: e.target.value } : x) }))} className="px-2 py-1.5 bg-background border border-border rounded-lg text-xs flex-shrink-0">
                          <option value="merge">Merge into existing</option>
                          <option value="ignore">Ignore (skip)</option>
                          <option value="add_duplicate">Add as duplicate</option>
                        </select>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground block mb-1">Call list name</label>
                  <input value={listName} onChange={e => setListName(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                </div>
                <p className="text-xs text-muted-foreground">{review.nonDups.length} new (non-duplicate) contacts will be created and added to the list.</p>
                {error && <div className="flex items-center gap-2 text-destructive text-sm bg-destructive/10 px-3 py-2 rounded-lg"><AlertCircle className="w-4 h-4" />{error}</div>}
                <div className="flex gap-2">
                  <button onClick={() => setReview(null)} disabled={finalizing} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Back</button>
                  <button onClick={() => finalizeImport("nondups", review.nonDups, review.dups, listName)} disabled={finalizing} className="flex-1 py-2.5 bg-card border border-border text-sm font-medium hover:bg-muted">Add non-duplicates only</button>
                  <button onClick={() => finalizeImport("merged", review.nonDups, review.dups, listName)} disabled={finalizing} className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">{finalizing ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Add new + merged"}</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}