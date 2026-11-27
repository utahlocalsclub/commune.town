import { useState, useMemo } from "react";
import { Search, User, Building2 } from "lucide-react";

const FIELDS = ["name", "company", "email", "email_secondary", "phone", "phone_secondary", "mobile", "city", "state", "zip", "country", "website", "job_position", "category", "source", "linkedin", "social_facebook", "social_instagram"];

export default function ContactSearch({ contacts, onSelect, placeholder = "Search contacts... (type 2+ chars)", autoFocus }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);

  const results = useMemo(() => {
    if (q.trim().length < 2) return [];
    const qq = q.toLowerCase();
    const matches = contacts.filter(c => FIELDS.some(f => (c[f] || "").toString().toLowerCase().includes(qq)) || (c.tags || []).some(t => t.toLowerCase().includes(qq)));
    return matches.sort((a, b) => (a.name || "").localeCompare(b.name || "")).slice(0, 30);
  }, [q, contacts]);

  return (
    <div className="relative">
      <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
      <input
        value={q}
        onChange={e => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
      />
      {open && q.trim().length >= 2 && (
        <div className="absolute z-30 top-full left-0 right-0 mt-1 bg-card border border-border rounded-lg shadow-lg max-h-64 overflow-y-auto">
          {results.length === 0 ? (
            <p className="text-xs text-muted-foreground p-3 text-center">No contacts found</p>
          ) : results.map(c => (
            <button key={c.id} onMouseDown={() => { onSelect(c); setQ(""); setOpen(false); }} className="w-full text-left px-3 py-2 text-sm border-b border-border last:border-b-0 hover:bg-muted flex items-center gap-2">
              {c.is_company ? <Building2 className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" /> : <User className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />}
              <div className="min-w-0">
                <p className="font-medium truncate">{c.name}</p>
                <p className="text-xs text-muted-foreground truncate">{[c.company, c.phone, c.email, c.city].filter(Boolean).join(" · ")}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}