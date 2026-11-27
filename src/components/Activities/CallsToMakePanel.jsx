import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Phone, PhoneOff, Loader2, ChevronRight, ListTodo } from "lucide-react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";

// Calls to Make — every contact still pending on the call list, with a
// one-tap call button that opens the phone dialer in a new window.
export default function CallsToMakePanel() {
  const ws = useWorkspaceEntities();
  const [calls, setCalls] = useState(null);

  useEffect(() => {
    let alive = true;
    ws.filter("Contact", {
      call_list_status: "pending",
      is_company: { $ne: false },
      do_not_call: { $ne: true },
      pipeline_phase: { $nin: ["Lost"] },
      tags: { $nin: ["Not Interested", "Not a Good Fit"] },
    }, "-updated_date", 200)
      .then(r => { if (alive) setCalls(Array.isArray(r) ? r : (r?.items || [])); })
      .catch(() => { if (alive) setCalls([]); });
    return () => { alive = false; };
  }, [ws.isTeamMode]);

  if (calls === null) {
    return <div className="flex items-center justify-center py-10"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="bg-card rounded-2xl border border-border shadow-sm overflow-hidden">
      <div className="flex items-center justify-between p-4 border-b border-border">
        <h3 className="font-syne font-bold text-sm flex items-center gap-2">
          <Phone className="w-4 h-4 text-primary" /> {calls.length} to call
        </h3>
        <Link to="/call-list" className="text-[11px] text-primary hover:underline flex items-center gap-0.5">
          Call List <ChevronRight className="w-3 h-3" />
        </Link>
      </div>
      {calls.length === 0 ? (
        <div className="text-center py-10 px-4">
          <ListTodo className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
          <p className="text-sm text-muted-foreground">No calls waiting — start a session from the Call List to pull new contacts.</p>
        </div>
      ) : (
        <div className="divide-y divide-border max-h-[560px] overflow-y-auto">
          {calls.map(c => {
            const number = c.phone || c.phone_secondary || c.mobile;
            const noAnswer = (c.no_answer_count || 0) >= 3;
            return (
              <div key={c.id} className="flex items-center gap-3 p-3 hover:bg-muted/40 transition-colors">
                <div className="flex-1 min-w-0">
                  <Link to={`/add-lead?id=${c.id}`} className="text-sm font-medium truncate block hover:text-primary">
                    {c.name || "Unnamed"}
                  </Link>
                  <p className="text-[11px] text-muted-foreground truncate flex items-center gap-1.5">
                    {number || <span className="text-destructive/70">No phone number</span>}
                    {c.call_list_industry && <span>· {c.call_list_industry}</span>}
                  </p>
                </div>
                {noAnswer && (
                  <span className="text-[8px] font-bold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400 flex-shrink-0">
                    {c.no_answer_count} NO ANSWER
                  </span>
                )}
                {c.do_not_call ? (
                  <span className="flex items-center gap-1 text-[10px] text-muted-foreground flex-shrink-0" title="Do not call">
                    <PhoneOff className="w-3.5 h-3.5" /> DNC
                  </span>
                ) : number ? (
                  <button
                    onClick={() => window.open(`tel:${number}`, "_blank")}
                    className="w-8 h-8 rounded-lg bg-primary text-white flex items-center justify-center hover:bg-primary/90 transition-colors flex-shrink-0"
                    title={`Call ${c.name || ""}`}
                  >
                    <Phone className="w-3.5 h-3.5" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}