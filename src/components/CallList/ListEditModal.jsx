import { useState, useEffect, useMemo } from "react";
import { base44 } from "@/api/base44Client";
import { X, Search, Trash2, Plus, Loader2, User, Building2 } from "lucide-react";
import { isDoNotContact, buildBlockedCompanyIds, isBlockedByCompany } from "@/lib/doNotContact";

export default function ListEditModal({ list, onClose, onSaved }) {
  const [listName, setListName] = useState(list.name || "");
  const [allContacts, setAllContacts] = useState([]);
  const [currentIds, setCurrentIds] = useState(list.contact_ids || []);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const all = await base44.entities.Contact.list("-updated_date", 10000);
        setAllContacts(all || []);
        // Members excluded since the list was built drop off automatically —
        // excluded contacts are never shown or saved back onto a list.
        setCurrentIds(prev => {
          const next = prev.filter(id => {
            const c = (all || []).find(x => x.id === id);
            return !c || !isDoNotContact(c);
          });
          return next.length === prev.length ? prev : next;
        });
      } finally { setLoading(false); }
    })();
  }, []);

  const currentContacts = useMemo(() => allContacts.filter(c => currentIds.includes(c.id)), [allContacts, currentIds]);
  const blockedCompanyIds = useMemo(() => buildBlockedCompanyIds(allContacts), [allContacts]);
  const searchResults = useMemo(() => {
    if (!q.trim()) return [];
    const qq = q.toLowerCase();
    return allContacts.filter(c =>
      !currentIds.includes(c.id) &&
      !isDoNotContact(c) &&
      !isBlockedByCompany(c, blockedCompanyIds) &&
      (c.name?.toLowerCase().includes(qq) || c.company?.toLowerCase().includes(qq) || c.phone?.includes(qq) || c.city?.toLowerCase().includes(qq))
    ).slice(0, 30);
  }, [allContacts, currentIds, q, blockedCompanyIds]);

  const removeContact = (id) => setCurrentIds(prev => prev.filter(x => x !== id));
  const addContact = (id) => setCurrentIds(prev => [...prev, id]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await base44.entities.CallListGroup.update(list.id, { name: listName.trim() || list.name, contact_ids: currentIds, total_contacts: currentIds.length });
      onSaved?.(updated);
      onClose();
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-3xl border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg">Edit Call List</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>

        <div className="p-5 pb-0">
          <label className="text-xs font-semibold uppercase text-muted-foreground block mb-1">List Name</label>
          <input value={listName} onChange={e => setListName(e.target.value)} placeholder="List name..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-5 overflow-y-auto">
          {/* Current contacts */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase text-muted-foreground">On the list ({currentIds.length})</h3>
            <div className="max-h-96 overflow-y-auto space-y-1 rounded-lg border border-border p-1.5">
              {loading ? <Loader2 className="w-4 h-4 animate-spin mx-auto my-4 text-primary" /> : currentContacts.length === 0 ? <p className="text-xs text-muted-foreground p-2">No contacts.</p> : currentContacts.map(c => (
                <div key={c.id} className="flex items-center justify-between gap-2 bg-muted/30 rounded-lg p-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {c.is_company ? <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" /> : <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{c.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{c.company || c.phone || c.city || "—"}</p>
                    </div>
                  </div>
                  <button onClick={() => removeContact(c.id)} className="p-1 text-muted-foreground hover:text-destructive flex-shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
              ))}
            </div>
          </div>

          {/* Add contacts */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase text-muted-foreground">Add contacts</h3>
            <div className="relative">
              <Search className="absolute left-2 top-2 w-3.5 h-3.5 text-muted-foreground" />
              <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search by name, company, phone, city..." className="w-full pl-7 pr-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" />
            </div>
            <div className="max-h-80 overflow-y-auto space-y-1 rounded-lg border border-border p-1.5">
              {q.trim() && searchResults.length === 0 && <p className="text-xs text-muted-foreground p-2">No matches.</p>}
              {searchResults.map(c => (
                <button key={c.id} onClick={() => addContact(c.id)} className="w-full flex items-center justify-between gap-2 bg-muted/30 rounded-lg p-2 hover:bg-muted text-left">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {c.is_company ? <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" /> : <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">{c.name}</p>
                      <p className="text-[10px] text-muted-foreground truncate">{c.company || c.phone || c.city || "—"}</p>
                    </div>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-primary flex-shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex gap-2 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} disabled={saving} className="flex-1 px-4 py-2.5 rounded-lg border border-border text-sm font-medium hover:bg-muted disabled:opacity-50">Cancel</button>
          <button onClick={handleSave} disabled={saving} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : `Save (${currentIds.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}