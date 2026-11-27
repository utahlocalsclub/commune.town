import { useState } from "react";
import {
  FileText, Send, Calendar, Mail, Phone, Clock, Voicemail, MessageSquare,
  ListTodo, Zap, Tag, CheckSquare, Trophy, Ban
} from "lucide-react";

const ACTIVITY_CONFIG = {
  meeting: { icon: Calendar, color: "text-green-600", label: "Meeting" },
  email: { icon: Mail, color: "text-blue-600", label: "Email" },
  todo: { icon: ListTodo, color: "text-purple-600", label: "To-Do" },
  call_back: { icon: Clock, color: "text-amber-600", label: "Call Back" },
  sequence: { icon: Zap, color: "text-pink-600", label: "Sequence" },
  left_vm: { icon: Voicemail, color: "text-slate-600", label: "Left VM" },
  left_message: { icon: MessageSquare, color: "text-teal-600", label: "Left Message" },
  call: { icon: Phone, color: "text-primary", label: "Call" },
  phase: { icon: CheckSquare, color: "text-indigo-600", label: "Phase" },
  tag: { icon: Tag, color: "text-muted-foreground", label: "Tag" },
  won: { icon: Trophy, color: "text-yellow-600", label: "Won" },
  lost: { icon: Ban, color: "text-red-600", label: "Lost" },
  note: { icon: FileText, color: "text-muted-foreground", label: "Note" },
};

export default function OpportunityNotesCard({ opp, onUpdate, onAddActivity }) {
  const [noteInput, setNoteInput] = useState("");

  const addNote = () => {
    if (!noteInput.trim()) return;
    onAddActivity({ type: "note", note: noteInput.trim() });
    setNoteInput("");
  };

  return (
    <div className="border border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/40 dark:bg-indigo-950/10 rounded-xl p-3 space-y-3">
      <h3 className="text-xs font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-wide flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Opportunity Notes & Activity</h3>
      <textarea value={opp?.notes || ""} onChange={e => onUpdate({ notes: e.target.value })} rows={3} placeholder="Notes specific to this opportunity (kept separate from the contact card)..." className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none" />
      <div className="flex gap-1">
        <input value={noteInput} onChange={e => setNoteInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && e.ctrlKey) addNote(); }} placeholder="Log activity for this opportunity... (Ctrl+Enter)" className="flex-1 px-2 py-1 bg-background border border-border rounded-lg text-xs focus:outline-none" />
        <button onClick={addNote} disabled={!noteInput.trim()} className="px-3 py-1 bg-primary text-white rounded-lg text-xs font-medium disabled:opacity-50 flex items-center gap-1"><Send className="w-3 h-3" /> Log</button>
      </div>
      <div className="space-y-1.5 max-h-48 overflow-y-auto">
        {(!opp?.activity_log || opp.activity_log.length === 0) ? (
          <p className="text-xs text-muted-foreground italic">No activity recorded for this opportunity yet.</p>
        ) : (
          [...opp.activity_log].reverse().map((entry, i) => {
            const cfg = ACTIVITY_CONFIG[entry.type] || { icon: FileText, color: "text-muted-foreground", label: entry.type };
            const Ic = cfg.icon;
            return (
              <div key={i} className="flex items-start gap-2 text-xs bg-muted/30 p-2 rounded-lg border border-border/50">
                <Ic className={`w-3.5 h-3.5 ${cfg.color} flex-shrink-0 mt-0.5`} />
                <div className="flex-1 min-w-0">
                  <p className="text-foreground">{entry.note}</p>
                  <p className="text-muted-foreground text-xs mt-0.5">{cfg.label} · {new Date(entry.timestamp).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}