import { useEffect, useState } from "react";
import { MailX, Search, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import BadEmailRow from "@/components/Today/BadEmailRow";

// Contacts whose email bounced. "Find correct emails" has the AI look up a
// working address for each; found ones are re-sent automatically, the rest
// are left here to fix by hand.
export default function BadEmailsPanel() {
  const [contacts, setContacts] = useState([]);
  const [running, setRunning] = useState(false);
  const [summary, setSummary] = useState(null);

  const load = async () => {
    const open = { $in: ["needs_fix", "not_found"] };
    const list = await base44.entities.Contact.filter({ $or: [{ email_fix_status: open }, { phone_fix_status: open }] }, "-updated_date", 100);
    setContacts(list || []);
  };
  useEffect(() => { load(); }, []);

  const findAll = async () => {
    setRunning(true);
    const all = [];
    let remaining = 1;
    while (remaining > 0) {
      const res = await base44.functions.invoke("findCorrectEmails", {});
      const batch = res.data.results || [];
      all.push(...batch);
      remaining = res.data.remaining || 0;
      setSummary({ found: all.filter(r => r.status === "found"), notFound: all.filter(r => r.status === "not_found").length, remaining });
      if (!batch.length) break;
    }
    await load();
    setRunning(false);
  };

  const onFixed = (r) => { if (r) setSummary(s => ({ found: [...(s?.found || []), r], notFound: s?.notFound || 0, remaining: 0 })); load(); };

  if (!contacts.length && !summary) return null;
  const needsFix = contacts.filter(c => c.email_fix_status === "needs_fix" || c.phone_fix_status === "needs_fix").length;

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <MailX className="w-5 h-5 text-red-600" />
          <div>
            <h2 className="font-syne font-bold">Bad Contact Info</h2>
            <p className="text-xs text-muted-foreground">Emails that bounced and numbers marked as a communication error. They're on hold until a working one is found.</p>
          </div>
        </div>
        <button onClick={findAll} disabled={running || needsFix === 0} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-sm font-medium disabled:opacity-50">
          {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          {running ? "Searching…" : `Find correct contact info${needsFix ? ` (${needsFix})` : ""}`}
        </button>
      </div>
      {summary && (
        <div className="px-4 py-2.5 bg-muted/40 text-xs border-b border-border space-y-1">
          <p><span className="font-semibold text-green-700">{summary.found.length} found</span> and re-sent · <span className="font-semibold text-amber-700">{summary.notFound} not found</span>{summary.remaining ? ` · ${summary.remaining} still searching` : ""}</p>
          {summary.found.map(r => <p key={r.id} className="text-muted-foreground">{r.name} → {[r.email, r.phone].filter(Boolean).join(" · ")}{r.requeued ? " · back in workflow" : ""}</p>)}
        </div>
      )}
      <div className="max-h-96 overflow-y-auto">
        {contacts.map(c => <BadEmailRow key={c.id} contact={c} onFixed={onFixed} />)}
      </div>
    </div>
  );
}