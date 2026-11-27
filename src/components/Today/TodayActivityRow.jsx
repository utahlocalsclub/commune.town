import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, CheckCircle2, CalendarClock, Mail, ExternalLink } from "lucide-react";
import { openHubTab } from "@/lib/hubControl";

/**
 * One expandable row used across the Today sections (callbacks, meetings,
 * failed sends). Click to reveal WHY the activity is on today's list, plus
 * actions: Complete, Rebook (reschedule), Open email in Communication Hub,
 * and Open contact.
 */
export default function TodayActivityRow({
  icon: Icon,
  iconClass,
  title,
  subtitle,
  meta,
  reason,
  contactId,
  oppId,
  hubLabel = "Open email in Hub",
  onComplete,
  onRebook,
  rebookLabel = "Rebook",
  showHub = true,
  children,
}) {
  const [open, setOpen] = useState(false);
  const [rebooking, setRebooking] = useState(false);
  const [newDate, setNewDate] = useState("");
  const navigate = useNavigate();

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <div className="flex items-center gap-3 p-3 cursor-pointer hover:bg-muted/40" onClick={() => setOpen(o => !o)}>
        <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${iconClass}`}><Icon className="w-4 h-4" /></div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{title}</p>
          {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
        </div>
        {meta && <div className="text-right flex-shrink-0">{meta}</div>}
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform flex-shrink-0 ${open ? "rotate-180" : ""}`} />
      </div>
      {open && (
        <div className="px-3 pb-3 pt-1 space-y-2 border-t border-border">
          {reason
            ? <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg p-2 whitespace-pre-wrap">{reason}</p>
            : <p className="text-xs text-muted-foreground italic">No additional context recorded for this activity.</p>}
          {children}
          <div className="flex flex-wrap gap-2">
            {onComplete && (
              <button onClick={onComplete} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg text-green-600 hover:bg-green-50">
                <CheckCircle2 className="w-3 h-3" /> Complete
              </button>
            )}
            {onRebook && !rebooking && (
              <button onClick={() => setRebooking(true)} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg border border-border hover:bg-muted">
                <CalendarClock className="w-3 h-3" /> {rebookLabel}
              </button>
            )}
            {rebooking && (
              <div className="flex items-center gap-1">
                <input type="datetime-local" value={newDate} onChange={e => setNewDate(e.target.value)} className="px-2 py-1 bg-background border border-border rounded-lg text-xs" />
                <button onClick={() => { if (newDate) { onRebook(newDate); setRebooking(false); } }} className="text-[11px] px-2 py-1 rounded-lg bg-primary text-white">Save</button>
                <button onClick={() => setRebooking(false)} className="text-[11px] px-2 py-1 rounded-lg border border-border">Cancel</button>
              </div>
            )}
            {showHub && contactId && (
              <button onClick={() => openHubTab("email", contactId)} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg bg-primary text-white hover:bg-primary/90">
                <Mail className="w-3 h-3" /> {hubLabel}
              </button>
            )}
            {contactId && (
              <button onClick={() => navigate(oppId ? `/add-lead?id=${contactId}&opp=${oppId}` : `/add-lead?id=${contactId}`)} className="flex items-center gap-1 text-[11px] px-2 py-1 rounded-lg border border-border hover:bg-muted">
                <ExternalLink className="w-3 h-3" /> {oppId ? "Open opportunity" : "Open contact"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}