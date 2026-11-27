import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { User, Building2, Plus, X, Loader2, Star, Crown, ChevronDown } from "lucide-react";
import AddContactModal from "./AddContactModal";

// Show at most this many associated contacts / businesses before the
// "+N more" expander.
const MAX_VISIBLE = 6;

function Expander({ count, open, onToggle }) {
  return (
    <button onClick={onToggle} className="w-full mt-1 flex items-center justify-center gap-1 text-[10px] font-medium text-primary hover:text-primary/80 py-1">
      <ChevronDown className={`w-3 h-3 transition-transform ${open ? "rotate-180" : ""}`} />
      {open ? "Show less" : `+${count} more`}
    </button>
  );
}

export default function AssociatedContacts({ contact, set, editId }) {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [showAllPeople, setShowAllPeople] = useState(false);
  const [showAllBiz, setShowAllBiz] = useState(false);

  const ids = contact.related_contact_ids || [];
  const idsKey = JSON.stringify(ids);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!ids.length) { setRelated([]); setLoading(false); return; }
      setLoading(true);
      try {
        // Fetch each linked contact by id — a capped list call can miss older
        // contacts (2,000+ records), which made valid links look missing.
        const results = await Promise.all(ids.map(id => ws.get("Contact", id).catch(() => null)));
        const found = results.filter(Boolean);
        if (active) setRelated(found);
        // Bidirectional self-heal: if a linked contact doesn't point back at
        // this one (older one-directional links or a lost write), repair the
        // back-link so the connection stays visible & editable on BOTH records.
        if (editId) {
          found.forEach(r => {
            if (!(r.related_contact_ids || []).includes(editId)) {
              const back = [...new Set([...(r.related_contact_ids || []), editId])];
              ws.update("Contact", r.id, { related_contact_ids: back }).catch(() => {});
            }
          });
        }
      } catch (e) { console.error(e); }
      finally { if (active) setLoading(false); }
    };
    load();
    return () => { active = false; };
  }, [idsKey]);

  const people = related.filter(r => !r.is_company);
  const ownBusinesses = related.filter(r => r.is_company);

  // Sibling locations — branches linked to any linked company belong to the
  // same family, so EVERY card in the family (HQ, branch, person) sees all of
  // the company's locations in the Associated Businesses section.
  const [siblingBiz, setSiblingBiz] = useState([]);
  const ownBizKey = JSON.stringify(ownBusinesses.map(b => b.id).sort());
  useEffect(() => {
    let active = true;
    (async () => {
      const seen = new Set([editId, ...ownBusinesses.map(b => b.id)]);
      const out = [];
      for (const b of ownBusinesses) {
        const sibIds = (b.related_contact_ids || []).filter(id => !seen.has(id));
        const results = await Promise.all(sibIds.map(id => ws.get("Contact", id).catch(() => null)));
        results.filter(Boolean).forEach(r => {
          if (r.is_company && !seen.has(r.id)) { seen.add(r.id); out.push(r); }
        });
      }
      if (active) setSiblingBiz(out);
    })();
    return () => { active = false; };
  }, [ownBizKey]);

  const businesses = [...ownBusinesses, ...siblingBiz];

  const handleUnlink = async (relId) => {
    if (!confirm("Remove this association?")) return;
    const nextIds = ids.filter(x => x !== relId);
    set("related_contact_ids", nextIds);
    // Persist immediately — the debounced autosave is cancelled on unmount, so
    // navigating away right after unlinking used to resurrect the link.
    if (editId) ws.update("Contact", editId, { related_contact_ids: nextIds }).catch(() => {});
    const rel = related.find(r => r.id === relId);
    if (rel) {
      try {
        // Re-fetch fresh — the other card may have gained new links since this
        // one loaded, and writing from a stale copy would clobber them.
        const fresh = await ws.get("Contact", relId).catch(() => rel);
        const backIds = (fresh?.related_contact_ids || rel.related_contact_ids || []).filter(x => x !== editId);
        // If this was the POC, clear the parent's display_contact_id
        if (rel.is_poc && contact.display_contact_id === relId) {
          set("display_contact_id", "");
        }
        await ws.update("Contact", relId, { related_contact_ids: backIds, is_poc: false });
      } catch (e) { console.error(e); }
    }
    setRelated(prev => prev.filter(r => r.id !== relId));
  };

  const handleSetDisplay = (relId) => {
    set("display_contact_id", relId);
    if (editId) ws.update("Contact", editId, { display_contact_id: relId }).catch(() => {});
  };

  // Toggle POC: only one associated contact can be POC at a time.
  // The POC receives all emails/automations sent to the parent company.
  const handleTogglePOC = async (relId) => {
    const currentPOC = related.find(r => r.is_poc);
    const target = related.find(r => r.id === relId);
    const newPOCState = !(target?.is_poc);
    try {
      // Clear previous POC
      if (currentPOC && currentPOC.id !== relId) {
        await ws.update("Contact", currentPOC.id, { is_poc: false });
      }
      // Set new POC
      await ws.update("Contact", relId, { is_poc: newPOCState });
      setRelated(prev => prev.map(r => r.id === relId ? { ...r, is_poc: newPOCState } : r.id === currentPOC?.id ? { ...r, is_poc: false } : r));
    } catch (e) { console.error("POC toggle error:", e); }
  };

  const handleLinked = (newId) => {
    const nextIds = [...new Set([...ids, newId])];
    set("related_contact_ids", nextIds);
    // Persist immediately — the debounced autosave is cancelled on unmount, so
    // linking then quickly opening the other card used to drop this side.
    if (editId) ws.update("Contact", editId, { related_contact_ids: nextIds }).catch(() => {});
    setShowAdd(false);
  };

  const personCard = (r) => {
    const isDisplay = contact.display_contact_id === r.id || (!contact.display_contact_id && r === people[0]);
    const isPOC = r.is_poc;
    return (
      <div key={r.id} className={`flex items-center gap-2 border rounded-lg p-2 ${isPOC ? "bg-amber-50 dark:bg-amber-950/20 border-amber-300 dark:border-amber-700" : isDisplay ? "bg-primary/5 border-primary/30" : "bg-muted/30 border-border"}`}>
        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
          {r.photo_url ? <img src={r.photo_url} alt={r.name} className="w-full h-full object-cover" /> : r.is_company ? <Building2 className="w-4 h-4 text-primary" /> : <User className="w-4 h-4 text-primary" />}
        </div>
        <button onClick={() => navigate(`/add-lead?id=${r.id}`)} className="flex-1 min-w-0 text-left">
          <p className="text-xs font-medium truncate">{r.name}</p>
          {!r.is_company && r.job_position && <p className="text-[10px] text-muted-foreground truncate">{r.job_position}</p>}
          <p className="text-[10px] text-muted-foreground truncate">{[r.phone, r.email].filter(Boolean).join(" · ") || (r.is_company ? "Company" : "Person")}</p>
        </button>
        {/* POC toggle — receives all emails/automations for this company */}
        <button onClick={() => handleTogglePOC(r.id)} className={`p-1 rounded ${isPOC ? "text-amber-500 bg-amber-100 dark:bg-amber-900/30" : "text-muted-foreground hover:text-amber-400"}`} title={isPOC ? "Point of Contact — receives all emails/automations" : "Set as Point of Contact"}>
          <Crown className={`w-3.5 h-3.5 ${isPOC ? "fill-current" : ""}`} />
        </button>
        <button onClick={() => handleSetDisplay(r.id)} className={`p-1 rounded ${isDisplay ? "text-amber-500" : "text-muted-foreground hover:text-amber-400"}`} title={isDisplay ? "Shown under contact name" : "Show under contact name"}>
          <Star className={`w-3.5 h-3.5 ${isDisplay ? "fill-current" : ""}`} />
        </button>
        <button onClick={() => handleUnlink(r.id)} className="p-1 text-muted-foreground hover:text-destructive"><X className="w-3.5 h-3.5" /></button>
      </div>
    );
  };

  const businessCard = (r) => {
    const isDirect = ownBusinesses.some(b => b.id === r.id);
    const locType = r.company_location_type;
    return (
      <div key={r.id} className={`flex items-center gap-2 border rounded-lg p-2 ${locType === "branch" ? "bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900" : locType === "hq" ? "bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-900" : "bg-muted/30 border-border"}`}>
        <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
          {r.business_logo_url ? <img src={r.business_logo_url} alt={r.name} className="w-full h-full object-cover" /> : <Building2 className="w-4 h-4 text-primary" />}
        </div>
        <button onClick={() => navigate(`/add-lead?id=${r.id}`)} className="flex-1 min-w-0 text-left">
          <p className="text-xs font-medium truncate flex items-center gap-1">
            <span className="truncate">{r.name}</span>
            {locType === "hq" && <span className="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-indigo-600 text-white flex-shrink-0">HQ</span>}
            {locType === "branch" && <span className="text-[9px] font-bold uppercase px-1 py-0.5 rounded bg-blue-600 text-white flex-shrink-0">Branch</span>}
          </p>
          <p className="text-[10px] text-muted-foreground truncate">
            {[r.city && r.state ? `${r.city}, ${r.state}` : (r.city || r.state || ""), r.phone].filter(Boolean).join(" · ") || "Company location"}
          </p>
        </button>
        {isDirect && <button onClick={() => handleUnlink(r.id)} className="p-1 text-muted-foreground hover:text-destructive" title="Remove association"><X className="w-3.5 h-3.5" /></button>}
      </div>
    );
  };

  // Dual-tabbed box — default tab flips by contact type: businesses default
  // to Associated Contacts, individuals default to Associated Businesses.
  const [tab, setTab] = useState(contact?.is_company ? "contacts" : "businesses");

  return (
    <div className="border border-border rounded-xl overflow-hidden">
      {/* Tab bar */}
      <div className="flex items-stretch bg-muted/50 border-b border-border">
        <button onClick={() => setTab("contacts")}
          className={`flex-1 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide transition-colors flex items-center justify-center gap-1.5 ${tab === "contacts" ? "bg-card text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"}`}>
          <User className="w-3.5 h-3.5" /> Contacts {people.length > 0 && <span className="text-[9px] font-bold bg-primary/10 text-primary px-1.5 rounded-full">{people.length}</span>}
        </button>
        <button onClick={() => setTab("businesses")}
          className={`flex-1 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide transition-colors flex items-center justify-center gap-1.5 border-l border-border ${tab === "businesses" ? "bg-card text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"}`}>
          <Building2 className="w-3.5 h-3.5" /> Businesses {businesses.length > 0 && <span className="text-[9px] font-bold bg-primary/10 text-primary px-1.5 rounded-full">{businesses.length}</span>}
        </button>
      </div>

      <div className="p-3">
        {tab === "contacts" ? (
          <>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Associated Contacts</h3>
              <button onClick={() => setShowAdd(true)} disabled={!editId}
                title="Add an associated contact. A linked person or company is connected to this card — linked contacts can share a phone number without being flagged as duplicates."
                className="w-8 h-8 flex items-center justify-center bg-primary text-white rounded-lg hover:bg-primary/90 disabled:opacity-40 flex-shrink-0">
                <Plus className="w-4 h-4" />
              </button>
            </div>
            {loading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading...</div>
            ) : people.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">No associated contacts yet. Add a person or company linked to this contact — linked contacts can share a phone number without being flagged as duplicates.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(showAllPeople ? people : people.slice(0, MAX_VISIBLE)).map(personCard)}
                </div>
                {people.length > MAX_VISIBLE && <Expander count={people.length - MAX_VISIBLE} open={showAllPeople} onToggle={() => setShowAllPeople(v => !v)} />}
              </>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Associated Businesses</h3>
              <span className="text-[10px] text-muted-foreground">Locations &amp; branches</span>
            </div>
            {loading ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading...</div>
            ) : businesses.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">No business locations yet. Add a branch or linked company here — every location of this company shows up in this section on all of its contact cards.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(showAllBiz ? businesses : businesses.slice(0, MAX_VISIBLE)).map(businessCard)}
                </div>
                {businesses.length > MAX_VISIBLE && <Expander count={businesses.length - MAX_VISIBLE} open={showAllBiz} onToggle={() => setShowAllBiz(v => !v)} />}
              </>
            )}
          </>
        )}
      </div>

      {showAdd && <AddContactModal contact={contact} editId={editId} onLinked={handleLinked} onClose={() => setShowAdd(false)} />}
    </div>
  );
}