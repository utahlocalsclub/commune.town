import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Bell, Phone, Mail, Calendar, ListTodo, FileText, ChevronRight } from "lucide-react";

const ICONS = { call: Phone, email: Mail, meeting: Calendar, task: ListTodo, note: FileText, whatsapp: Mail };
const COLORS = { call: "text-primary", email: "text-blue-600", meeting: "text-green-600", task: "text-purple-600", note: "text-amber-600" };

export default function FeedTab() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    base44.entities.Activity.list("-created_date", 100).then(a => setItems(a || [])).finally(() => setLoading(false));
    const unsub = base44.entities.Activity.subscribe?.((e) => { if (e.type === "create") setItems(prev => [e.data, ...prev].slice(0, 100)); });
    return () => unsub?.();
  }, []);

  const go = (it) => { if (it.contact_id) navigate(`/add-lead?id=${it.contact_id}`); else if (it.lead_id) navigate(`/opportunity?id=${it.lead_id}`); };

  return (
    <div className="h-full overflow-y-auto p-4 space-y-2">
      <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Activity Feed</p>
      {loading ? <p className="text-sm text-muted-foreground">Loading...</p> : items.length === 0 ? (
        <div className="text-center py-12"><Bell className="w-8 h-8 text-muted-foreground mx-auto mb-2 opacity-40" /><p className="text-sm text-muted-foreground">No activity yet</p></div>
      ) : items.map(it => {
        const Icon = ICONS[it.type] || Bell;
        return (
          <button key={it.id} onClick={() => go(it)} className="w-full flex items-start gap-3 p-3 rounded-xl border border-border hover:bg-muted text-left">
            <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center flex-shrink-0"><Icon className={`w-4 h-4 ${COLORS[it.type] || "text-muted-foreground"}`} /></div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{it.subject || it.type}</p>
              {it.description && <p className="text-xs text-muted-foreground truncate">{it.description}</p>}
              <p className="text-[10px] text-muted-foreground mt-0.5">{it.contact_name || ""} · {new Date(it.created_date).toLocaleString()}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-muted-foreground flex-shrink-0" />
          </button>
        );
      })}
    </div>
  );
}