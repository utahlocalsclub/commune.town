import { useState, useEffect, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { ArrowLeft, Building2, Globe, Mail, Phone, Loader2, Check, AlertCircle, ShieldCheck, MapPin } from "lucide-react";
import ClientOverviewTab from "@/components/accounts/client/ClientOverviewTab";
import ClientBusinessTab from "@/components/accounts/client/ClientBusinessTab";
import ClientMarketingTab from "@/components/accounts/client/ClientMarketingTab";
import ClientContractTab from "@/components/accounts/client/ClientContractTab";
import ClientDocumentsTab from "@/components/accounts/client/ClientDocumentsTab";

const TABS = [
  { key: "overview", label: "Profile" },
  { key: "business", label: "Business Info" },
  { key: "marketing", label: "Marketing & Social" },
  { key: "contract", label: "Contract & Billing" },
  { key: "documents", label: "Documents" },
];

const money = (n) => (n || n === 0 ? `$${Number(n).toLocaleString("en-US", { maximumFractionDigits: 0 })}` : null);

export default function ClientAccount() {
  const { id } = useParams();
  const [account, setAccount] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("overview");
  const [saveState, setSaveState] = useState("idle");
  const [userName, setUserName] = useState("");
  const dirtyRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    base44.entities.Account.get(id)
      .then((acct) => { if (active) setAccount(acct || null); })
      .catch(() => { if (active) setAccount(null); })
      .finally(() => { if (active) setLoading(false); });
    base44.entities.Contact.filter({ account_id: id })
      .then((c) => { if (active) setContacts(c || []); })
      .catch(() => {});
    base44.auth.me().then((u) => { if (active) setUserName(u?.full_name || u?.email || ""); }).catch(() => {});
    return () => { active = false; };
  }, [id]);

  // "Not found" is only reported once loading has finished.
  useEffect(() => {
    if (loading || account) return;
    const meta = document.createElement("meta");
    meta.name = "prerender-status-code";
    meta.content = "404";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, [loading, account]);

  // Autosave every change (debounced). Skips the initial load.
  useEffect(() => {
    if (!account?.id || !dirtyRef.current) return;
    setSaveState("saving");
    const timer = setTimeout(async () => {
      const payload = { ...account };
      delete payload.id;
      delete payload.created_date;
      delete payload.updated_date;
      delete payload.created_by_id;
      try {
        await base44.entities.Account.update(account.id, payload);
        setSaveState("saved");
      } catch (e) {
        setSaveState("error");
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [account]);

  const update = (patch) => {
    dirtyRef.current = true;
    setAccount((a) => (a ? { ...a, ...patch } : a));
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!account) {
    return (
      <div className="p-6 max-w-3xl mx-auto text-center space-y-3">
        <Building2 className="w-10 h-10 text-muted-foreground mx-auto" />
        <p className="text-muted-foreground">This client account could not be found.</p>
        <Link to="/accounts" className="text-primary text-sm hover:underline">Back to Accounts</Link>
      </div>
    );
  }

  const primaryLine = [account.street, account.city, account.state].filter(Boolean).join(", ");

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-7xl mx-auto">
      <Link to="/accounts" className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-3.5 h-3.5" /> Accounts
      </Link>

      <div className="bg-card border border-border rounded-2xl p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center flex-shrink-0">
            <Building2 className="w-7 h-7 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <input
              value={account.name || ""}
              onChange={(e) => update({ name: e.target.value })}
              placeholder="Client name"
              className="w-full text-2xl font-syne font-bold bg-transparent border-b border-transparent hover:border-border focus:border-primary focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                Active Client
              </span>
              {account.business_type && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground">{account.business_type}</span>
              )}
              {account.exclude_from_automations && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Off call lists & automations
                </span>
              )}
              {money(account.monthly_amount) && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                  {money(account.monthly_amount)}/mo
                </span>
              )}
              {account.agreement_number && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-mono">{account.agreement_number}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-3 text-xs">
              {account.primary_contact_name && <span className="font-medium">{account.primary_contact_name}</span>}
              {account.primary_contact_phone || account.phone ? (
                <a href={`tel:${account.primary_contact_phone || account.phone}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-muted-foreground hover:text-primary">
                  <Phone className="w-3 h-3" /> {account.primary_contact_phone || account.phone}
                </a>
              ) : null}
              {account.primary_contact_email || account.email ? (
                <a href={`mailto:${account.primary_contact_email || account.email}`} className="flex items-center gap-1 text-muted-foreground hover:text-primary">
                  <Mail className="w-3 h-3" /> {account.primary_contact_email || account.email}
                </a>
              ) : null}
              {primaryLine && (
                <span className="flex items-center gap-1 text-muted-foreground"><MapPin className="w-3 h-3" /> {primaryLine}</span>
              )}
              {account.website && (
                <a href={account.website} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-primary hover:underline">
                  <Globe className="w-3 h-3" /> Website
                </a>
              )}
            </div>
          </div>
          <div className="text-[10px] text-muted-foreground flex items-center gap-1 flex-shrink-0">
            {saveState === "saving" && <><Loader2 className="w-3 h-3 animate-spin" /> Saving...</>}
            {saveState === "saved" && <><Check className="w-3 h-3 text-green-600" /> Saved</>}
            {saveState === "error" && <><AlertCircle className="w-3 h-3 text-destructive" /> Not saved</>}
          </div>
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-3 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
              tab === t.key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && <ClientOverviewTab account={account} update={update} contacts={contacts} />}
      {tab === "business" && <ClientBusinessTab account={account} update={update} />}
      {tab === "marketing" && <ClientMarketingTab account={account} update={update} />}
      {tab === "contract" && <ClientContractTab account={account} update={update} />}
      {tab === "documents" && <ClientDocumentsTab account={account} update={update} userName={userName} />}
    </div>
  );
}