import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, CheckCircle2, Loader2, Mail, Building2, User, ChevronDown, ChevronRight, RefreshCw, Inbox } from "lucide-react";

// Shows the data that WOULD be synced from Odoo or Gmail, with per-item
// checkboxes so the user picks exactly what to import before anything is written.
export default function SyncPreviewModal({ type, data, onClose, onDone }) {
  const [selected, setSelected] = useState(() => {
    // Everything is selected by default
    const s = new Set();
    buildItems().forEach(i => s.add(i._key));
    return s;
  });
  const [expanded, setExpanded] = useState(new Set());
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState("");

  function buildItems() {
    if (type === "odoo") {
      const d = data || {};
      const tag = (arr, type, entity, action) => (arr || []).map((c, i) => ({
        ...c, _key: `${type}_${i}`, _type: type, _entity: entity, _action: action,
        _label: c.name || c.company_name || "(unnamed)", _id: c.id,
      }));
      return [
        ...tag(d.newContacts, "New Contact", "Contact", "create"),
        ...tag(d.updateContacts, "Update Contact", "Contact", "update"),
        ...tag(d.newCompanies, "New Company", "Account", "create"),
        ...tag(d.updateCompanies, "Update Company", "Account", "update"),
        ...tag(d.newLeads, "New Lead", "CRMLead", "create"),
        ...tag(d.updateLeads, "Update Lead", "CRMLead", "update"),
      ];
    }
    if (type === "gmail") {
      return (data?.matched || []).map((m, i) => ({
        ...m, _key: `gmail_${m.contactId || i}`, _type: "Gmail Match",
        _label: m.contactName, _messages: m.messages || [],
      }));
    }
    return [];
  }

  const items = buildItems();
  const allKeys = items.map(i => i._key);
  const allSelected = allKeys.length > 0 && allKeys.every(k => selected.has(k));

  const toggle = (key) => setSelected(prev => { const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s; });
  const toggleAll = () => setSelected(prev => allSelected ? new Set() : new Set(allKeys));
  const toggleExpand = (key) => setExpanded(prev => { const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s; });

  const handleImport = async () => {
    setImporting(true);
    let imported = 0;

    if (type === "odoo") {
      const toCreate = { Contact: [], Account: [], CRMLead: [] };
      const toUpdate = { Contact: [], Account: [], CRMLead: [] };
      for (const item of items) {
        if (!selected.has(item._key)) continue;
        const { _key, _type, _entity, _action, _id, _label, id, ...payload } = item;
        if (_action === "create") toCreate[_entity].push(payload);
        else toUpdate[_entity].push({ id: id || _id, payload });
      }
      setProgress("Creating new records...");
      for (const [entity, list] of Object.entries(toCreate)) {
        if (!list.length) continue;
        try { await base44.entities[entity].bulkCreate(list); imported += list.length; } catch (e) { console.error(`Create ${entity}:`, e); }
      }
      setProgress("Updating existing records...");
      for (const [entity, list] of Object.entries(toUpdate)) {
        for (const { id, payload } of list) {
          try { await base44.entities[entity].update(id, payload); imported++; } catch (e) { console.error(`Update ${entity}:`, e); }
        }
      }
    } else if (type === "gmail") {
      for (const item of items) {
        if (!selected.has(item._key)) continue;
        setProgress(`Syncing emails for ${item._label}...`);
        const contact = await base44.entities.Contact.get(item.contactId).catch(() => null);
        if (!contact) continue;
        const newEntries = [];
        for (const m of item._messages) {
          const note = `${m.subject} — ${m.snippet}`.slice(0, 280);
          newEntries.push({ type: "email", timestamp: m.date ? new Date(m.date).toISOString() : new Date().toISOString(), note, details: `from ${m.from}` });
          try {
            await base44.entities.Activity.create({ type: "email", subject: m.subject, status: "completed", contact_id: contact.id, contact_name: contact.name, description: m.snippet, owner: m.from });
            imported++;
          } catch (e) { /* still appended to log below */ }
        }
        const log = [...(contact.activity_log || []), ...newEntries];
        await base44.entities.Contact.update(contact.id, { activity_log: log, last_activity: new Date().toISOString(), emails_count: (contact.emails_count || 0) + newEntries.length });
      }
    }

    setImporting(false);
    setProgress("");
    onDone?.(imported);
  };

  const typeLabel = type === "odoo" ? "Odoo" : "Gmail";
  const icon = type === "odoo" ? <Building2 className="w-5 h-5 text-[#714B67]" /> : <Mail className="w-5 h-5 text-primary" />;

  const fieldList = (item) => {
    if (type === "gmail") return null;
    const fields = ["email", "phone", "company", "website", "city", "state", "zip", "vat", "job_position", "street"];
    return fields.filter(f => item[f]).map(f => `${f}: ${item[f]}`);
  };

  // Group items by type for sectioned display
  const sections = type === "odoo"
    ? ["New Contact", "Update Contact", "New Company", "Update Company", "New Lead", "Update Lead"]
        .map(label => ({ label, items: items.filter(i => i._type === label) }))
        .filter(s => s.items.length > 0)
    : [{ label: "Matched Contacts", items }];

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center">{icon}</div>
            <div>
              <h2 className="font-syne font-bold text-lg">{typeLabel} Sync Preview</h2>
              <p className="text-xs text-muted-foreground">{items.length} items found · {selected.size} selected</p>
            </div>
          </div>
          <button onClick={onClose} disabled={importing} className="text-muted-foreground hover:text-foreground disabled:opacity-50"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-5 py-2 border-b border-border flex items-center justify-between bg-muted/30">
          <button onClick={toggleAll} disabled={importing} className="text-xs font-medium text-primary hover:underline">
            {allSelected ? "Deselect All" : `Select All (${allKeys.length})`}
          </button>
          <span className="text-xs text-muted-foreground">Review each item below, then import what you want</span>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {sections.map(sec => (
            <div key={sec.label}>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">{sec.label} ({sec.items.length})</h3>
              <div className="space-y-1.5">
                {sec.items.map(item => {
                  const isSel = selected.has(item._key);
                  const isExp = expanded.has(item._key);
                  const fields = fieldList(item);
                  return (
                    <div key={item._key} className={`rounded-xl border p-2.5 transition-colors ${isSel ? "border-primary bg-primary/5" : "border-border opacity-60"}`}>
                      <div className="flex items-center gap-2">
                        <input type="checkbox" checked={isSel} onChange={() => toggle(item._key)} disabled={importing} className="w-4 h-4 flex-shrink-0" />
                        {type === "gmail" && (
                          <button onClick={() => toggleExpand(item._key)} className="text-muted-foreground hover:text-foreground">
                            {isExp ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </button>
                        )}
                        <span className="font-medium text-sm truncate flex-1">{item._label}</span>
                        {type === "gmail" && <span className="text-[10px] text-muted-foreground bg-muted px-1.5 py-0.5 rounded">{item._messages?.length || 0} msg(s)</span>}
                      </div>
                      {fields && fields.length > 0 && (
                        <div className="ml-6 mt-1 flex flex-wrap gap-x-3 gap-y-0.5">
                          {fields.slice(0, 4).map((f, i) => <span key={i} className="text-[11px] text-muted-foreground">{f}</span>)}
                        </div>
                      )}
                      {type === "gmail" && isExp && item._messages?.length > 0 && (
                        <div className="ml-6 mt-2 space-y-1.5">
                          {item._messages.map((m, mi) => (
                            <div key={mi} className="text-xs bg-muted/40 rounded-lg p-2 border border-border">
                              <div className="flex items-center gap-1.5 mb-0.5">
                                <Mail className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                                <span className="font-medium truncate">{m.subject}</span>
                              </div>
                              <p className="text-muted-foreground truncate">{m.from} · {m.date ? new Date(m.date).toLocaleDateString() : ""}</p>
                              {m.snippet && <p className="text-muted-foreground/70 mt-0.5 line-clamp-2">{m.snippet}</p>}
                            </div>
                          ))}
                        </div>
                      )}
                      {type === "gmail" && !isExp && item._messages?.length > 0 && (
                        <p className="ml-6 mt-0.5 text-[11px] text-muted-foreground truncate">{item._messages[0].subject} {item._messages.length > 1 ? `+${item._messages.length - 1} more` : ""}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
          {items.length === 0 && (
            <div className="text-center py-12">
              <Inbox className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm text-muted-foreground">No data found to sync.</p>
            </div>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-border bg-muted/30">
          <button onClick={onClose} disabled={importing} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted disabled:opacity-50">Cancel</button>
          <button onClick={handleImport} disabled={importing || selected.size === 0} className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {importing ? <><Loader2 className="w-4 h-4 animate-spin" /> {progress || "Importing..."}</> : <><CheckCircle2 className="w-4 h-4" /> Import Selected ({selected.size})</>}
          </button>
        </div>
      </div>
    </div>
  );
}