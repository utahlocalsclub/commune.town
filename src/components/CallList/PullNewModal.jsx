import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, RefreshCw, AlertTriangle, User, Building2 } from "lucide-react";
import { dedupeByPhone } from "./dedupe";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { fetchRelatedContacts, fetchLostDealContactIds } from "@/lib/callListExclusions";
import { isCallListExcluded, isDoNotContact, buildBlockedCompanyIds } from "@/lib/doNotContact";

const getInds = (c) => [...new Set([...(c.industries || []), c.call_list_industry, c.category].filter(Boolean))];

export default function PullNewModal({ list, onClose, onMerged }) {
  const ws = useWorkspaceEntities();
  const [loading, setLoading] = useState(true);
  const [newContacts, setNewContacts] = useState([]);
  const [duplicatesSkipped, setDuplicatesSkipped] = useState(0);
  const [merging, setMerging] = useState(false);
  const [prunedExistingIds, setPrunedExistingIds] = useState(list.contact_ids || []);

  useEffect(() => {
    (async () => {
      try {
        const all = await base44.entities.Contact.list("-updated_date", 10000);
        const existingIds = list.contact_ids || [];
        let matches = all;
        if (list.filter_industries?.length) matches = matches.filter(c => getInds(c).some(i => list.filter_industries.includes(i)));
        if (list.filter_cities?.length) matches = matches.filter(c => list.filter_cities.includes(c.city));
        if (list.filter_phases?.length) matches = matches.filter(c => list.filter_phases.includes(c.pipeline_phase));
        // Site-wide defaults: people (associated contacts), Lost / Not
        // Interested / Not a Good Fit, excluded companies' staff, and
        // contacts with comm errors never join a call list through Pull New.
        let blocked = new Set();
        try {
          const related = await fetchRelatedContacts(ws, all);
          blocked = buildBlockedCompanyIds([...all, ...related]);
        } catch (e) { console.error("Related company check failed:", e); }
        // Lost on a board counts too, even though the contact record still
        // shows an earlier phase.
        const lostDealIds = await fetchLostDealContactIds(ws).catch(() => new Set());
        matches = matches.filter(c => !isCallListExcluded(c, blocked, lostDealIds));
        const newMatches = matches.filter(c => !existingIds.includes(c.id));
        const existingContacts = all.filter(c => existingIds.includes(c.id));
        // Members excluded since the list was built drop out here — the merge
        // below persists the pruned membership so they can't reappear.
        const keptExisting = existingContacts.filter(c => !isDoNotContact(c, lostDealIds));
        setPrunedExistingIds(keptExisting.map(c => c.id));
        const deduped = dedupeByPhone([...keptExisting, ...newMatches]);
        const toAdd = deduped.filter(c => !existingIds.includes(c.id));
        setNewContacts(toAdd);
        setDuplicatesSkipped(newMatches.length - toAdd.length);
      } finally { setLoading(false); }
    })();
  }, [list.id]);

  const handleMerge = async () => {
    setMerging(true);
    try {
      const newIds = [...prunedExistingIds, ...newContacts.map(c => c.id)];
      const updated = await base44.entities.CallListGroup.update(list.id, { contact_ids: newIds, total_contacts: newIds.length });
      onMerged?.(updated);
      onClose();
    } finally { setMerging(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2"><RefreshCw className="w-5 h-5 text-primary" /><h2 className="font-syne font-bold text-lg">Pull New Contacts</h2></div>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        <div className="p-5 space-y-3 overflow-y-auto">
          <p className="text-xs text-muted-foreground">Re-runs this list's saved filters and adds contacts added to the CRM since the list was created.</p>

          {loading ? (
            <div className="text-center py-8"><Loader2 className="w-5 h-5 animate-spin mx-auto text-primary" /></div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900 rounded-lg p-3 text-center">
                  <p className="text-2xl font-syne font-bold text-green-700 dark:text-green-400">{newContacts.length}</p>
                  <p className="text-xs text-muted-foreground">new to add</p>
                </div>
                <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-lg p-3 text-center">
                  <p className="text-2xl font-syne font-bold text-amber-700 dark:text-amber-400">{duplicatesSkipped}</p>
                  <p className="text-xs text-muted-foreground">duplicates skipped</p>
                </div>
              </div>

              {newContacts.length === 0 ? (
                <div className="flex items-center gap-2 p-3 bg-muted/40 rounded-lg text-xs text-muted-foreground"><AlertTriangle className="w-4 h-4" /> No new contacts match these filters since the list was created.</div>
              ) : (
                <div className="max-h-64 overflow-y-auto space-y-1 rounded-lg border border-border p-1.5">
                  {newContacts.map(c => (
                    <div key={c.id} className="flex items-center gap-1.5 bg-muted/30 rounded-lg p-2">
                      {c.is_company ? <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" /> : <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />}
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{c.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate">{c.company || c.phone || c.city || "—"}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} disabled={merging} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm font-medium hover:bg-muted disabled:opacity-50">Cancel</button>
          <button onClick={handleMerge} disabled={merging || loading || newContacts.length === 0} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {merging ? <Loader2 className="w-4 h-4 animate-spin" /> : `Add ${newContacts.length} New`}
          </button>
        </div>
      </div>
    </div>
  );
}