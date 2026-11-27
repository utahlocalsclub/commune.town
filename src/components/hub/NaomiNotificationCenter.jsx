import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Bell, X, CheckCheck, Settings as Gear, ListTodo, Trophy, UserPlus, Calendar } from "lucide-react";

const STORE_KEY = "naomi_notif_v1";
const SETTINGS_KEY = "naomi_notif_settings_v1";

export function loadNaomiSettings() {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || { dueToday: true, wins: true, newContacts: true, muteTips: false }; }
  catch { return { dueToday: true, wins: true, newContacts: true, muteTips: false }; }
}
function loadStore() { try { return JSON.parse(localStorage.getItem(STORE_KEY)) || { read: {} }; } catch { return { read: {} }; } }
function saveStore(s) { localStorage.setItem(STORE_KEY, JSON.stringify(s)); }
function saveSettings(s) { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); }

/**
 * NaomiNotificationCenter — a bell in the Communication Hub header that surfaces
 * Naomi's proactive notifications (due today, won deals, new contacts) with a
 * persisted unread state and a small management panel (toggle each feed, mute
 * proactive tips). Replaces the old single-transient-popup model with a real
 * notification inbox the user can open, read, and dismiss.
 */
export default function NaomiNotificationCenter() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [read, setRead] = useState(() => loadStore().read);
  const [settings, setSettings] = useState(() => loadNaomiSettings());
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) { setOpen(false); setShowSettings(false); } };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  useEffect(() => {
    const fetchItems = async () => {
      const now = new Date();
      const todayStr = now.toISOString().split("T")[0];
      const weekAgo = new Date(now.getTime() - 7 * 86400000).toISOString();
      const dayAgo = new Date(now.getTime() - 86400000).toISOString();
      const [todos, events, opps, contacts] = await Promise.all([
        base44.entities.TodoItem.list("-updated_date", 50).catch(() => []),
        base44.entities.CalendarEvent.list("-updated_date", 50).catch(() => []),
        base44.entities.Opportunity.list("-updated_date", 50).catch(() => []),
        base44.entities.Contact.list("-created_date", 20).catch(() => []),
      ]);
      const out = [];
      if (settings.dueToday) {
        (todos || []).forEach(t => {
          if (t.status === "completed" || t.status === "cancelled" || !t.due_date) return;
          if (new Date(t.due_date).toISOString().split("T")[0] === todayStr) {
            out.push({ id: `due-${t.id}`, text: `Due today: ${t.title}${t.contact_name ? " · " + t.contact_name : ""}`, link: t.contact_id ? `/add-lead?id=${t.contact_id}` : "/todos", icon: ListTodo, ts: t.due_date });
          }
        });
        (events || []).forEach(e => {
          if (e.status !== "scheduled" || e.date !== todayStr) return;
          out.push({ id: `mtg-${e.id}`, text: `Meeting today: ${e.title}${e.time ? " at " + e.time : ""}`, link: e.contact_id ? `/add-lead?id=${e.contact_id}` : "/calendar", icon: Calendar, ts: `${e.date}T${e.time || "00:00"}` });
        });
      }
      if (settings.wins) {
        (opps || []).forEach(o => {
          if (o.status === "won" && o.updated_date && o.updated_date >= weekAgo) {
            out.push({ id: `win-${o.id}`, text: `🎉 Won: ${o.name}`, link: `/opportunity?id=${o.id}`, icon: Trophy, ts: o.updated_date });
          }
        });
      }
      if (settings.newContacts) {
        (contacts || []).forEach(c => {
          if (c.created_date && c.created_date >= dayAgo) {
            out.push({ id: `new-${c.id}`, text: `New contact: ${c.name}`, link: `/add-lead?id=${c.id}`, icon: UserPlus, ts: c.created_date });
          }
        });
      }
      out.sort((a, b) => new Date(b.ts) - new Date(a.ts));
      setItems(out.slice(0, 25));
    };
    fetchItems();
    const iv = setInterval(fetchItems, 60000);
    return () => clearInterval(iv);
  }, [settings.dueToday, settings.wins, settings.newContacts]);

  const unread = items.filter(i => !read[i.id]).length;

  const markAllRead = () => {
    const r = { ...read }; items.forEach(i => { r[i.id] = true; });
    setRead(r); saveStore({ read: r });
  };
  const handleClick = (item) => {
    const r = { ...read, [item.id]: true }; setRead(r); saveStore({ read: r });
    setOpen(false);
    if (item.link) navigate(item.link);
  };
  const toggleSetting = (key) => {
    const s = { ...settings, [key]: !settings[key] }; setSettings(s); saveSettings(s);
    window.dispatchEvent(new CustomEvent("naomi-notif-settings"));
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => { setOpen(o => !o); setShowSettings(false); }} className="relative p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground" title="Naomi notifications">
        <Bell className="w-4 h-4" />
        {unread > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 bg-destructive text-white text-[9px] font-bold rounded-full flex items-center justify-center">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="absolute bottom-full right-0 mb-2 w-80 max-w-[90vw] bg-card border border-border rounded-xl shadow-2xl z-50 flex flex-col max-h-[70vh]">
          <div className="flex items-center justify-between px-3 py-2 border-b border-border">
            <p className="text-xs font-semibold flex items-center gap-1.5"><Bell className="w-3.5 h-3.5 text-primary" /> Naomi Notifications</p>
            <div className="flex items-center gap-0.5">
              <button onClick={() => setShowSettings(s => !s)} className={`p-1 rounded hover:bg-muted ${showSettings ? "text-primary" : "text-muted-foreground"}`} title="Manage"><Gear className="w-3.5 h-3.5" /></button>
              <button onClick={markAllRead} className="p-1 rounded hover:bg-muted text-muted-foreground" title="Mark all read"><CheckCheck className="w-3.5 h-3.5" /></button>
              <button onClick={() => setOpen(false)} className="p-1 rounded hover:bg-muted text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
            </div>
          </div>
          {showSettings ? (
            <div className="p-3 space-y-1">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-1">Show notifications for</p>
              {[["dueToday", "Due today (tasks & meetings)"], ["wins", "Won deals (this week)"], ["newContacts", "New contacts (24h)"], ["muteTips", "Mute proactive tips"]].map(([key, label]) => (
                <label key={key} className="flex items-center justify-between text-xs cursor-pointer py-1.5 hover:bg-muted px-1 rounded">
                  <span>{label}</span>
                  <input type="checkbox" checked={!!settings[key]} onChange={() => toggleSetting(key)} className="w-4 h-4" />
                </label>
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">You're all caught up ✨</div>
          ) : (
            <div className="overflow-y-auto flex-1">
              {items.map(item => {
                const Icon = item.icon;
                const isUnread = !read[item.id];
                return (
                  <button key={item.id} onClick={() => handleClick(item)} className={`w-full flex items-start gap-2 px-3 py-2 text-left hover:bg-muted border-b border-border/40 ${isUnread ? "bg-primary/5" : ""}`}>
                    <Icon className={`w-3.5 h-3.5 flex-shrink-0 mt-0.5 ${isUnread ? "text-primary" : "text-muted-foreground"}`} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs leading-tight ${isUnread ? "font-medium" : "text-muted-foreground"}`}>{item.text}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">{new Date(item.ts).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}</p>
                    </div>
                    {isUnread && <span className="w-1.5 h-1.5 bg-primary rounded-full flex-shrink-0 mt-1.5" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}