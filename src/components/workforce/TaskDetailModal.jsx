import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Check, XCircle, Clock, ArrowRight, Loader2, FileText, MessageSquare, Zap } from "lucide-react";

const STATUS_COLORS = {
  pending: "bg-slate-100 text-slate-700", in_progress: "bg-blue-100 text-blue-700",
  awaiting_approval: "bg-amber-100 text-amber-700", approved: "bg-emerald-100 text-emerald-700",
  rejected: "bg-red-100 text-red-700", completed: "bg-emerald-100 text-emerald-700",
  failed: "bg-red-100 text-red-700", escalated: "bg-orange-100 text-orange-700",
};

export default function TaskDetailModal({ task, agents, onClose, onUpdated }) {
  const [feedback, setFeedback] = useState("");
  const [result, setResult] = useState(task.result || "");
  const [updating, setUpdating] = useState(false);
  const [executing, setExecuting] = useState(false);
  const fromAgent = agents.find(a => a.builtin_id === task.requesting_agent_id);
  const toAgent = agents.find(a => a.builtin_id === task.assigned_agent_id);

  const addLog = (action, message, status) => {
    return [...(task.log || []), { timestamp: new Date().toISOString(), agent_id: null, agent_name: "User", action, message, status }];
  };

  const updateStatus = async (newStatus, extra = {}) => {
    setUpdating(true);
    try {
      const patch = {
        status: newStatus,
        log: addLog("status_change", `Status changed to ${newStatus}`, newStatus),
        ...extra,
      };
      await base44.entities.AITask.update(task.id, patch);
      onUpdated();
    } catch (err) { console.error(err); } finally { setUpdating(false); }
  };

  const handleApprove = async () => {
    setUpdating(true);
    try {
      await base44.entities.AITask.update(task.id, {
        status: "approved",
        approval_status: "approved",
        approved_by: "User",
        approved_at: new Date().toISOString(),
        feedback: feedback || null,
        log: addLog("approved", "Task approved by user", "approved"),
      });
      if (toAgent) {
        await base44.entities.CustomAgent.update(toAgent.id, { tasks_completed: (toAgent.tasks_completed || 0) + 1 });
      }
      onUpdated();
    } catch (err) { console.error(err); } finally { setUpdating(false); }
  };

  const handleReject = async () => {
    setUpdating(true);
    try {
      await base44.entities.AITask.update(task.id, {
        status: "rejected",
        approval_status: "rejected",
        feedback: feedback || "Rejected by user",
        log: addLog("rejected", `Task rejected: ${feedback || "No reason given"}`, "rejected"),
      });
      if (toAgent) {
        await base44.entities.CustomAgent.update(toAgent.id, { tasks_failed: (toAgent.tasks_failed || 0) + 1 });
      }
      onUpdated();
    } catch (err) { console.error(err); } finally { setUpdating(false); }
  };

  const handleExecute = async () => {
    setExecuting(true);
    try {
      const res = await base44.functions.invoke("executeAITask", { taskId: task.id });
      if (res.data?.success) {
        setResult(res.data.result || "");
        onUpdated();
      } else {
        alert(res.data?.error || "Execution failed");
      }
    } catch (err) {
      alert(err?.message || "Failed to execute task");
    } finally {
      setExecuting(false);
    }
  };

  const handleSaveResult = async () => {
    setUpdating(true);
    try {
      await base44.entities.AITask.update(task.id, {
        status: "awaiting_approval",
        result,
        log: addLog("result_submitted", "Result submitted for review", "awaiting_approval"),
      });
      onUpdated();
    } catch (err) { console.error(err); } finally { setUpdating(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-xl w-full border border-border max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <span className={`text-xs px-2 py-0.5 rounded-full font-bold uppercase ${STATUS_COLORS[task.status] || STATUS_COLORS.pending}`}>{task.status.replace(/_/g, " ")}</span>
            <h2 className="text-lg font-syne font-bold truncate">{task.title}</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          {/* Delegation chain */}
          <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg">
            <div className="flex-1 text-center">
              <p className="text-[10px] text-muted-foreground uppercase">From</p>
              <p className="text-sm font-medium">{fromAgent?.name || task.requesting_agent_name || "User"}</p>
            </div>
            <ArrowRight className="w-4 h-4 text-primary" />
            <div className="flex-1 text-center">
              <p className="text-[10px] text-muted-foreground uppercase">To</p>
              <p className="text-sm font-medium text-primary">{toAgent?.name || task.assigned_agent_name || "?"}</p>
            </div>
            <div className="flex-1 text-center">
              <p className="text-[10px] text-muted-foreground uppercase">Priority</p>
              <p className="text-sm font-medium capitalize">{task.priority}</p>
            </div>
          </div>

          {task.objective && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Objective</p>
              <p className="text-sm">{task.objective}</p>
            </div>
          )}

          {task.context && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Context</p>
              <p className="text-sm text-muted-foreground">{task.context}</p>
            </div>
          )}

          {task.required_output && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-1">Required Output</p>
              <p className="text-sm text-muted-foreground">{task.required_output}</p>
            </div>
          )}

          {task.deadline && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Clock className="w-3.5 h-3.5" /> Due: {new Date(task.deadline).toLocaleString()}
            </div>
          )}

          {/* Result / work area */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase mb-1 flex items-center gap-1"><FileText className="w-3 h-3" /> Result</label>
            <textarea value={result} onChange={e => setResult(e.target.value)} rows={4} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" placeholder="AI output or work product goes here..." />
          </div>

          {/* Feedback */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase mb-1 flex items-center gap-1"><MessageSquare className="w-3 h-3" /> Feedback</label>
            <input value={feedback} onChange={e => setFeedback(e.target.value)} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" placeholder="Approval notes or rejection reason..." />
          </div>

          {/* Log timeline */}
          {(task.log || []).length > 0 && (
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Activity Log</p>
              <div className="space-y-1.5 max-h-32 overflow-y-auto">
                {(task.log || []).slice().reverse().map((entry, i) => (
                  <div key={i} className="flex items-start gap-2 text-xs">
                    <span className="text-muted-foreground/60 w-16 flex-shrink-0">{new Date(entry.timestamp).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                    <span className="font-medium">{entry.agent_name || "System"}</span>
                    <span className="text-muted-foreground">{entry.message}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 p-5 border-t border-border bg-muted/30 flex-wrap">
          {task.status === "pending" && (
            <>
              <button onClick={handleExecute} disabled={executing || updating} className="flex items-center gap-1.5 px-3 py-2 bg-purple-600 text-white rounded-lg text-xs font-medium hover:bg-purple-700 disabled:opacity-50">
                {executing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />} Execute with AI
              </button>
              <button onClick={() => updateStatus("in_progress")} disabled={updating} className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700 disabled:opacity-50">
                {updating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null} Start Manually
              </button>
            </>
          )}
          {task.status === "in_progress" && (
            <>
              <button onClick={handleExecute} disabled={executing || updating} className="flex items-center gap-1.5 px-3 py-2 bg-purple-600 text-white rounded-lg text-xs font-medium hover:bg-purple-700 disabled:opacity-50">
                {executing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5" />} Execute with AI
              </button>
              <button onClick={handleSaveResult} disabled={updating} className="flex items-center gap-1.5 px-3 py-2 bg-amber-600 text-white rounded-lg text-xs font-medium hover:bg-amber-700 disabled:opacity-50">
                {updating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null} Submit for Review
              </button>
            </>
          )}
          {task.status === "awaiting_approval" && (
            <>
              <button onClick={handleApprove} disabled={updating} className="flex items-center gap-1.5 px-3 py-2 bg-emerald-600 text-white rounded-lg text-xs font-medium hover:bg-emerald-700 disabled:opacity-50">
                {updating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Approve
              </button>
              <button onClick={handleReject} disabled={updating} className="flex items-center gap-1.5 px-3 py-2 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 disabled:opacity-50">
                {updating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />} Reject
              </button>
            </>
          )}
          {(task.status === "approved" || task.status === "rejected" || task.status === "failed") && (
            <button onClick={() => updateStatus("completed")} disabled={updating} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
              <Check className="w-3.5 h-3.5" /> Mark Completed
            </button>
          )}
          {task.status === "pending" && (
            <button onClick={() => updateStatus("failed")} disabled={updating} className="flex items-center gap-1.5 px-3 py-2 text-destructive border border-destructive/30 rounded-lg text-xs font-medium hover:bg-destructive/10 disabled:opacity-50">
              Cancel Task
            </button>
          )}
          <button onClick={onClose} className="ml-auto px-4 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted">Close</button>
        </div>
      </div>
    </div>
  );
}