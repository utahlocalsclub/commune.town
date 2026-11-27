import { useState, useEffect } from "react";
import { X, Mail, FileText, Plus, Loader2, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function EmailTemplatePicker({ onClose, onPick }) {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    base44.entities.EmailTemplate.list("-updated_date", 100)
      .then(t => setTemplates(t || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filtered = templates.filter(t =>
    !search || t.name?.toLowerCase().includes(search.toLowerCase()) ||
    t.subject?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg flex items-center gap-2"><Mail className="w-5 h-5 text-primary" /> Send Email</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 overflow-y-auto flex-1 space-y-3">
          <button onClick={() => onPick(null)} className="w-full flex items-center gap-3 p-3 border-2 border-dashed border-border rounded-xl hover:border-primary hover:bg-primary/5 transition-colors text-left">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center"><Plus className="w-5 h-5 text-primary" /></div>
            <div><p className="text-sm font-semibold">New Email (Blank)</p><p className="text-xs text-muted-foreground">Compose from scratch</p></div>
          </button>

          {templates.length > 0 && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search templates..." className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-muted-foreground italic text-center py-4">{templates.length === 0 ? "No email templates yet" : "No templates match your search"}</p>
          ) : (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase">Email Templates</p>
              {filtered.map(t => (
                <button key={t.id} onClick={() => onPick(t)} className="w-full flex items-start gap-3 p-3 border border-border rounded-xl hover:border-primary/30 hover:bg-muted/30 transition-colors text-left">
                  <div className="w-9 h-9 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0"><FileText className="w-4 h-4 text-blue-600" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold truncate">{t.name}</p>
                    <p className="text-xs text-muted-foreground truncate">{t.subject || "No subject"}</p>
                    <p className="text-[10px] text-muted-foreground/70 line-clamp-2 mt-0.5">{(t.body || "").replace(/<[^>]*>/g, '').substring(0, 100)}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}