import { Clock, Play, FileText } from "lucide-react";

export default function PendingSessions({ sessions, onViewReport, onResume }) {
  if (!sessions || sessions.length === 0) return null;
  return (
    <div className="bg-card rounded-xl border border-amber-200 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Clock className="w-4 h-4 text-amber-600" />
        <h3 className="text-sm font-syne font-bold">Pending Sessions</h3>
        <span className="text-xs text-muted-foreground">Unfinished call lists you can resume</span>
      </div>
      <div className="space-y-2">
        {sessions.map(s => (
          <div key={s.id} className="flex items-center justify-between gap-2 bg-muted/30 rounded-lg p-2.5 border border-border">
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{s.list_name || "Call List"}</p>
              <p className="text-xs text-muted-foreground">
                {s.contacts_called || 0}/{s.contacts_total || 0} called · {s.completed_at ? new Date(s.completed_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ""}
              </p>
            </div>
            <div className="flex gap-1.5 flex-shrink-0">
              <button onClick={() => onViewReport(s)} className="px-2.5 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted flex items-center gap-1"><FileText className="w-3.5 h-3.5" /> Report</button>
              <button onClick={() => onResume(s)} className="px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex items-center gap-1"><Play className="w-3.5 h-3.5" /> Resume</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}