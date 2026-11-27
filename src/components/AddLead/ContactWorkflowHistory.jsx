import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Zap, ChevronDown, CheckCircle2, XCircle, Clock, Loader2 } from "lucide-react";

const STATUS_STYLES = {
  active: { icon: Loader2, color: "text-blue-600", bg: "bg-blue-50 dark:bg-blue-950/30", label: "Active", spin: true },
  paused: { icon: Clock, color: "text-amber-600", bg: "bg-amber-50 dark:bg-amber-950/30", label: "Paused" },
  completed: { icon: CheckCircle2, color: "text-green-600", bg: "bg-green-50 dark:bg-green-950/30", label: "Completed" },
  stopped: { icon: XCircle, color: "text-red-500", bg: "bg-red-50 dark:bg-red-950/30", label: "Stopped" },
  failed: { icon: XCircle, color: "text-red-500", bg: "bg-red-50 dark:bg-red-950/30", label: "Failed" },
};

export default function ContactWorkflowHistory({ contactId }) {
  const navigate = useNavigate();
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!contactId) { setLoading(false); return; }
    let active = true;
    base44.entities.WorkflowEnrollment.filter({ contact_id: contactId })
      .then(data => { if (active) { setEnrollments(data || []); setLoading(false); } })
      .catch(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [contactId]);

  if (loading) return null;
  if (!enrollments.length) return null;

  const sorted = [...enrollments].sort((a, b) => new Date(b.started_at || b.created_date || 0) - new Date(a.started_at || a.created_date || 0));

  return (
    <div className="border border-border rounded-xl p-3">
      <button onClick={() => setExpanded(e => !e)} className="flex items-center justify-between w-full">
        <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-primary" />
          Workflow History ({enrollments.length})
        </h3>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${expanded ? "rotate-180" : ""}`} />
      </button>
      {expanded && (
        <div className="mt-2 space-y-1.5">
          {sorted.map(en => {
            const st = STATUS_STYLES[en.status] || STATUS_STYLES.active;
            const Icon = st.icon;
            return (
              <button key={en.id} onClick={() => navigate("/automations")} className="w-full flex items-center gap-2 p-2 rounded-lg bg-muted/30 hover:bg-muted transition-colors text-left">
                <div className={`w-6 h-6 rounded-lg flex items-center justify-center flex-shrink-0 ${st.bg}`}>
                  <Icon className={`w-3 h-3 ${st.color} ${st.spin ? "animate-spin" : ""}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate">{en.automation_name || "Workflow"}</p>
                  <p className="text-[10px] text-muted-foreground">
                    {st.label} · {en.started_at ? `Started ${new Date(en.started_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : "Unknown date"}
                  </p>
                </div>
                {en.current_step_index != null && en.status === "active" && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-primary/10 text-primary rounded-full">Step {en.current_step_index + 1}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}