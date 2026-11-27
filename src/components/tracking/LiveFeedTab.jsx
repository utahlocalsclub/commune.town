import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import {
  Phone, Mail, Calendar, Users, FileText, MessageSquare,
  TrendingUp, DollarSign, Activity as ActivityIcon, UserPlus, CheckCircle, Clock,
} from "lucide-react";

const ICON_MAP = {
  call: Phone, email: Mail, meeting: Calendar,
  whatsapp: MessageSquare, note: FileText, task: CheckCircle,
};

const FILTERS = [
  { id: "all", label: "All" },
  { id: "activity", label: "Activities" },
  { id: "contact", label: "Contacts" },
  { id: "opportunity", label: "Deals" },
  { id: "audit", label: "System" },
  { id: "todo", label: "Tasks" },
];

function timeAgo(dateStr) {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function LiveFeedTab() {
  const navigate = useNavigate();
  const ws = useWorkspaceEntities();
  const [feed, setFeed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");

  useEffect(() => {
    const fetchFeed = async () => {
      try {
        const [activities, auditLogs, contacts, opportunities, todos] = await Promise.all([
          ws.list("Activity", "-created_date", 50).catch(() => []),
          ws.list("AuditLog", "-created_date", 50).catch(() => []),
          ws.list("Contact", "-created_date", 20).catch(() => []),
          ws.list("Opportunity", "-updated_date", 20).catch(() => []),
          ws.list("TodoItem", "-created_date", 20).catch(() => []),
        ]);

        const items = [];
        (activities || []).forEach(a => items.push({
          id: `act-${a.id}`, type: "activity",
          icon: ICON_MAP[a.type] || ActivityIcon,
          title: a.subject || a.contact_name || "Activity",
          subtitle: [a.description, a.status].filter(Boolean).join(" · "),
          time: a.created_date,
          link: a.contact_id ? `/add-lead?id=${a.contact_id}` : null,
        }));
        (auditLogs || []).forEach(l => items.push({
          id: `log-${l.id}`, type: "audit", icon: FileText,
          title: `${l.action} ${l.entity_type || ""}`,
          subtitle: [l.user_name || l.user_email, l.entity_name].filter(Boolean).join(" · "),
          time: l.created_date, link: null,
        }));
        (contacts || []).forEach(c => items.push({
          id: `ct-${c.id}`, type: "contact", icon: UserPlus,
          title: `New contact: ${c.name}`,
          subtitle: [c.company, c.source, c.pipeline_phase].filter(Boolean).join(" · "),
          time: c.created_date, link: `/add-lead?id=${c.id}`,
        }));
        (opportunities || []).forEach(o => items.push({
          id: `op-${o.id}`, type: "opportunity",
          icon: o.status === "won" ? DollarSign : TrendingUp,
          title: `${o.name} → ${o.status || "active"}`,
          subtitle: [o.contact_name, o.expected_revenue ? `$${o.expected_revenue.toLocaleString()}` : null].filter(Boolean).join(" · "),
          time: o.updated_date, link: `/opportunity?id=${o.id}`,
        }));
        (todos || []).forEach(t => items.push({
          id: `td-${t.id}`, type: "todo", icon: CheckCircle,
          title: t.title,
          subtitle: [t.contact_name, t.priority, t.status].filter(Boolean).join(" · "),
          time: t.created_date,
          link: t.contact_id ? `/add-lead?id=${t.contact_id}` : "/todos",
        }));

        items.sort((a, b) => new Date(b.time) - new Date(a.time));
        setFeed(items);
      } catch { /* silent */ }
      finally { setLoading(false); }
    };
    fetchFeed();
    const iv = setInterval(fetchFeed, 30000);
    return () => clearInterval(iv);
  }, [ws.isTeamMode]);

  const filtered = filter === "all" ? feed : feed.filter(f => f.type === filter);

  if (loading) return <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        {FILTERS.map(f => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filter === f.id ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            {f.label}
          </button>
        ))}
        <span className="text-xs text-muted-foreground ml-auto">{filtered.length} events</span>
      </div>

      <div className="space-y-1.5">
        {filtered.length === 0 && (
          <div className="text-center py-12 text-sm text-muted-foreground">No events found.</div>
        )}
        {filtered.map(item => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={() => item.link && navigate(item.link)}
              className={`w-full flex items-start gap-3 p-3 rounded-lg border border-border bg-card text-left transition-colors ${item.link ? "hover:bg-muted/50 cursor-pointer" : "cursor-default"}`}
            >
              <div className="w-8 h-8 rounded-lg bg-muted flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4 text-muted-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">{item.title}</p>
                {item.subtitle && <p className="text-xs text-muted-foreground truncate mt-0.5">{item.subtitle}</p>}
              </div>
              <div className="flex items-center gap-1 text-xs text-muted-foreground/60 flex-shrink-0">
                <Clock className="w-3 h-3" />
                {timeAgo(item.time)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}