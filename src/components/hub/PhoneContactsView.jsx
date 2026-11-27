import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Search, Building2, User as UserIcon, Loader2 } from "lucide-react";
import CommunicationActions from "@/components/comm/CommunicationActions";

/**
 * PhoneContactsView — the phone's phone book. Lists the user's contacts with a
 * search box; the call button on each row is the SAME control the contact
 * card uses, so a call goes through the user's default action (Standard
 * Phone, Google Voice, or WhatsApp), honors Do-Not-Call / lost / not-a-fit
 * blocking, logs to the contact's activity feed, and pops the Google search
 * on their other synced device — identical to calling from the contact card.
 */
export default function PhoneContactsView() {
  const [q, setQ] = useState("");
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async (search) => {
    setLoading(true);
    try {
      const query = search ? { name: { $regex: search, $options: "i" } } : {};
      const res = await base44.entities.Contact.filter(query, {
        sort: "-updated_date",
        limit: 50,
        fields: ["name", "company", "phone", "is_company", "call_list_status", "pipeline_phase", "do_not_call", "do_not_whatsapp"],
      });
      setContacts(res.items || []);
    } catch (e) { console.error("Phone contacts load failed:", e); }
    setLoading(false);
  };

  useEffect(() => {
    const t = setTimeout(() => load(q.trim()), q ? 350 : 0);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div className="flex flex-col h-full">
      <div className="p-2.5 border-b border-border flex-shrink-0">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search contacts..."
            className="w-full pl-8 pr-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
          />
        </div>
      </div>
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-muted-foreground text-xs">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading contacts…
          </div>
        ) : contacts.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground text-xs">No contacts found</div>
        ) : contacts.map(c => (
          <div key={c.id} className="flex items-center gap-2.5 p-2 rounded-xl bg-card border border-border">
            <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
              {c.is_company ? <Building2 className="w-4 h-4 text-primary" /> : <UserIcon className="w-4 h-4 text-primary" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold truncate">{c.name}</p>
              {(c.company || c.phone) && <p className="text-[10px] text-muted-foreground truncate">{c.company || c.phone}</p>}
            </div>
            <CommunicationActions
              contact={c}
              phone={c.phone}
              size="xs"
              sourcePage="phone"
              sourceEntity="Contact"
              sourceEntityId={c.id}
            />
          </div>
        ))}
      </div>
    </div>
  );
}