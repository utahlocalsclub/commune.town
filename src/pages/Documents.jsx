import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { FileText, Loader2, Plus, RefreshCw, ExternalLink, AlertCircle, Link2, FileCheck, ClipboardList, BarChart3 } from "lucide-react";

// Base44 connector ID for Google Docs in YOUR Base44 app (Dashboard -> Connectors).
const CONNECTOR_IDS_GOOGLEDOCS = import.meta.env.VITE_GOOGLEDOCS_CONNECTOR_ID || "YOUR_GOOGLEDOCS_CONNECTOR_ID";

const TEMPLATES = {
  contract: {
    label: "Sales Contract", icon: FileCheck, color: "text-blue-600 bg-blue-50",
    fields: [
      { key: "client_name", label: "Client Name", placeholder: "Acme Corp" },
      { key: "service", label: "Service / Product", placeholder: "Marketing retainer" },
      { key: "amount", label: "Amount", placeholder: "$5,000/mo" },
      { key: "start_date", label: "Start Date", placeholder: "Sept 1, 2026" },
      { key: "terms", label: "Payment Terms", placeholder: "Net 30" },
    ],
    build: (v) => `SALES AGREEMENT\n\nThis Sales Agreement ("Agreement") is entered into on ${new Date().toLocaleDateString()}.\n\nPARTIES\nProvider: ${"Your Company"}\nClient: ${v.client_name || "____"}\n\n1. SERVICES\nProvider will deliver: ${v.service || "____"}\n\n2. COMPENSATION\nTotal: ${v.amount || "____"}. Terms: ${v.terms || "Net 30"}.\n\n3. TERM\nStart date: ${v.start_date || "____"}. This agreement renews monthly unless cancelled with 30 days notice.\n\n4. RESPONSIBILITIES\nClient agrees to provide timely access, materials, and feedback required to perform the services.\n\n5. CONFIDENTIALITY\nBoth parties agree to keep proprietary information confidential.\n\n6. TERMINATION\nEither party may terminate this agreement with 30 days written notice.\n\nSignatures:\n\n___________________  Provider\n\n___________________  ${v.client_name || "Client"}`,
  },
  notes: {
    label: "Meeting Notes", icon: ClipboardList, color: "text-purple-600 bg-purple-50",
    fields: [
      { key: "meeting_title", label: "Meeting Title", placeholder: "Q3 Pipeline Review" },
      { key: "attendees", label: "Attendees", placeholder: "Jane, John, Mike" },
      { key: "agenda", label: "Agenda", placeholder: "Review pipeline, blockers, next steps" },
      { key: "action_items", label: "Action Items", placeholder: "Follow up with Acme..." },
    ],
    build: (v) => `MEETING NOTES\n\n${v.meeting_title || "Meeting"}\nDate: ${new Date().toLocaleString()}\nAttendees: ${v.attendees || "____"}\n\nAGENDA\n${v.agenda || "____"}\n\nDISCUSSION\n\n\nACTION ITEMS\n${v.action_items || "____"}\n\nNext meeting: ____`,
  },
  report: {
    label: "Quarterly Report", icon: BarChart3, color: "text-emerald-600 bg-emerald-50",
    fields: [
      { key: "quarter", label: "Quarter", placeholder: "Q3 2026" },
      { key: "revenue", label: "Revenue", placeholder: "$48,200" },
      { key: "deals_won", label: "Deals Won", placeholder: "12" },
      { key: "pipeline", label: "Pipeline Value", placeholder: "$120,000" },
      { key: "highlights", label: "Highlights", placeholder: "Closed Acme, expanded referrals" },
    ],
    build: (v) => `QUARTERLY SALES PERFORMANCE REPORT\n\n${v.quarter || "____"}\nGenerated: ${new Date().toLocaleString()}\n\nREVENUE\nTotal closed: ${v.revenue || "____"}\nDeals won: ${v.deals_won || "____"}\nActive pipeline: ${v.pipeline || "____"}\n\nHIGHLIGHTS\n${v.highlights || "____"}\n\nPERFORMANCE ANALYSIS\n\nConversion rate: ____\nAverage deal size: ____\nSales cycle length: ____\n\nGOALS — NEXT QUARTER\n\n\nRECOMMENDATIONS\n`,
  },
};

export default function Documents() {
  const { user } = useAuth();
  const [connected, setConnected] = useState(null);
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tpl, setTpl] = useState("contract");
  const [vars, setVars] = useState({});
  const [creating, setCreating] = useState(false);
  const [createdDoc, setCreatedDoc] = useState(null);
  const [error, setError] = useState("");

  const fetchDocs = useCallback(async () => {
    try {
      const res = await base44.functions.invoke("googleDocs", { action: "list" });
      setDocs(res.data?.docs || []);
      setConnected(true);
    } catch (err) {
      const m = err?.response?.data?.error || err?.message || "";
      setConnected(false);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    base44.auth.isAuthenticated().then(async (authed) => {
      if (authed) { await fetchDocs(); } else { setLoading(false); setConnected(false); }
    });
  }, [fetchDocs]);

  const handleConnect = async () => {
    const url = await base44.connectors.connectAppUser(CONNECTOR_IDS_GOOGLEDOCS);
    const popup = window.open(url, "_blank");
    const timer = setInterval(() => { if (!popup || popup.closed) { clearInterval(timer); setLoading(true); fetchDocs(); } }, 600);
  };

  const generate = async () => {
    const def = TEMPLATES[tpl];
    setCreating(true); setError(""); setCreatedDoc(null);
    try {
      const content = def.build(vars);
      const title = `${def.label} — ${vars[def.fields[0].key] || new Date().toLocaleDateString()}`;
      const res = await base44.functions.invoke("googleDocs", { action: "create", title, content });
      setCreatedDoc(res.data?.doc);
      fetchDocs();
    } catch (err) { setError(err?.response?.data?.error || err?.message || "Failed to create document"); }
    finally { setCreating(false); }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>;

  const def = TEMPLATES[tpl];

  if (!connected) {
    return (
      <div className="max-w-md mx-auto mt-20 text-center bg-card rounded-2xl border border-border p-8">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4"><FileText className="w-7 h-7 text-primary" /></div>
        <h2 className="text-lg font-bold mb-1">Connect Google Docs</h2>
        <p className="text-sm text-muted-foreground mb-5">Draft contracts, meeting notes, and reports — auto-saved to a Drive folder.</p>
        <button onClick={handleConnect} className="inline-flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-medium hover:bg-primary/90"><Link2 className="w-4 h-4" /> Connect Google Docs</button>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold flex items-center gap-2"><FileText className="w-5 h-5 text-primary" /> Documents</h1>
          <p className="text-sm text-muted-foreground">Generate contracts, notes & reports — saved to your "Commune.town Documents" Drive folder.</p>
        </div>
        <button onClick={() => { setLoading(true); fetchDocs(); }} className="p-2 text-muted-foreground hover:bg-muted rounded-lg"><RefreshCw className="w-4 h-4" /></button>
      </div>

      {/* Generator */}
      <div className="bg-card rounded-2xl border border-border p-5 space-y-4">
        <div className="flex gap-2 flex-wrap">
          {Object.entries(TEMPLATES).map(([k, t]) => {
            const Icon = t.icon;
            return <button key={k} onClick={() => { setTpl(k); setVars({}); }} className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium border ${tpl === k ? "border-primary bg-primary/5 text-primary" : "border-border text-muted-foreground hover:bg-muted"}`}><Icon className="w-4 h-4" /> {t.label}</button>;
          })}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          {def.fields.map(f => (
            <div key={f.key}>
              <label className="text-xs font-semibold text-muted-foreground uppercase">{f.label}</label>
              <input value={vars[f.key] || ""} onChange={e => setVars(v => ({ ...v, [f.key]: e.target.value }))} placeholder={f.placeholder} className="w-full mt-1 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
          ))}
        </div>

        {error && <p className="text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg">{error}</p>}

        {createdDoc && (
          <div className="flex items-center gap-2 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 px-3 py-2.5 rounded-lg text-sm">
            <FileText className="w-4 h-4" /> Created "<span className="font-medium">{createdDoc.title}</span>"
            <a href={createdDoc.url} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 text-xs font-medium hover:underline">Open <ExternalLink className="w-3 h-3" /></a>
          </div>
        )}

        <button onClick={generate} disabled={creating} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
          {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} Generate {def.label}
        </button>
      </div>

      {/* Library */}
      <div>
        <h2 className="text-sm font-semibold mb-2">Recent documents</h2>
        {docs.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-10 border border-dashed border-border rounded-xl">No documents yet. Generate one above.</p>
        ) : (
          <div className="space-y-1.5">
            {docs.map(d => (
              <a key={d.id} href={d.webViewLink} target="_blank" rel="noreferrer" className="flex items-center gap-3 bg-card border border-border rounded-xl p-3 hover:bg-muted/40">
                {d.iconLink ? <img src={d.iconLink} alt="" className="w-5 h-5" /> : <FileText className="w-5 h-5 text-muted-foreground" />}
                <div className="flex-1 min-w-0"><p className="text-sm font-medium truncate">{d.name}</p><p className="text-[11px] text-muted-foreground">Modified {new Date(d.modifiedTime).toLocaleString()}</p></div>
                <ExternalLink className="w-3.5 h-3.5 text-muted-foreground" />
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}