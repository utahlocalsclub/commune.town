import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Calendar, Mail, ListTodo, Clock, Zap, Voicemail, MessageSquare, Phone, Tag, FileText, Paperclip, Loader2, Activity, Pin, Send, Plus } from "lucide-react";
import MediaPlayer from "../MediaPlayer";

const iconConfig = {
  meeting: { icon: Calendar, color: "text-green-600", label: "Meeting" },
  email: { icon: Mail, color: "text-blue-600", label: "Email" },
  todo: { icon: ListTodo, color: "text-purple-600", label: "To-Do" },
  call_back: { icon: Clock, color: "text-amber-600", label: "Follow-Up" },
  sequence: { icon: Zap, color: "text-pink-600", label: "Sequence" },
  left_vm: { icon: Voicemail, color: "text-slate-600", label: "Left VM" },
  left_message: { icon: MessageSquare, color: "text-teal-600", label: "Left Message" },
  call: { icon: Phone, color: "text-primary", label: "Call" },
  pipeline: { icon: Tag, color: "text-primary", label: "Pipeline" },
  phase: { icon: Tag, color: "text-indigo-600", label: "Phase" },
  priority: { icon: Tag, color: "text-orange-600", label: "Priority" },
  tag: { icon: Tag, color: "text-muted-foreground", label: "Tag" },
  media: { icon: FileText, color: "text-cyan-600", label: "Media" },
  note: { icon: FileText, color: "text-muted-foreground", label: "Note" },
};

const NOTE_TYPES = ["note", "call_back"];

const toLocalInput = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
};

export default function NotesPanel({ contact, callSeconds, onUpdateContact, onCreateActivity }) {
  const [tab, setTab] = useState("all");
  const [newNote, setNewNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [mediaViewer, setMediaViewer] = useState(null);

  const handleAddNote = async () => {
    if (!newNote.trim()) return;
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      const log = [...(contact.activity_log || []), { type: "note", timestamp: now, note: newNote }];
      await onUpdateContact({ activity_log: log, last_activity: now });
      setNewNote("");
    } finally { setSubmitting(false); }
  };

  const handleMediaUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const now = new Date().toISOString();
      const media = [...(contact.media_files || []), { url: file_url, name: file.name, type: file.type, uploaded_at: now }];
      const log = [...(contact.activity_log || []), { type: "media", timestamp: now, note: `Uploaded: ${file.name}` }];
      await onUpdateContact({ media_files: media, activity_log: log, last_activity: now });
    } finally { setUploading(false); }
    e.target.value = "";
  };

  const pinned = [];
  if (contact.followup_date) pinned.push({ icon: Clock, color: "text-amber-600", label: "Follow-up", detail: new Date(contact.followup_date).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) });
  if ((contact.meetings_count || 0) > 0 && contact.pipeline_phase === "Meeting Set") pinned.push({ icon: Calendar, color: "text-green-600", label: "Meeting Set", detail: "Meeting scheduled" });

  const feed = (() => {
    const items = [];
    (contact.activity_log || []).forEach((e, i) => items.push({ ...e, _key: `log-${i}` }));
    (contact.call_history || []).forEach((e, i) => {
      // Only include call_history as "call" type — skip entries that duplicate activity_log notes
      const isNote = e.note && (contact.activity_log || []).some(al => al.note === e.note && al.timestamp === e.timestamp);
      if (!isNote) items.push({ ...e, type: "call", note: e.note || "Call logged", _key: `ch-${i}` });
    });
    return items.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
  })();

  const notesFeed = feed.filter(e => NOTE_TYPES.includes(e.type));
  const activitiesFeed = feed.filter(e => !NOTE_TYPES.includes(e.type));

  const fmtTs = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const renderEntry = (entry) => {
    const cfg = iconConfig[entry.type] || { icon: FileText, color: "text-muted-foreground", label: entry.type };
    const Ic = cfg.icon;
    return (
      <div key={entry._key} className={`flex items-start gap-2 text-xs bg-muted/30 p-2 rounded-lg border border-border/50 ${entry.removed ? "opacity-60" : ""}`}>
        <Ic className={`w-3.5 h-3.5 ${cfg.color} flex-shrink-0 mt-0.5`} />
        <div className="flex-1 min-w-0">
          <p className={`text-foreground break-words whitespace-pre-wrap ${entry.removed ? "line-through" : ""}`}>{entry.note}</p>
          <p className="text-muted-foreground text-xs mt-0.5">{cfg.label} · {fmtTs(entry.timestamp)}</p>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Create Activity button */}
      {onCreateActivity && (
        <button onClick={onCreateActivity} className="w-full px-3 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 flex items-center justify-center gap-1.5"><Plus className="w-4 h-4" /> Create Activity</button>
      )}

      {/* Add Note */}
      <div className="bg-card rounded-2xl p-4 border border-border space-y-3">
        <h3 className="text-sm font-syne font-bold">Notes</h3>
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Add Note</label>
          <label className="flex items-center gap-1 text-xs text-primary cursor-pointer hover:text-primary/80 font-medium">
            {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Paperclip className="w-3.5 h-3.5" />} Attach
            <input type="file" onChange={handleMediaUpload} disabled={uploading} className="hidden" />
          </label>
        </div>
        <textarea value={newNote} onChange={e => setNewNote(e.target.value)} placeholder="What happened on this call..." rows={3} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none" />
        <button onClick={handleAddNote} disabled={submitting || !newNote.trim()} className="w-full px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-1"><Send className="w-3.5 h-3.5" /> Add Note</button>
        {contact.media_files?.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-1">
            {contact.media_files.map((m, i) => (
              <button key={i} onClick={() => setMediaViewer(i)} className="hover:opacity-80">
                {m.type?.startsWith("image") ? <img src={m.url} alt={m.name} className="w-14 h-14 object-cover rounded-lg border border-border" /> : m.type?.startsWith("video") ? <video src={m.url} className="w-14 h-14 object-cover rounded-lg border border-border" /> : <div className="w-14 h-14 rounded-lg border border-border bg-muted flex items-center justify-center text-xs text-muted-foreground p-1 text-center">{m.name}</div>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-muted rounded-xl p-1">
        <button onClick={() => setTab("all")} className={`flex-1 px-3 py-1.5 rounded-lg text-sm font-medium ${tab === "all" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>All</button>
        <button onClick={() => setTab("notes")} className={`flex-1 px-3 py-1.5 rounded-lg text-sm font-medium ${tab === "notes" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Notes</button>
        <button onClick={() => setTab("activities")} className={`flex-1 px-3 py-1.5 rounded-lg text-sm font-medium ${tab === "activities" ? "bg-card shadow-sm text-foreground" : "text-muted-foreground"}`}>Activities</button>
      </div>

      {/* Pinned in-progress (always visible) */}
      {pinned.length > 0 && (
        <div className="bg-card rounded-2xl p-4 border border-primary/30 space-y-2">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1"><Pin className="w-3 h-3 text-primary" /> In Progress</p>
          {pinned.map((p, i) => { const Ic = p.icon; return (
            <div key={i} className="flex items-start gap-2 bg-primary/5 border border-primary/20 rounded-lg p-2">
              <Ic className={`w-3.5 h-3.5 ${p.color} flex-shrink-0 mt-0.5`} />
              <div><p className="text-xs font-medium">{p.label}</p><p className="text-xs text-muted-foreground">{p.detail}</p></div>
            </div>
          ); })}
        </div>
      )}

      {mediaViewer !== null && contact.media_files?.length > 0 && (
        <MediaPlayer
          files={contact.media_files}
          initialIndex={mediaViewer}
          onClose={() => setMediaViewer(null)}
          onUpdateFile={async (idx, updatedFile) => {
            const media = [...(contact.media_files || [])];
            media[idx] = updatedFile;
            await onUpdateContact({ media_files: media });
          }}
          contextLabel={`${contact.name} media`}
        />
      )}

      {/* Feed content */}
      <div className="bg-card rounded-2xl p-4 border border-border">
        {tab === "all" ? (
          <div className="space-y-2 max-h-[500px] overflow-y-auto">
            {feed.length === 0 ? <p className="text-xs text-muted-foreground italic">No activity yet.</p> : feed.map(renderEntry)}
          </div>
        ) : tab === "notes" ? (
          <div className="space-y-2 max-h-[400px] overflow-y-auto">
            {notesFeed.length === 0 ? <p className="text-xs text-muted-foreground italic">No notes yet.</p> : notesFeed.map(renderEntry)}
          </div>
        ) : (
          <>
            <h3 className="text-sm font-syne font-bold flex items-center gap-2 mb-3"><Activity className="w-4 h-4" /> Activities</h3>
            <div className="space-y-2 max-h-[500px] overflow-y-auto">
              {activitiesFeed.length === 0 ? <p className="text-xs text-muted-foreground italic">No activities yet.</p> : activitiesFeed.map(renderEntry)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}