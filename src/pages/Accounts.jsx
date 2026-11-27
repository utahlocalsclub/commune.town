import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import {
  Building2, Plus, Search, MoreHorizontal, DollarSign,
  ChevronDown, ChevronRight, Users, Globe, Trophy
} from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import NewAccountInfoModal from "../components/accounts/NewAccountInfoModal";
import SaleTypeManager from "../components/accounts/SaleTypeManager";

const INDUSTRIES = ["Technology", "Finance", "Healthcare", "Retail", "Manufacturing", "Real Estate", "Education", "Media", "Legal", "Consulting", "Services", "Non-profit", "Government", "Other"];
const TIERS = ["Key Account", "A", "B", "C"];
const TIER_COLORS = { "Key Account": "bg-yellow-100 text-yellow-700", A: "bg-blue-100 text-blue-700", B: "bg-purple-100 text-purple-700", C: "bg-gray-100 text-gray-600" };
const STATUS_COLORS = { active: "bg-green-100 text-green-700", inactive: "bg-gray-100 text-gray-600", prospect: "bg-orange-100 text-orange-700" };



function ContactRow({ contact, onEdit, onDelete }) {
  const navigate = useNavigate();
  return (
    <tr className="hover:bg-muted/20 cursor-pointer text-xs" onClick={() => navigate(`/add-lead?id=${contact.id}`)}>
      <td className="pl-12 pr-4 py-2.5">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 font-semibold text-xs">{contact.name?.charAt(0)}</div>
          <span className="font-medium">{contact.name}</span>
        </div>
      </td>
      <td className="px-4 py-2.5 text-muted-foreground">{contact.job_position || contact.role || "—"}</td>
      <td className="px-4 py-2.5 text-muted-foreground">{contact.email || "—"}</td>
      <td className="px-4 py-2.5 text-muted-foreground">{contact.phone || contact.mobile || "—"}</td>
      <td className="px-4 py-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button onClick={e => e.stopPropagation()} className="p-1 rounded hover:bg-muted"><MoreHorizontal className="w-3.5 h-3.5 text-muted-foreground" /></button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={e => { e.stopPropagation(); navigate(`/add-lead?id=${contact.id}`); }}>Edit</DropdownMenuItem>
            <DropdownMenuItem onClick={e => { e.stopPropagation(); onDelete(contact.id); }} className="text-destructive">Delete</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}

export default function Accounts() {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [accounts, setAccounts] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterTier, setFilterTier] = useState("all");
  const [expandedId, setExpandedId] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [showSaleTypes, setShowSaleTypes] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(() => localStorage.getItem("accounts_onboarding_done") !== "1");

  const load = async () => {
    const [a, c, wonCards] = await Promise.all([
      ws.list("Account", "-updated_date", 200),
      ws.list("Contact", "-updated_date", 500),
      ws.filter("KanbanCard", { board: "deals", column: "Won" })
    ]);
    const wonTitles = new Set(wonCards.map(k => k.title?.toLowerCase()));
    const wonAccountIds = new Set(wonCards.map(k => k.account_id).filter(Boolean));
    // Show active clients: accounts won in the Pipeline, plus clients imported
    // with a live service agreement already running.
    const filtered = a.filter(acc =>
      acc.agreement_number || wonAccountIds.has(acc.id) || wonTitles.has(acc.name?.toLowerCase())
    );
    setAccounts(filtered);
    setContacts(c);
    // Deep-link support: /accounts?account=<id> opens this page with that
    // account's row expanded (used by the Meeting Detail shortcut).
    const accountParam = new URLSearchParams(window.location.search).get("account");
    if (accountParam && filtered.some(a => a.id === accountParam)) setExpandedId(accountParam);
    setLoading(false);
  };
  useEffect(() => { load(); }, [ws.isTeamMode]);

  // Accounts page = only active paying customers
  const filtered = accounts.filter(a => {
    if (a.status !== "active") return false;
    const q = search.toLowerCase();
    const matchSearch = !search || a.name?.toLowerCase().includes(q) || a.industry?.toLowerCase().includes(q) || a.city?.toLowerCase().includes(q);
    const matchTier = filterTier === "all" || a.tier === filterTier;
    return matchSearch && matchTier;
  });



  const deleteAccount = async (id) => {
    if (!confirm("Delete this company? Contacts linked to it will not be deleted.")) return;
    await base44.entities.Account.delete(id);
    setAccounts(a => a.filter(x => x.id !== id));
  };

  const deleteContact = async (id) => {
    if (!confirm("Delete this contact?")) return;
    await base44.entities.Contact.delete(id);
    setContacts(c => c.filter(x => x.id !== id));
  };

  const getAccountContacts = (accountId) => contacts.filter(c => c.account_id === accountId);

  const totalRevenue = accounts.reduce((s, a) => s + (a.revenue || 0), 0);
  const stats = [
    { label: "Total Companies", value: accounts.length },
    { label: "Active", value: accounts.filter(a => a.status === "active").length },
    { label: "Key Accounts", value: accounts.filter(a => a.tier === "Key Account").length },
    { label: "Total Revenue", value: `$${(totalRevenue / 1000).toFixed(1)}k` },
  ];

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-3xl font-syne font-bold">Accounts</h1>
          <p className="text-muted-foreground mt-1">Active paying members & customers</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => setShowSaleTypes(true)} className="flex items-center gap-2 border border-border px-4 py-2.5 rounded-xl font-medium hover:bg-muted text-sm"><Plus className="w-4 h-4" /> Sale Types</button>
          <button onClick={() => setShowInfo(true)} className="flex items-center gap-2 bg-primary text-white px-4 py-2.5 rounded-xl font-medium hover:bg-primary/90 text-sm"><Plus className="w-4 h-4" /> New Account</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map(s => (
          <div key={s.label} className="bg-card rounded-2xl p-5 border border-border shadow-sm">
            <p className="text-2xl font-syne font-bold">{loading ? "—" : s.value}</p>
            <p className="text-sm text-muted-foreground mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {showOnboarding && (
        <div className="bg-primary/5 border border-primary/20 rounded-2xl p-5 flex items-start gap-3">
          <Trophy className="w-5 h-5 text-amber-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-semibold">Accounts are created when you win a deal</p>
            <p className="text-xs text-muted-foreground mt-1">Move a contact's deal to <b>Won</b> in the Pipeline to record the sale (amount, commission, contract dates, what was included, and upload the signed contract) — that creates the account here. Upload your company's offerings document so AI tracks each sale's fields for you and your team.</p>
            <div className="flex gap-2 mt-2">
              <button onClick={() => setShowSaleTypes(true)} className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">Upload Offerings Doc</button>
              <button onClick={() => setShowInfo(true)} className="px-3 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted">Learn more</button>
              <button onClick={() => { localStorage.setItem("accounts_onboarding_done", "1"); setShowOnboarding(false); }} className="px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground">Dismiss</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search companies..."
            className="w-full pl-10 pr-4 py-2.5 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>
        <div className="flex gap-2">
          {["all", ...TIERS].map(t => (
            <button key={t} onClick={() => setFilterTier(t)}
              className={`px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap ${filterTier === t ? "bg-primary text-white" : "bg-card border border-border text-muted-foreground"}`}>
              {t === "all" ? "All" : t}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-sm">
        {loading ? (
          <div className="p-6 space-y-3">{[1,2,3].map(i => <div key={i} className="h-14 bg-muted rounded-xl animate-pulse" />)}</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20">
            <Building2 className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">No companies found</p>
            <button onClick={() => setShowInfo(true)} className="mt-4 text-primary hover:underline text-sm">Learn how to create an account</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead><tr className="border-b border-border bg-muted/30">
                {["Company", "Industry", "Location", "Revenue", "Tier", "Status", "Contacts", ""].map(h => (
                  <th key={h} className="text-left text-xs font-semibold text-muted-foreground px-4 py-3">{h}</th>
                ))}
              </tr></thead>
              <tbody>
                {filtered.map(a => {
                  const acctContacts = getAccountContacts(a.id);
                  const isExpanded = expandedId === a.id;
                  return (
                    <>
                      <tr key={a.id} className="border-b border-border hover:bg-muted/30 cursor-pointer"
                        onClick={() => setExpandedId(isExpanded ? null : a.id)}>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <button className="text-muted-foreground">
                              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                            </button>
                            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center"><Building2 className="w-4 h-4 text-primary" /></div>
                            <div>
                              <button onClick={e => { e.stopPropagation(); navigate(`/accounts/${a.id}`); }} className="text-sm font-medium text-left hover:text-primary hover:underline">{a.name}</button>
                              {a.website && <a href={a.website} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="text-xs text-primary hover:underline flex items-center gap-0.5"><Globe className="w-2.5 h-2.5" />{a.website.replace(/^https?:\/\//, '')}</a>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{a.industry || "—"}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{[a.city, a.country].filter(Boolean).join(", ") || "—"}</td>
                        <td className="px-4 py-3 text-sm">{a.revenue ? <span className="flex items-center gap-0.5 text-green-600 font-medium"><DollarSign className="w-3 h-3" />{Number(a.revenue).toLocaleString()}</span> : "—"}</td>
                        <td className="px-4 py-3"><span className={`text-xs px-2 py-1 rounded-full font-medium ${TIER_COLORS[a.tier] || "bg-gray-100 text-gray-600"}`}>{a.tier}</span></td>
                        <td className="px-4 py-3"><span className={`text-xs px-2 py-1 rounded-full font-medium capitalize ${STATUS_COLORS[a.status] || ""}`}>{a.status}</span></td>
                        <td className="px-4 py-3">
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Users className="w-3 h-3" />{acctContacts.length}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <button onClick={e => e.stopPropagation()} className="p-1.5 rounded-lg hover:bg-muted"><MoreHorizontal className="w-4 h-4 text-muted-foreground" /></button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={e => { e.stopPropagation(); navigate(`/accounts/${a.id}`); }}>Open Client Profile</DropdownMenuItem>
                              <DropdownMenuItem onClick={e => { e.stopPropagation(); navigate(`/add-lead?account_id=${a.id}`); }}>Edit / Add Contact</DropdownMenuItem>
                              <DropdownMenuItem onClick={e => { e.stopPropagation(); deleteAccount(a.id); }} className="text-destructive">Delete</DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                      {isExpanded && (
                        <>
                          {acctContacts.length > 0 ? acctContacts.map(c => (
                            <ContactRow key={c.id} contact={c} onDelete={deleteContact} />
                          )) : (
                            <tr className="border-b border-border bg-muted/10">
                              <td colSpan={8} className="pl-12 py-2.5 text-xs text-muted-foreground italic">No contacts yet.</td>
                            </tr>
                          )}
                          <tr className="border-b border-border bg-muted/10">
                            <td colSpan={8} className="pl-12 py-2">
                              <button onClick={() => navigate("/add-lead")}
                                className="flex items-center gap-1 text-xs text-primary hover:underline">
                                <Plus className="w-3 h-3" /> Add Contact
                              </button>
                            </td>
                          </tr>
                        </>
                      )}
                    </>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showInfo && <NewAccountInfoModal onClose={() => setShowInfo(false)} onManageSaleTypes={() => { setShowInfo(false); setShowSaleTypes(true); }} />}
      {showSaleTypes && <SaleTypeManager onClose={() => setShowSaleTypes(false)} onChanged={() => load()} />}
    </div>
  );
}