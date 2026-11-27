import { useState, useEffect } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, User, Building2, Search, Loader2, Plus, AlertTriangle } from "lucide-react";
import { isDoNotContact, normalizePhone } from "@/lib/doNotContact";

export default function AddContactModal({ contact, editId, onLinked, onClose }) {
  const ws = useWorkspaceEntities();
  const [mode, setMode] = useState("new");
  const [isCompany, setIsCompany] = useState(false);
  const [isBranch, setIsBranch] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", job_position: "" });
  const [search, setSearch] = useState("");
  const [allContacts, setAllContacts] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  // Dup-check data ready — Create stays disabled until the existing contacts
  // are loaded, so a match can never be missed by a too-quick submit.
  const [contactsLoaded, setContactsLoaded] = useState(false);
  // An existing contact matched by phone/email — shown instead of creating a
  // duplicate. If it's excluded, its status and history stay untouched.
  const [dupMatch, setDupMatch] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      // Page through ALL contacts — a single capped list call hid older
      // contacts (2,000+ records) from this search.
      const batch = 1000;
      let skip = 0;
      let out = [];
      let failed = false;
      for (let i = 0; i < 10; i++) {
        let part = await ws.list("Contact", "-updated_date", batch, skip).catch(() => null);
        // Rate limits can fail a page — retry once so the search doesn't
        // silently come up empty.
        if (part === null) {
          await new Promise(r => setTimeout(r, 800));
          part = await ws.list("Contact", "-updated_date", batch, skip).catch(() => null);
        }
        if (part === null) { failed = true; break; }
        out = out.concat(part);
        if (part.length < batch) break;
        skip += batch;
      }
      if (!active) return;
      setContactsLoaded(true);
      if (out.length > 0) { setAllContacts(out); setLoadError(false); }
      else setLoadError(true);
    })();
    return () => { active = false; };
  }, [mode, ws.isTeamMode, reloadKey]);

  const existingIds = contact.related_contact_ids || [];
  const results = allContacts
    .filter(c => c.id !== editId && !existingIds.includes(c.id))
    .filter(c => !search || c.name?.toLowerCase().includes(search.toLowerCase()) || c.company?.toLowerCase().includes(search.toLowerCase()) || c.phone?.includes(search));

  const handleCreate = async () => {
    if (!form.name.trim()) return;
    setSubmitting(true);
    try {
      // Never create a duplicate — check for an existing person or business
      // first (phone / email match) and review its status. An excluded match
      // keeps its status and history; the existing record is offered instead.
      const pk = normalizePhone(form.phone);
      const ek = (form.email || "").trim().toLowerCase();
      const match = allContacts.find(c =>
        (pk && pk.length >= 7 && [c.phone, c.mobile, c.phone_secondary].some(p => normalizePhone(p) === pk)) ||
        (ek && (c.email || "").trim().toLowerCase() === ek)
      );
      if (match) { setDupMatch(match); return; }
      setDupMatch(null);
      const created = await ws.create("Contact", {
        name: form.name.trim(),
        email: form.email,
        phone: form.phone,
        job_position: isCompany ? undefined : form.job_position.trim(),
        is_company: isCompany,
        company_location_type: isCompany && isBranch ? "branch" : "",
        related_contact_ids: [editId],
        pipeline_phase: "New",
      });
      onLinked(created.id);
    } catch (e) { console.error(e); alert("Failed to create contact"); }
    finally { setSubmitting(false); }
  };

  const handleLink = async (existingId) => {
    setSubmitting(true);
    try {
      const existing = allContacts.find(c => c.id === existingId);
      const backIds = [...new Set([...(existing.related_contact_ids || []), editId])];
      await ws.update("Contact", existingId, { related_contact_ids: backIds });
      onLinked(existingId);
    } catch (e) { console.error(e); alert("Failed to link"); }
    finally { setSubmitting(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">Add Associated Contact</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="flex gap-2">
            <button onClick={() => setMode("new")} className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${mode === "new" ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>Create New</button>
            <button onClick={() => setMode("existing")} className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium ${mode === "existing" ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>Link Existing</button>
          </div>

          {mode === "new" ? (
            <>
              <div className="flex gap-2">
                <button onClick={() => setIsCompany(false)} className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1 ${!isCompany ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}><User className="w-3.5 h-3.5" /> Person</button>
                <button onClick={() => setIsCompany(true)} className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center justify-center gap-1 ${isCompany ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}><Building2 className="w-3.5 h-3.5" /> Company</button>
              </div>
              <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder={isCompany ? "Company name..." : "Full name..."} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              {!isCompany && <input value={form.job_position} onChange={e => setForm(f => ({ ...f, job_position: e.target.value }))} placeholder="Job title (e.g. VP of Sales)..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />}
            {isCompany && (
              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={isBranch} onChange={e => setIsBranch(e.target.checked)} className="w-3.5 h-3.5" />
                This is a branch location{contact?.name ? ` of ${contact.name}` : ""}
              </label>
            )}
              <input value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} placeholder="Email..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} placeholder="Phone (shared numbers are OK)..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              <button onClick={handleCreate} disabled={submitting || !form.name.trim() || !contactsLoaded} className="w-full px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">{submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} {contactsLoaded ? "Create & Link" : "Checking for duplicates…"}</button>
              {dupMatch && (
                <div className="border border-amber-300 bg-amber-50 dark:bg-amber-950/20 rounded-lg p-3 space-y-2">
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-400 flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
                    Already in your contacts: {dupMatch.name}{isDoNotContact(dupMatch) ? " — this record is EXCLUDED (Not Interested / Not a Good Fit / Do Not Call), so its status was kept. No duplicate was created." : ". Link it instead of creating a duplicate."}
                  </p>
                  <button onClick={() => handleLink(dupMatch.id)} disabled={submitting} className="w-full px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">Link existing contact</button>
                </div>
              )}
            </>
          ) : (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search contacts..." className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1.5">
                {allContacts.length === 0 ? (
                  <div className="text-center py-4">
                    <p className="text-xs text-muted-foreground">{loadError ? "Couldn't load contacts." : "Loading contacts..."}</p>
                    {loadError && <button onClick={() => setReloadKey(k => k + 1)} className="mt-1.5 text-xs text-primary font-medium hover:underline">Retry</button>}
                  </div>
                ) : results.length === 0 ? <p className="text-xs text-muted-foreground text-center py-4">No contacts found</p> : results.slice(0, 50).map(c => (
                  <button key={c.id} onClick={() => handleLink(c.id)} disabled={submitting} className="w-full flex items-center gap-2 p-2 rounded-lg border border-border hover:bg-muted text-left disabled:opacity-50">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">{c.is_company ? <Building2 className="w-4 h-4 text-primary" /> : <User className="w-4 h-4 text-primary" />}</div>
                    <div className="min-w-0 flex-1"><p className="text-sm font-medium truncate">{c.name}</p><p className="text-xs text-muted-foreground truncate">{c.company || c.email || c.phone || "—"}</p></div>
                    <Plus className="w-4 h-4 text-primary flex-shrink-0" />
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}