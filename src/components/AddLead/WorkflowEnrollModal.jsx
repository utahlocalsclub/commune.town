import { useState, useEffect, useRef } from "react";
import { X, Zap, Loader2, Play, CheckCircle2, AlertTriangle, Clock } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useWorkspace } from "@/lib/WorkspaceContext";

/**
 * Lists every saved workflow (Automation) for the active workspace and enrolls
 * a single contact into one. The first touch sends immediately; timed waits and
 * reply-detection run on the server via the scheduled Process Nurture Queue
 * workflow. A terminal result (reply received / sequence complete) is written as
 * an Activity on the contact and to its activity feed.
 */
export default function WorkflowEnrollModal({ contactId, onClose, onEnrolled }) {
  const { workspace, team } = useWorkspace();
  const teamId = workspace === "team" && team ? team.id : null;
  const [workflows, setWorkflows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(null);
  const [result, setResult] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const backdropDown = useRef(false);

  useEffect(() => {
    let active = true;
    base44.entities.Automation.list("-updated_date", 100).then((a) => {
      if (!active) return;
      const scope = (w) => (w.team_id || null) === (teamId || null);
      setWorkflows((a || []).filter(scope));
    }).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [teamId]);

  const enroll = async (w) => {
    setRunning(w.id); setResult(null); setConfirmId(null);
    try {
      const res = await base44.functions.invoke("enrollContact", { automation_id: w.id, contact_id: contactId });
      const data = res?.data || res;
      if (data?.error) { setResult({ error: data.error, conflict: data.enrollment }); return; }
      setResult({ name: w.name, status: data?.result?.status, nextStepAt: data?.result?.nextStepAt });
      onEnrolled?.(w.name);
    } catch (e) {
      setResult({ error: e?.message || String(e) });
    } finally { setRunning(null); }
  };

  const fmtNext = (iso) => iso ? new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : null;

  return (
    <div
      className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4"
      onMouseDown={(e) => { backdropDown.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (e.target === e.currentTarget && backdropDown.current) onClose(); backdropDown.current = false; }}
    >
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-base font-syne font-bold flex items-center gap-2"><Zap className="w-4 h-4 text-pink-600" /> Enroll in Workflow</h2>
          <button onClick={onClose}><X className="w-5 h-5 text-muted-foreground" /></button>
        </div>
        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {result ? (
            <div className="space-y-2">
              {result.error ? (
                <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/30 rounded-xl text-sm text-destructive">
                  <AlertTriangle className="w-4 h-4 mt-0.5" />
                  <div>
                    <p>{result.error}</p>
                    {result.conflict && <p className="text-xs mt-1 opacity-80">This contact is already actively enrolled in this workflow.</p>}
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2 p-3 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900 rounded-xl text-sm">
                  <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5" />
                  <div>
                    <p className="font-medium">Enrolled in "{result.name}".</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {result.status === "completed"
                        ? "Sequence finished — no further touches scheduled."
                        : result.status === "stopped"
                          ? "Stopped automatically (a reply was detected)."
                          : result.status === "failed"
                            ? "First touch could not send (check the email step has a template)."
                            : <>First touch sent. Next touch <span className="font-medium">{fmtNext(result.nextStepAt)}</span>.</>}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1"><Clock className="w-3 h-3" /> Waits + reply checks run automatically in the background.</p>
                  </div>
                </div>
              )}
              <button onClick={onClose} className="w-full px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90">Done</button>
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : workflows.length === 0 ? (
            <div className="text-center py-10 text-sm text-muted-foreground">
              No saved workflows yet. Create one on the <Link className="text-primary hover:underline" to="/automations">Workflows page</Link>.
            </div>
          ) : (
            workflows.map(w => (
              <div key={w.id} className="border border-border rounded-xl p-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{w.name}</p>
                    <p className="text-xs text-muted-foreground capitalize">{(w.steps || []).length} step(s) · {w.trigger.replace(/_/g, " ")} · {w.status}</p>
                  </div>
                  {confirmId === w.id ? (
                    <div className="flex items-center gap-1">
                      <button onClick={() => enroll(w)} disabled={running === w.id} className="px-2.5 py-1.5 bg-primary text-white rounded-lg text-xs font-medium disabled:opacity-50 flex items-center gap-1">
                        {running === w.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />} Confirm
                      </button>
                      <button onClick={() => setConfirmId(null)} className="px-2 py-1.5 border border-border rounded-lg text-xs">Cancel</button>
                    </div>
                  ) : (
                    <button onClick={() => setConfirmId(w.id)} className="px-2.5 py-1.5 bg-pink-600 text-white rounded-lg text-xs font-medium hover:bg-pink-700 flex items-center gap-1">
                      <Play className="w-3 h-3" /> Enroll
                    </button>
                  )}
                </div>
                {confirmId === w.id && (
                  <p className="text-[11px] text-amber-600 mt-1.5">Sends the first email now; later touches wait per the schedule and auto-stop if the contact replies.</p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function Link({ className, to, children }) {
  return <a href={to} className={className}>{children}</a>;
}