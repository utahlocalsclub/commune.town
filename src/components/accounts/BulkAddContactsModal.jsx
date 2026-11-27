import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, Check, Upload } from "lucide-react";

export default function BulkAddContactsModal({ onDone, onClose }) {
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);

  const handleImport = async () => {
    const lines = text.trim().split("\n").filter(l => l.trim());
    if (!lines.length) return;
    setLoading(true);
    let imported = 0, skipped = 0;
    const first = lines[0].split("\t").map(h => h.trim().toLowerCase());
    const hasHeader = first.some(h => /name|email|phone|company/.test(h));
    const rows = hasHeader ? lines.slice(1) : lines;
    for (const line of rows) {
      const cells = line.split("\t").map(c => c.trim());
      const contact = { last_activity: new Date().toISOString() };
      if (hasHeader) {
        first.forEach((h, i) => {
          if (!cells[i]) return;
          if (h.includes("name") && !h.includes("company")) contact.name = cells[i];
          else if (h.includes("email") && !h.includes("secondary")) contact.email = cells[i];
          else if (h.includes("phone") && !h.includes("secondary")) contact.phone = cells[i];
          else if (h.includes("company")) contact.company = cells[i];
          else if (h.includes("city")) contact.city = cells[i];
          else if (h.includes("state")) contact.state = cells[i];
          else if (h.includes("position") || h.includes("job")) contact.job_position = cells[i];
          else if (h.includes("website")) contact.website = cells[i];
        });
      } else {
        contact.name = cells[0];
        if (cells[1]) contact.email = cells[1];
        if (cells[2]) contact.phone = cells[2];
        if (cells[3]) contact.company = cells[3];
        if (cells[4]) contact.city = cells[4];
      }
      if (!contact.name) { skipped++; continue; }
      try { await base44.entities.Contact.create(contact); imported++; } catch { skipped++; }
    }
    setResult({ imported, skipped });
    setLoading(false);
    onDone?.();
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-xl border border-border overflow-hidden">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Bulk Add Contacts</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        {result ? (
          <div className="p-8 text-center">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-4"><Check className="w-8 h-8 text-green-600" /></div>
            <h3 className="font-syne font-bold text-xl mb-2">Done!</h3>
            <p className="text-muted-foreground">{result.imported} added · {result.skipped} skipped</p>
            <button onClick={onClose} className="mt-6 px-6 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90">Done</button>
          </div>
        ) : (
          <div className="p-5 space-y-3">
            <p className="text-xs text-muted-foreground">Paste rows directly from Excel/Google Sheets (tab-separated). Columns: <b>Name, Email, Phone, Company, City</b>. A header row is auto-detected.</p>
            <textarea value={text} onChange={e => setText(e.target.value)} rows={8} placeholder={"Name\tEmail\tPhone\tCompany\tCity\nJohn Smith\tjohn@acme.com\t555-1234\tAcme Inc\tAustin"} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none" />
            <button onClick={handleImport} disabled={loading || !text.trim()} className="w-full py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Adding...</> : <><Upload className="w-4 h-4" /> Add Contacts</>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}