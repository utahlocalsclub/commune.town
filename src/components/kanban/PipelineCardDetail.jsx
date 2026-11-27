import { useState, useEffect } from "react";
import { X, Phone, Mail, Building2, User, Calendar, Clock, ListTodo, CheckCircle2, Pencil, ExternalLink, Plus, Columns } from "lucide-react";

const TYPE_META = {
  meeting: { label: "Meeting", icon: Calendar },
  call: { label: "Call", icon: Phone },
  email: { label: "Email", icon: Mail },
  task: { label: "Tasks", icon: ListTodo },
};

function getActivityDate(a) {
  if (!a) return null;
  // Meetings store date (date-only) + a separate time field — combine into a local
  // datetime so the day isn't shifted by UTC parsing and the time is shown.
  if (a._type === "meeting") return a.time ? `${a.date}T${a.time}` : (a.date ? `${a.date}T00:00:00` : null);
  if (a._type === "followup") return a.followup_date;
  return a.due_date;
}

function getDateStatus(dateStr, status) {
  if (status === "completed") return "completed";
  if (status === "cancelled") return "cancelled";
  if (!dateStr) return "nodate";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d = new Date(dateStr);
  const ad = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  if (ad < today) return "overdue";
  if (ad.getTime() === today.getTime()) return "today";
  return "future";
}

const STATUS_COLORS = {
  future: { bg: "bg-green-100 dark:bg-green-900/30", text: "text-green-600" },
  today: { bg: "bg-yellow-100 dark:bg-yellow-900/30", text: "text-yellow-600" },
  overdue: { bg: "bg-red-100 dark:bg-red-900/30", text: "text-red-600" },
  completed: { bg: "bg-muted", text: "text-muted-foreground" },
  nodate: { bg: "bg-muted/50", text: "text-muted-foreground" },
};

export default function PipelineCardDetail({ card, columns, onClose, onStageChange, onActivityComplete, onActivityEdit, onNavigateFull, onNavigatePipeline, onAddActivity, onUpdateNotes }) {
  const [notesDraft, setNotesDraft] = useState("");
  const activities = (card._activities || []).slice().sort((a, b) => {
    const da = getActivityDate(a) || "";
    const db = getActivityDate(b) || "";
    return da.localeCompare(db);
  });

  const contactInfo = card._contact;
  const oppNotes = card._opp?.notes || "";

  useEffect(() => {
    setNotesDraft(oppNotes);
  }, [oppNotes]);

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
              {contactInfo?.photo_url ? <img src={contactInfo.photo_url} className="w-full h-full object-cover" /> : contactInfo?.is_company ? <Building2 className="w-5 h-5 text-primary" /> : <User className="w-5 h-5 text-primary" />}
            </div>
            <div>
              <h2 className="font-syne font-bold text-lg">{contactInfo?.name || card.title}</h2>
              {card._relatedName && <p className="text-xs text-muted-foreground">{card._relatedName}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {contactInfo?.id && (
              <>
                <button onClick={() => onNavigateFull?.(contactInfo.id)} className="flex items-center gap-1 px-3 py-1.5 text-xs border border-border rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground">
                  <ExternalLink className="w-3 h-3" /> Full Contact
                </button>
                <button onClick={() => onNavigatePipeline?.(contactInfo.id)} className="flex items-center gap-1 px-3 py-1.5 text-xs bg-primary/10 text-primary border border-primary/20 rounded-lg hover:bg-primary/20">
                  <Columns className="w-3 h-3" /> Pipeline Contact
                </button>
              </>
            )}
            <button onClick={onClose} className="p-1.5 text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {(contactInfo?.phone || contactInfo?.email) && (
            <div className="flex flex-wrap gap-2">
              {contactInfo?.phone && (
                <a href={`tel:${contactInfo.phone}`} className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 bg-muted rounded-lg hover:bg-muted/80">
                  <Phone className="w-3.5 h-3.5 text-primary" /> {contactInfo.phone}
                </a>
              )}
              {contactInfo?.email && (
                <a href={`mailto:${contactInfo.email}`} className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 bg-muted rounded-lg hover:bg-muted/80">
                  <Mail className="w-3.5 h-3.5 text-primary" /> {contactInfo.email}
                </a>
              )}
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Pipeline Stage</label>
            <div className="flex flex-wrap gap-1.5">
              {columns.map(col => (
                <button key={col} onClick={() => onStageChange?.(card.id, col)} className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${card._stage === col ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>{col}</button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Activities Timeline</h3>
              {onAddActivity && (
                <button onClick={() => onAddActivity(card)} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 font-medium"><Plus className="w-3 h-3" /> Add</button>
              )}
            </div>
            {activities.length === 0 ? (
              <p className="text-xs text-muted-foreground italic py-4 text-center bg-muted/30 rounded-lg">No activities yet.</p>
            ) : (
              <div className="space-y-1.5">
                {activities.map((act, i) => {
                  const meta = TYPE_META[act._type] || TYPE_META.task;
                  const Icon = meta.icon;
                  const date = getActivityDate(act);
                  const dateStr = date ? new Date(date).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "No date";
                  const status = getDateStatus(date, act.status);
                  const sc = STATUS_COLORS[status] || STATUS_COLORS.nodate;
                  const title = act.title || act.subject || act.name || meta.label;
                  const isCompleted = act.status === "completed";

                  return (
                    <div key={i} className={`flex items-center gap-2 p-2 rounded-lg border border-border hover:bg-muted/50 cursor-pointer ${isCompleted ? "opacity-60" : ""}`} onClick={() => onActivityEdit?.(act)}>
                      <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${sc.bg}`}><Icon className={`w-3.5 h-3.5 ${sc.text}`} /></div>
                      <div className="flex-1 min-w-0"><p className="text-xs font-medium truncate">{title}</p><p className="text-[10px] text-muted-foreground">{meta.label} · {dateStr}</p></div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        {!isCompleted && <button onClick={(e) => { e.stopPropagation(); onActivityComplete?.(act, card); }} className="p-1 text-green-600 hover:bg-green-100 dark:hover:bg-green-900/30 rounded" title="Complete"><CheckCircle2 className="w-3.5 h-3.5" /></button>}
                        <button onClick={(e) => { e.stopPropagation(); onActivityEdit?.(act); }} className="p-1 text-muted-foreground hover:bg-muted rounded" title="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Pipeline Notes</h3>
            <textarea
              value={notesDraft}
              onChange={e => setNotesDraft(e.target.value)}
              onBlur={() => { if (onUpdateNotes && notesDraft !== oppNotes) onUpdateNotes(notesDraft); }}
              placeholder="Add notes for this pipeline opportunity..."
              className="w-full p-3 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-1 focus:ring-primary/30 resize-none"
              rows={4}
            />
          </div>

          {contactInfo?.notes && (
            <div>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-1.5">Contact Notes</h3>
              <div className="p-3 bg-muted/20 rounded-lg text-xs whitespace-pre-wrap opacity-70">{contactInfo.notes}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}