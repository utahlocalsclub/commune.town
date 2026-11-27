import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { NotebookPen, Loader2, ChevronDown, ChevronUp } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { isUserAdmin } from "@/lib/accessControl";

/**
 * CallNotesArchive — every live/AI call note ever saved (the phone's Notes
 * mode and the Call Notes tab both file their notes as "Live Call Notes"
 * activities). Users see their own notes; admins see notes from ALL users.
 */
export default function CallNotesArchive({ compact = false }) {
  const { user } = useAuth();
  const isAdmin = isUserAdmin(user);
  const [notes, setNotes] = useState(null);
  const [openId, setOpenId] = useState(null);

  const load = () => {
    base44.entities.Activity.filter(
      { type: "call", subject: { $regex: "^Live Call Notes", $options: "i" } },
      { sort: "-created_date", limit: 100 }
    ).then(res => setNotes(res.items || [])).catch(() => setNotes([]));
  };
  useEffect(() => { load(); }, []);

  return (
    <div className={compact ? "h-full flex flex-col" : "space-y-3"}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
          <NotebookPen className="w-3.5 h-3.5 text-primary" /> Call Notes
          <span className="text-[10px] font-medium normal-case">({notes?.length ?? "…"}{isAdmin && notes ? " · all users" : ""})</span>
        </p>
      </div>
      <div className={compact ? "flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1.5" : "space-y-1.5"}>
        {notes === null && <div className="flex items-center gap-2 text-xs text-muted-foreground p-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading notes…</div>}
        {notes?.length === 0 && <p className="text-xs text-muted-foreground italic p-2">No call notes yet — start a call with Notes mode on and they'll appear here.</p>}
        {(notes || []).map(n => {
          const open = openId === n.id;
          const d = n.created_date ? new Date(n.created_date) : null;
          return (
            <div key={n.id} className="border border-border rounded-lg bg-muted/30">
              <button onClick={() => setOpenId(open ? null : n.id)} className="w-full flex items-center gap-2 px-2.5 py-2 text-left">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium truncate">{n.contact_name || "No contact linked"}</p>
                  <p className="text-[10px] text-muted-foreground">{d ? d.toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : ""}</p>
                </div>
                {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />}
              </button>
              {open && (
                <div className="px-2.5 pb-2.5">
                  <pre className="text-[11px] leading-relaxed whitespace-pre-wrap break-words font-sans bg-card border border-border rounded-md p-2 max-h-64 overflow-y-auto">{n.description || ""}</pre>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}