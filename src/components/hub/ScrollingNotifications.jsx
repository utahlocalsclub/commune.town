import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import {
  Phone, Mail, Calendar, Users, FileText, MessageSquare,
  TrendingUp, DollarSign, Activity as ActivityIcon, UserPlus, CheckCircle, Circle, X,
} from "lucide-react";

const ICON_MAP = {
  call: Phone, email: Mail, meeting: Calendar,
  whatsapp: MessageSquare, note: FileText, task: CheckCircle, sms: MessageSquare,
};

// Only surface LIVE events — things that just happened (within 2 min)
const LIVE_MS = 2 * 60 * 1000;

export default function ScrollingNotifications({ sizeClass = "text-xs" }) {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [liveItems, setLiveItems] = useState([]);
  const [dismissed, setDismissed] = useState(new Set());

  const fetch = useCallback(async () => {
    try {
      const now = Date.now();
      const todayStr = new Date().toISOString().split("T")[0];

      const [activities, todos, contacts, opportunities] = await Promise.all([
        base44.entities.Activity.list("-created_date", 15).catch(() => []),
        base44.entities.TodoItem.list("-due_date", 20).catch(() => []),
        base44.entities.Contact.list("-created_date", 8).catch(() => []),
        base44.entities.Opportunity.list("-updated_date", 8).catch(() => []),
      ]);

      // Incomplete tasks due today or overdue — these always scroll until completed
      const incomplete = (todos || [])
        .filter(t => t.status !== "completed" && t.status !== "done")
        .filter(t => {
          if (!t.due_date) return false;
          const due = new Date(t.due_date);
          const dueStr = due.toISOString().split("T")[0];
          return dueStr <= todayStr; // due today or overdue
        })
        .slice(0, 10)
        .map(t => ({
          id: `task-${t.id}`,
          sortTime: t.due_date || t.created_date,
          text: `${t.title}${t.contact_name ? " · " + t.contact_name : ""}`,
          icon: Circle,
          link: t.contact_id ? `/add-lead?id=${t.contact_id}` : "/todos",
          isTask: true,
        }));

      // Live notifications — things that JUST happened (within 2 min), not dismissed
      const live = [];
      (activities || []).forEach(a => {
        if (a.created_date && (now - new Date(a.created_date).getTime()) < LIVE_MS) {
          live.push({ id: `act-${a.id}`, sortTime: a.created_date, text: `${a.type || "Activity"}: ${a.subject || a.contact_name || "—"}`, icon: ICON_MAP[a.type] || ActivityIcon, link: a.contact_id ? `/add-lead?id=${a.contact_id}` : null, isTask: false });
        }
      });
      (contacts || []).forEach(c => {
        if (c.created_date && (now - new Date(c.created_date).getTime()) < LIVE_MS) {
          live.push({ id: `ct-${c.id}`, sortTime: c.created_date, text: `New contact: ${c.name}${c.company ? " · " + c.company : ""}`, icon: UserPlus, link: `/add-lead?id=${c.id}`, isTask: false });
        }
      });
      (opportunities || []).forEach(o => {
        if (o.updated_date && (now - new Date(o.updated_date).getTime()) < LIVE_MS) {
          const won = o.status === "won";
          live.push({ id: `op-${o.id}`, sortTime: o.updated_date, text: won ? `🎉 Deal won: ${o.name}` : `Deal: ${o.name} → ${o.status || "active"}`, icon: won ? DollarSign : TrendingUp, link: `/opportunity?id=${o.id}`, isTask: false });
        }
      });

      const sortedLive = live
        .filter(n => !dismissed.has(n.id))
        .sort((a, b) => new Date(b.sortTime) - new Date(a.sortTime))
        .slice(0, 8);

      setTasks(incomplete);
      setLiveItems(sortedLive);
    } catch { /* silent */ }
  }, [dismissed]);

  useEffect(() => {
    fetch();
    const iv = setInterval(fetch, 10000);
    return () => clearInterval(iv);
  }, [fetch]);

  const handleClick = (item) => {
    // Dismiss live notifications on click (they stop scrolling)
    // Tasks keep scrolling until completed — they're not dismissible
    if (!item.isTask) {
      setDismissed(prev => new Set([...prev, item.id]));
    }
    if (item.link) navigate(item.link);
  };

  const allItems = [...tasks, ...liveItems];

  // Empty by default — nothing scrolls unless there are incomplete tasks or live events
  if (!allItems.length) return <div className="flex-1" />;

  const doubled = [...allItems, ...allItems];

  return (
    <div className="flex-1 overflow-hidden relative">
      <div className="flex items-center gap-6 animate-scroll-left hover:[animation-play-state:paused] whitespace-nowrap">
        {doubled.map((n, i) => {
          const Icon = n.icon;
          const isTask = n.isTask;
          return (
            <button
              key={`${n.id}-${i}`}
              onClick={() => handleClick(n)}
              className={`flex items-center gap-1.5 ${sizeClass} flex-shrink-0 transition-colors ${n.link ? "text-muted-foreground hover:text-primary cursor-pointer" : "text-muted-foreground/50 cursor-default"}`}
            >
              <Icon className={`w-3 h-3 ${isTask ? "text-amber-500" : "text-primary"}`} />
              <span className={isTask ? "font-medium" : ""}>{isTask ? "☐ " : ""}{n.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}