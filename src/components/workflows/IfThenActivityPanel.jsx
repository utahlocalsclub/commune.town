import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Activity as ActivityIcon, Loader2, ChevronDown, ChevronRight } from "lucide-react";

/**
 * Shows recent workflow enrollment activity — specifically what happened at
 * if/then steps. Displays in the WorkflowEditor sidebar so users can see
 * which contacts ran through the workflow and whether their if/then gates
 * passed or blocked.
 */
export default function IfThenActivityPanel({ automationId, automationName }) {
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!automationId) { setLoading(false); return; }
    let active = true;
    (async () => {
      try {
        const all = await base44.entities.WorkflowEnrollment.filter(
          { automation_id: automationId },
          "-started_at",
          10
        );
        if (active) setEnrollments(all || []);
      } catch (e) { /* silent */ }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [automationId]);

  if (!automationId) return null;

  // Flatten enrollment logs into if/then-specific entries
  const ifThenEvents = enrollments.flatMap(e => {
    const logs = (e.log || []).filter(l => l.type === "if_then");
    return logs.map(l => ({
      enrollmentId: e.id,
      contactName: e.contact_name || "Unknown",
      contactId: e.contact_id,
      status: e.status,
      step: l.step,
      result: l.result,
      timestamp: l.timestamp,
      note: l.note,
    }));
  });

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center gap-2 px-3 py-2 bg-muted/40 hover:bg-muted/60 text-left"
      >
        {expanded ? <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" /> : <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />}
        <ActivityIcon className="w-3.5 h-3.5 text-primary" />
        <span className="text-xs font-semibold">If/Then Activity</span>
        {ifThenEvents.length > 0 && (
          <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full ml-auto">{ifThenEvents.length}</span>
        )}
      </button>
      {expanded && (
        <div className="p-2 space-y-1.5 max-h-60 overflow-y-auto">
          {loading ? (
            <div className="py-3 text-center"><Loader2 className="w-4 h-4 animate-spin mx-auto text-muted-foreground" /></div>
          ) : ifThenEvents.length === 0 ? (
            <p className="text-[10px] text-muted-foreground text-center py-2">
              {enrollments.length === 0 ? "No contacts enrolled yet." : "No if/then steps have run yet."}
            </p>
          ) : (
            ifThenEvents.slice(0, 20).map((ev, i) => (
              <div key={i} className="text-[10px] p-1.5 bg-muted/30 rounded flex items-start gap-1.5">
                <span className={`font-medium flex-shrink-0 ${ev.result === "passed" ? "text-green-600" : ev.result === "blocked" ? "text-red-500" : "text-muted-foreground"}`}>
                  {ev.result === "passed" ? "✓" : ev.result === "blocked" ? "✗" : "•"}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground truncate">{ev.contactName}</p>
                  <p className="text-muted-foreground">
                    Step {ev.step + 1} · {ev.result}
                    {ev.timestamp && <span> · {new Date(ev.timestamp).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>}
                  </p>
                </div>
              </div>
            ))
          )}
          {enrollments.length > 0 && (
            <div className="pt-1 border-t border-border">
              <p className="text-[10px] text-muted-foreground text-center">
                {enrollments.length} enrollment{enrollments.length !== 1 ? "s" : ""} · {enrollments.filter(e => e.status === "active").length} active · {enrollments.filter(e => e.status === "completed").length} completed
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}