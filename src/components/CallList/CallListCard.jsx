import { useState } from "react";
import { Eye, Trash2, BarChart3, ChevronDown, ChevronRight, Play, Clock, Calendar, CheckCircle2, Pencil, RotateCcw } from "lucide-react";

import { ROUND_BLOCKS } from "@/lib/callListRounds";

const fmt = (s) => `${Math.floor(s / 60)}m ${s % 60}s`;
const fmtDate = (d) => d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
const fmtDateTime = (d) => d ? new Date(d).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export default function CallListCard({ list, sessions, activeSession, onListSelect, onListDelete, onViewStats, onEdit }) {
  const [showSessions, setShowSessions] = useState(false);
  const totalContacts = list.contact_ids?.length || list.total_contacts || 0;
  // The list record is stamped on every advance and outlives sessions, so it
  // can hold more progress than the session log does.
  const totalCalls = Math.max((sessions || []).reduce((a, s) => a + (s.session_log?.length || 0), 0), list.contacts_called || 0);
  const totalTime = (sessions || []).reduce((a, s) => a + (s.total_seconds || 0), 0);
  const completionCount = list.completion_count || 0;
  const isTrashed = list.is_trashed;
  const isActive = !!activeSession; // genuinely active = newest session in progress
  const isFinished = !isTrashed && !isActive && sessions && sessions.some(s => s.completed_at);
  const sessTotal = activeSession?.contacts_total || totalContacts;
  // Use current_index for position display — it's where the user actually is in
  // the list, not how many unique calls were made. contacts_called can diverge
  // when contacts are skipped or revisited, causing the card to show a different
  // number than the session's actual position.
  // Whichever was written last wins — a stale session must never make a
  // half-worked list look like it's back at the start.
  const listAt = new Date(list.last_active_date || list.updated_date || 0).getTime();
  const sessAt = new Date(activeSession?.updated_date || activeSession?.started_at || 0).getTime();
  const useList = listAt > sessAt;
  const sessPosition = useList ? (list.current_index || 0) : (activeSession?.current_index || 0);
  const sessCalled = useList ? (list.contacts_called || 0) : (activeSession?.contacts_called || activeSession?.session_log?.length || 0);
  const progress = isActive && sessTotal > 0 ? Math.min((sessPosition / sessTotal) * 100, 100) : isFinished ? 100 : 0;

  return (
    <div className={`bg-card rounded-xl border p-4 space-y-3 transition-colors ${isTrashed ? "border-red-200 dark:border-red-900 opacity-75" : isFinished ? "border-green-200 dark:border-green-900" : "border-border hover:border-primary/40"}`}>
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-sm truncate">{list.name}</h3>
          <div className="flex flex-wrap gap-2 mt-0.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-0.5"><Calendar className="w-3 h-3" /> {fmtDate(list.created_date)}</span>
            <span className="flex items-center gap-0.5"><Clock className="w-3 h-3" /> {fmtDate(list.last_active_date || list.updated_date)}</span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {totalContacts} contacts · {totalCalls} calls · {fmt(totalTime)}
          </p>
        </div>
        <div className="flex gap-1 flex-shrink-0">
          <button onClick={() => onEdit?.(list)} className="p-1 text-muted-foreground hover:text-primary" title="Edit list & contacts"><Pencil className="w-4 h-4" /></button>
          <button onClick={() => onViewStats?.(list)} className="p-1 text-muted-foreground hover:text-primary" title="View Stats"><BarChart3 className="w-4 h-4" /></button>
          {!isTrashed && <button onClick={() => onListDelete?.(list)} className="p-1 text-muted-foreground hover:text-destructive" title="Trash"><Trash2 className="w-4 h-4" /></button>}
        </div>
      </div>

      {/* Status badges */}
      <div className="flex flex-wrap gap-1.5">
        {isTrashed ? (
          <span className="text-xs px-2 py-0.5 bg-red-100 text-red-700 rounded-full font-medium flex items-center gap-1"><Trash2 className="w-3 h-3" /> Trashed</span>
        ) : isFinished ? (
          <span className="text-xs px-2 py-0.5 bg-green-100 text-green-700 rounded-full font-medium flex items-center gap-1"><CheckCircle2 className="w-3 h-3" /> Completed {completionCount}x</span>
        ) : isActive ? (
          <span className="text-xs px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full font-medium flex items-center gap-1"><Clock className="w-3 h-3" /> In Progress {sessPosition}/{sessTotal}</span>
        ) : (
          <span className="text-xs px-2 py-0.5 bg-muted text-muted-foreground rounded-full font-medium">Not started</span>
        )}
        {!isTrashed && list.next_round_block && ROUND_BLOCKS[list.next_round_block] && (
          <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full font-medium flex items-center gap-1"><Calendar className="w-3 h-3" /> Round {completionCount + 1}/3: {fmtDate(list.next_round_at)} · {ROUND_BLOCKS[list.next_round_block].label}</span>
        )}
        {isTrashed && list.trashed_stage && (
          <span className="text-xs px-2 py-0.5 bg-red-50 text-red-600 rounded-full">{list.trashed_stage}</span>
        )}
      </div>

      {/* Progress bar */}
      {totalContacts > 0 && !isTrashed && (
        <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${isFinished ? "bg-green-500" : "bg-primary"}`} style={{ width: `${progress}%` }} />
        </div>
      )}

      {/* Actions */}
      <div className="grid grid-cols-2 gap-1.5">
        {!isTrashed && !isFinished && (
          <button onClick={() => onListSelect?.(list)} className="px-2 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 flex items-center justify-center gap-1">
            {isActive ? <><Play className="w-3 h-3" /> Resume</> : <><Eye className="w-3 h-3" /> Start</>}
          </button>
        )}
        {!isTrashed && isFinished && (
          <button onClick={() => onListSelect?.(list)} className="px-2 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted flex items-center justify-center gap-1">
            <RotateCcw className="w-3 h-3" /> Run Again
          </button>
        )}
        {isTrashed && (
          <button onClick={() => onViewStats?.(list)} className="px-2 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted flex items-center justify-center gap-1">
            <Eye className="w-3 h-3" /> View Data
          </button>
        )}
        <button onClick={() => onViewStats?.(list)} className="px-2 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted flex items-center justify-center gap-1">
          <BarChart3 className="w-3 h-3" /> Stats
        </button>
        <button onClick={() => setShowSessions(s => !s)} className="px-2 py-1.5 border border-border rounded-lg text-xs font-medium hover:bg-muted flex items-center justify-center gap-1">
          {showSessions ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />} Sessions ({sessions?.length || 0})
        </button>
      </div>

      {/* Sessions list */}
      {showSessions && (
        <div className="space-y-1.5 pt-1 border-t border-border">
          {(!sessions || sessions.length === 0) ? (
            <p className="text-xs text-muted-foreground italic py-1">No sessions yet.</p>
          ) : sessions.map((s, i) => (
            <div key={s.id || i} className="flex items-center justify-between gap-2 bg-muted/30 rounded-lg p-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-medium">Run #{s.completion_number || (i + 1)}</span>
                  {s.is_active !== false && !s.completed_at ? (
                    <span className="text-[10px] px-1 py-0.5 bg-amber-100 text-amber-700 rounded">In Progress</span>
                  ) : (
                    <span className="text-[10px] px-1 py-0.5 bg-green-100 text-green-700 rounded">Done</span>
                  )}
                </div>
                <p className="text-[10px] text-muted-foreground">{s.contacts_called || 0}/{s.contacts_total || 0} called · {fmt(s.total_seconds || 0)}</p>
                <p className="text-[10px] text-muted-foreground">{s.completed_at ? fmtDateTime(s.completed_at) : s.started_at ? `Started ${fmtDateTime(s.started_at)}` : '—'}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}