import { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, Search, ChevronDown, ChevronRight, Check, Users, Filter, Plus } from "lucide-react";
import { dedupeByPhone } from "./dedupe";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { fetchRelatedContacts, fetchLostDealContactIds } from "@/lib/callListExclusions";
import { isDoNotContact, isCallListExcluded, buildBlockedCompanyIds, isBlockedByCompany } from "@/lib/doNotContact";

const getInds = (c) => [...new Set([...(c.industries || []), c.call_list_industry, c.category].filter(Boolean))];

function ToggleList({ items, selected, onToggle, placeholder }) {
  const [q, setQ] = useState("");
  const filtered = items.filter(i => i.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-muted-foreground" />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder={placeholder} className="w-full pl-7 pr-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" />
      </div>
      <div className="max-h-40 overflow-y-auto rounded-lg border border-border divide-y divide-border">
        {filtered.length === 0 && <p className="text-xs text-muted-foreground p-2">No items.</p>}
        {filtered.map(item => {
          const on = selected.includes(item);
          return (
            <button key={item} onClick={() => onToggle(item)} className={`w-full flex items-center justify-between px-2.5 py-1.5 text-xs text-left ${on ? "bg-primary/10 text-primary font-medium" : "hover:bg-muted"}`}>
              <span className="truncate">{item}</span>
              <span className={`w-4 h-4 rounded border flex items-center justify-center flex-shrink-0 ml-2 ${on ? "bg-primary border-primary" : "border-border"}`}>{on && <Check className="w-3 h-3 text-white" />}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Section({ title, count, open, onToggle, children }) {
  return (
    <div className="border border-border rounded-xl overflow-hidden">
      <button onClick={onToggle} className="w-full flex items-center justify-between px-3 py-2 bg-muted/40 hover:bg-muted">
        <span className="text-xs font-semibold uppercase tracking-wide">{title} {count > 0 && <span className="ml-1 text-primary">({count})</span>}</span>
        {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
      </button>
      {open && <div className="p-2.5">{children}</div>}
    </div>
  );
}

export default function CreateFromCRMModal({ onClose, onCreate }) {
  const ws = useWorkspaceEntities();
  const [listName, setListName] = useState("");
  const [blockedCompanyIds, setBlockedCompanyIds] = useState(new Set());
  const [lostDealIds, setLostDealIds] = useState(new Set());
  const [allContacts, setAllContacts] = useState([]);
  const [industries, setIndustries] = useState([]);
  const [cities, setCities] = useState([]);
  const [phases, setPhases] = useState([]);
  const [filters, setFilters] = useState({ industries: [], cities: [], phases: [], excludeTags: [] });
  const [manualIds, setManualIds] = useState(new Set());
  const [contactQ, setContactQ] = useState("");
  const [open, setOpen] = useState({ industries: true, cities: false, phases: false, exclude: false, manual: false });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const contacts = await base44.entities.Contact.list("-updated_date", 10000);
        setAllContacts(contacts || []);
        setIndustries([...new Set((contacts || []).flatMap(getInds))].sort());
        setCities([...new Set((contacts || []).filter(c => c.city).map(c => c.city))].sort());
        setPhases([...new Set((contacts || []).filter(c => c.pipeline_phase).map(c => c.pipeline_phase))].sort());
        // Excluded BUSINESSES block their associated people — resolve the
        // related contacts so company-level exclusion can be applied below.
        try {
          const related = await fetchRelatedContacts(ws, contacts || []);
          setBlockedCompanyIds(buildBlockedCompanyIds([...(contacts || []), ...related]));
        } catch (e) { console.error("Related company check failed:", e); }
        // Businesses with a deal/card sitting in Lost are excluded even though
        // their contact record still shows an earlier phase.
        try { setLostDealIds(await fetchLostDealContactIds(ws)); } catch (e) { console.error("Lost deal check failed:", e); }
      } finally { setLoading(false); }
    })();
  }, []);

  const toggle = (type, value) => setFilters(f => { const arr = f[type].includes(value) ? f[type].filter(x => x !== value) : [...f[type], value]; return { ...f, [type]: arr }; });
  const toggleManual = (id) => setManualIds(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleOpen = (k) => setOpen(o => ({ ...o, [k]: !o[k] }));

  const filteredContacts = useMemo(() => {
    let r = allContacts;
    if (filters.industries.length) r = r.filter(c => getInds(c).some(i => filters.industries.includes(i)));
    if (filters.cities.length) r = r.filter(c => filters.cities.includes(c.city));
    if (filters.phases.length) r = r.filter(c => filters.phases.includes(c.pipeline_phase));
    if (filters.excludeTags.length) r = r.filter(c => !filters.excludeTags.some(t => (c.tags || []).includes(t)));
    // Never generate a list containing excluded contacts — DNC statuses and
    // excluded companies' staff are left off entirely (deliberate reactivation
    // happens on the contact card, not here).
    r = r.filter(c => !isCallListExcluded(c, blockedCompanyIds, lostDealIds));
    return r;
  }, [allContacts, filters, blockedCompanyIds, lostDealIds]);

  const manualContacts = useMemo(() => allContacts.filter(c => manualIds.has(c.id)), [allContacts, manualIds]);
  const combined = useMemo(() => [...new Map([...filteredContacts, ...manualContacts].map(c => [c.id, c])).values()], [filteredContacts, manualContacts]);
  const finalContacts = useMemo(() => dedupeByPhone(combined), [combined]);
  const removedDupes = combined.length - finalContacts.length;

  const contactSearchResults = useMemo(() => {
    if (!contactQ.trim()) return [];
    const q = contactQ.toLowerCase();
    return allContacts.filter(c => !manualIds.has(c.id) && !isDoNotContact(c) && !isBlockedByCompany(c, blockedCompanyIds) && (c.name?.toLowerCase().includes(q) || c.company?.toLowerCase().includes(q) || c.phone?.includes(q) || c.city?.toLowerCase().includes(q))).slice(0, 40);
  }, [allContacts, contactQ, manualIds, blockedCompanyIds]);

  const handleCreate = async () => {
    const name = listName.trim() || `CRM List - ${new Date().toLocaleDateString()}`;
    if (finalContacts.length === 0) return;
    setSubmitting(true);
    try {
      const newList = await base44.entities.CallListGroup.create({
        name,
        contact_ids: finalContacts.map(c => c.id),
        total_contacts: finalContacts.length,
        source: "crm_selection",
        filter_industries: filters.industries,
        filter_cities: filters.cities,
        filter_phases: filters.phases,
        filter_contact_ids: [...manualIds],
      });
      onCreate?.(newList);
      onClose();
    } finally { setSubmitting(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2"><Filter className="w-5 h-5 text-primary" /><h2 className="font-syne font-bold text-lg">Create List from CRM</h2></div>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">List Name</label>
            <input value={listName} onChange={e => setListName(e.target.value)} placeholder="e.g. Plumbers - Springfield" disabled={submitting} className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>

          {loading ? (
            <div className="text-center py-8"><Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" /></div>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">Toggle any combination — one item is enough. City + Industry narrows the list.</p>
              <Section title="Industries" count={filters.industries.length} open={open.industries} onToggle={() => toggleOpen("industries")}>
                <ToggleList items={industries} selected={filters.industries} onToggle={v => toggle("industries", v)} placeholder="Search industries..." />
              </Section>
              <Section title="Cities" count={filters.cities.length} open={open.cities} onToggle={() => toggleOpen("cities")}>
                <ToggleList items={cities} selected={filters.cities} onToggle={v => toggle("cities", v)} placeholder="Search cities..." />
              </Section>
              <Section title="Pipeline Phases" count={filters.phases.length} open={open.phases} onToggle={() => toggleOpen("phases")}>
                <ToggleList items={phases} selected={filters.phases} onToggle={v => toggle("phases", v)} placeholder="Search phases..." />
              </Section>

              <Section title="Exclude Tagged" count={filters.excludeTags.length} open={open.exclude} onToggle={() => toggleOpen("exclude")}>
                <div className="flex gap-2">
                  {["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"].map(t => (
                    <button key={t} onClick={() => toggle("excludeTags", t)} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${filters.excludeTags.includes(t) ? "bg-red-100 text-red-700" : "bg-muted text-muted-foreground hover:text-foreground"}`}>{t}</button>
                  ))}
                </div>
              </Section>

              <Section title={`Manually Pick Contacts (${manualIds.size})`} count={manualIds.size} open={open.manual} onToggle={() => toggleOpen("manual")}>
                <div className="space-y-2">
                  <div className="relative">
                    <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-muted-foreground" />
                    <input value={contactQ} onChange={e => setContactQ(e.target.value)} placeholder="Search contacts to add..." className="w-full pl-7 pr-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" />
                  </div>
                  {contactSearchResults.length > 0 && (
                    <div className="max-h-32 overflow-y-auto rounded-lg border border-border divide-y divide-border">
                      {contactSearchResults.map(c => (
                        <button key={c.id} onClick={() => { toggleManual(c.id); }} className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs text-left hover:bg-muted">
                          <span className="truncate">{c.name} {c.company && <span className="text-muted-foreground">· {c.company}</span>}</span>
                          <Plus className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                  {manualContacts.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {manualContacts.map(c => (
                        <span key={c.id} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">{c.name}<button onClick={() => toggleManual(c.id)} className="hover:text-destructive">×</button></span>
                      ))}
                    </div>
                  )}
                </div>
              </Section>

              <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg">
                <div className="text-xs">
                  <p className="font-medium">{finalContacts.length} contacts will be added</p>
                  {removedDupes > 0 && <p className="text-amber-600">{removedDupes} duplicate phone number{removedDupes > 1 ? "s" : ""} removed (kept person's number)</p>}
                </div>
                <Users className="w-5 h-5 text-muted-foreground" />
              </div>
            </>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} disabled={submitting} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm font-medium hover:bg-muted disabled:opacity-50">Cancel</button>
          <button onClick={handleCreate} disabled={submitting || finalContacts.length === 0} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : `Create (${finalContacts.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}