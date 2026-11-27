import { useState, useMemo } from "react";
import {
  X, Settings, Phone, Voicemail, MessageSquare, PhoneCall, Calendar, Mail,
  Plus, Minus, Filter, Tag, Zap, CheckSquare, FileText, Clock, Ban, Trophy
} from "lucide-react";

const COUNT_FIELDS = [
  { key: "call_count", label: "Calls Made", icon: Phone, color: "text-primary", logType: "call" },
  { key: "left_vm_count", label: "Voicemails", icon: Voicemail, color: "text-slate-600", logType: "left_vm" },
  { key: "left_message_count", label: "Messages Left", icon: MessageSquare, color: "text-teal-600", logType: "left_message" },
  { key: "spoken_to_count", label: "Times Spoken To", icon: PhoneCall, color: "text-emerald-600", logType: null },
  { key: "meetings_count", label: "Meetings", icon: Calendar, color: "text-green-600", logType: "meeting" },
  { key: "emails_count", label: "Emails Sent", icon: Mail, color: "text-blue-600", logType: "email" },
];

const TYPE_CONFIG = {
  call: { icon: Phone, color: "text-primary", label: "Call" },
  meeting: { icon: Calendar, color: "text-green-600", label: "Meeting" },
  email: { icon: Mail, color: "text-blue-600", label: "Email" },
  left_vm: { icon: Voicemail, color: "text-slate-600", label: "Left VM" },
  left_message: { icon: MessageSquare, color: "text-teal-600", label: "Left Message" },
  call_back: { icon: Clock, color: "text-amber-600", label: "Follow-Up" },
  sequence: { icon: Zap, color: "text-pink-600", label: "Sequence" },
  tag: { icon: Tag, color: "text-muted-foreground", label: "Tag" },
  tag_removed: { icon: Tag, color: "text-red-600", label: "Tag Removed" },
  note: { icon: FileText, color: "text-muted-foreground", label: "Note" },
  phase: { icon: CheckSquare, color: "text-indigo-600", label: "Phase" },
  priority: { icon: Tag, color: "text-orange-600", label: "Priority" },
  won: { icon: Trophy, color: "text-yellow-600", label: "Won" },
  lost: { icon: Ban, color: "text-red-600", label: "Lost" },
  todo: { icon: CheckSquare, color: "text-purple-600", label: "To-Do" },
};

const STATUS_TAGS = ["Not Interested", "Not a Good Fit", "Bad #", "Comm Error"];

export default function ContactSettingsModal({ contact, onUpdate, onClose }) {
  const [tab, setTab] = useState("counts");
  const [filter, setFilter] = useState("all");

  const history = useMemo(() => {
    const items = [];
    (contact.activity_log || []).forEach((e, i) => items.push({ ...e, _key: `log-${i}`, _source: "log" }));
    (contact.call_history || []).forEach((e, i) => items.push({ ...e, type: "call", note: e.note || "Call logged", _key: `ch-${i}`, _source: "ch" }));
    return items.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  }, [contact.activity_log, contact.call_history]);

  const filteredHistory = filter === "all" ? history : history.filter(e => e.type === filter);
  const availableTypes = [...new Set(history.map(e => e.type))].sort();
  const fmtTs = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const adjustCount = (key, delta) => {
    const current = contact[key] || 0;
    const newVal = Math.max(0, current + delta);
    onUpdate({ [key]: newVal });
  };
  const setCount = (key, val) => {
    const num = Math.max(0, parseInt(val) || 0);
    onUpdate({ [key]: num });
  };

  const getCountHistory = (logType) => {
    if (!logType) return [];
    return history.filter(e => e.type === logType && !e.removed).slice(0, 5);
  };

  const toggleTag = (tag) => {
    const tags = contact.tags || [];
    if (tags.includes(tag)) onUpdate({ tags: tags.filter(t => t !== tag) });
    else onUpdate({ tags: [...tags, tag] });
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2"><Settings className="w-5 h-5" /> Contact Settings</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="px-5 py-2 border-b border-border bg-muted/30">
          <p className="text-sm font-medium">{contact.name}</p>
          <p className="text-xs text-muted-foreground">Edits apply to this contact across all card types (Contact, Pipeline, Call List, Account)</p>
        </div>

        <div className="flex gap-1 bg-muted rounded-xl p-1 mx-5 mt-3">
          <button onClick={() => setTab("counts")} className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-medium ${tab === "counts" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Counts & Tags</button>
          <button onClick={() => setTab("history")} className={`flex-1 px-3 py-1.5 rounded-lg text-xs font-medium ${tab === "history" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Activity History</button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {tab === "counts" && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">Manually adjust activity counts. These are normally incremented by action buttons but can be corrected here if a mistake was made.</p>
              {COUNT_FIELDS.map(({ key, label, icon: Icon, color, logType }) => {
                const countHistory = getCountHistory(logType);
                return (
                  <div key={key} className="border border-border rounded-xl p-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Icon className={`w-4 h-4 ${color}`} />
                        <span className="text-sm font-medium">{label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => adjustCount(key, -1)} className="w-7 h-7 rounded-lg border border-border flex items-center justify-center hover:bg-muted"><Minus className="w-3.5 h-3.5" /></button>
                        <input type="number" min="0" value={contact[key] || 0} onChange={e => setCount(key, e.target.value)} className="w-16 text-center px-2 py-1 bg-background border border-border rounded-lg text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20" />
                        <button onClick={() => adjustCount(key, 1)} className="w-7 h-7 rounded-lg border border-border flex items-center justify-center hover:bg-muted"><Plus className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                    {countHistory.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-border/50 space-y-1">
                        {countHistory.map((h, i) => (
                          <div key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Clock className="w-3 h-3 flex-shrink-0" />
                            <span className="truncate">{h.note}</span>
                            <span className="ml-auto flex-shrink-0">{fmtTs(h.timestamp)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {logType === null && (
                      <p className="text-xs text-muted-foreground/60 mt-1 italic">Tracked via call sessions — no individual history available</p>
                    )}
                  </div>
                );
              })}

              <div className="border border-border rounded-xl p-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Status Tags</p>
                <div className="flex flex-wrap gap-1.5">
                  {STATUS_TAGS.map(tag => {
                    const has = (contact.tags || []).includes(tag);
                    const tagHistory = history.filter(e => (e.type === "tag" || e.type === "tag_removed") && e.note?.includes(tag));
                    return (
                      <button key={tag} onClick={() => toggleTag(tag)} className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${has ? "bg-red-100 text-red-700 border-red-300" : "border-border text-muted-foreground hover:bg-muted"}`}>
                        {tag}
                        {tagHistory.length > 0 && <span className="ml-1 text-[10px] opacity-70">({tagHistory.length}x)</span>}
                      </button>
                    );
                  })}
                </div>
                {STATUS_TAGS.some(tag => (contact.tags || []).includes(tag)) && (
                  <div className="mt-2 pt-2 border-t border-border/50 space-y-1">
                    {STATUS_TAGS.filter(tag => (contact.tags || []).includes(tag)).map(tag => {
                      const last = history.find(e => e.type === "tag" && e.note?.includes(tag));
                      return last ? (
                        <div key={tag} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Clock className="w-3 h-3" /> Added {fmtTs(last.timestamp)}
                        </div>
                      ) : null;
                    })}
                  </div>
                )}
              </div>

              <div className="border border-border rounded-xl p-3">
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Active Sequences</p>
                {(contact.tags || []).filter(t => t.startsWith("sequence:")).length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">No active sequences</p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {(contact.tags || []).filter(t => t.startsWith("sequence:")).map(s => {
                      const seqName = s.replace("sequence:", "");
                      const lastEnroll = history.find(e => e.type === "sequence" && e.note?.includes(seqName));
                      return (
                        <span key={s} className="text-xs px-2 py-0.5 bg-pink-100 text-pink-700 rounded-full flex items-center gap-1">
                          <Zap className="w-3 h-3" /> {seqName}
                          {lastEnroll && <span className="text-[10px] opacity-70">· {fmtTs(lastEnroll.timestamp)}</span>}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "history" && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                <select value={filter} onChange={e => setFilter(e.target.value)} className="px-2 py-1 bg-background border border-border rounded-lg text-xs focus:outline-none">
                  <option value="all">All Types</option>
                  {availableTypes.map(t => {
                    const cfg = TYPE_CONFIG[t] || { label: t };
                    return <option key={t} value={t}>{cfg.label || t}</option>;
                  })}
                </select>
                <span className="text-xs text-muted-foreground ml-auto">{filteredHistory.length} entries</span>
              </div>
              <div className="space-y-1.5 max-h-[50vh] overflow-y-auto">
                {filteredHistory.length === 0 ? (
                  <p className="text-center text-muted-foreground text-sm py-8">No history found</p>
                ) : filteredHistory.map((entry) => {
                  const cfg = TYPE_CONFIG[entry.type] || { icon: FileText, color: "text-muted-foreground", label: entry.type };
                  const Ic = cfg.icon;
                  return (
                    <div key={entry._key} className={`flex items-start gap-2 text-xs p-2 rounded-lg border ${entry.removed ? "bg-muted/20 opacity-60" : "bg-muted/30"} border-border/50`}>
                      <Ic className={`w-3.5 h-3.5 ${cfg.color} flex-shrink-0 mt-0.5`} />
                      <div className="flex-1 min-w-0">
                        <p className={`text-foreground ${entry.removed ? "line-through" : ""}`}>{entry.note}</p>
                        <p className="text-muted-foreground">{cfg.label} · {fmtTs(entry.timestamp)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}