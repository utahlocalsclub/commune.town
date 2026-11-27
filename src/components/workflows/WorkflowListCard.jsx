import { useState } from "react";
import { Search, MoreHorizontal, Play, Pencil, Trash2, Check, X, AlertTriangle, ChevronDown, Zap, Clock, Calendar, Users, BarChart3, Eye, MessageCircleReply } from "lucide-react";
import ShareButton from "@/components/ShareButton";

const TRIGGER_LABELS = {
  deck_viewed: "Deck Viewed", deck_completed: "Deck Completed", lead_captured: "Lead Captured",
  form_submitted: "Form Submitted", manual: "Manual",
  pipeline_stage_change: "Pipeline Stage Change", new_contact: "New Contact", schedule: "Scheduled",
  meeting_completed: "Meeting Completed", task_completed: "Task Completed",
  call_no_answer: "Call — No Answer", call_voicemail: "Call — Voicemail Left", call_spoke_to: "Call — Spoke To", call_made: "Call — Any Call Made",
};
const CAT_COLORS = {
  website: "bg-blue-100 text-blue-700", crm: "bg-purple-100 text-purple-700",
  publication: "bg-green-100 text-green-700", scheduled: "bg-amber-100 text-amber-700", custom: "bg-gray-100 text-gray-600",
};

export default function WorkflowListCard({ auto, templates, onToggle, onTest, onEdit, onDelete, onApprove, onReject, onToggleAuto, isPending, onViewContacts, stats }) {
  const [menu, setMenu] = useState(false);
  const isActive = auto.status === "active" && !isPending;
  const triggerLabel = TRIGGER_LABELS[auto.trigger] || auto.trigger;
  const catColor = CAT_COLORS[auto.category] || CAT_COLORS.custom;
  const lastUsed = auto.last_used_at || auto.last_sent ? new Date(auto.last_used_at || auto.last_sent) : null;

  return (
    <div className={`bg-card rounded-xl border p-3 transition-all relative flex flex-col ${isPending ? "border-amber-300/60 bg-amber-50/20" : "border-border hover:shadow-md"}`}>
      {/* Row 1: status + name */}
      <div className="flex items-start gap-2 mb-1.5">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-1.5 mb-1">
            {isPending ? (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-700 uppercase">Pending</span>
            ) : (
              <span className={`text-[9px] font-semibold px-1.5 py-0.5 rounded-full uppercase ${isActive ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
                {isActive ? "Active" : "Paused"}
              </span>
            )}
            <span className={`text-[9px] font-semibold px-1 py-0.5 rounded uppercase ${catColor}`}>{auto.category || "custom"}</span>
            {!isPending && onToggleAuto && (
              <button onClick={() => onToggleAuto(auto)} className={`inline-flex items-center gap-0.5 text-[9px] font-medium px-1.5 py-0.5 rounded-full ${auto.auto_send ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`} title="Toggle: send automatically vs. hold for your review in Today">
                {auto.auto_send ? <><Zap className="w-2 h-2" /> Auto</> : <><Clock className="w-2 h-2" /> Review</>}
              </button>
            )}
          </div>
          <button onClick={() => onEdit?.(auto)} className="text-left hover:text-primary transition-colors">
            <h3 className="text-xs font-semibold text-foreground hover:underline truncate">{auto.name}</h3>
          </button>
        </div>
        {/* Actions */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {isPending ? (
            <>
              <button onClick={() => onApprove(auto)} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded" title="Approve"><Check className="w-3.5 h-3.5" /></button>
              <button onClick={() => onReject(auto)} className="p-1 text-red-600 hover:bg-red-50 rounded" title="Reject"><X className="w-3.5 h-3.5" /></button>
            </>
          ) : (
            <>
              <button onClick={() => onToggle(auto)} title={isActive ? "Pause" : "Activate"} className={`relative w-8 h-4 rounded-full transition-colors ${isActive ? "bg-primary" : "bg-muted"}`}>
                <span className={`absolute top-0.5 left-0.5 w-3 h-3 bg-white rounded-full shadow transition-transform ${isActive ? "translate-x-3.5" : ""}`} />
              </button>
              <div className="relative">
                <button onClick={() => setMenu(!menu)} className="p-1 hover:bg-muted rounded"><MoreHorizontal className="w-3.5 h-3.5 text-muted-foreground" /></button>
                {menu && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
                    <div className="absolute right-0 top-full mt-1 z-20 w-36 bg-card border border-border rounded-lg shadow-lg overflow-hidden">
                      <button onClick={() => { setMenu(false); onTest(auto); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-muted text-left"><Play className="w-3 h-3" /> Test run</button>
                      <button onClick={() => { setMenu(false); onViewContacts?.(auto); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-muted text-left"><Users className="w-3 h-3" /> View Contacts</button>
                      <ShareButton type="automation" recordId={auto.id} recordName={auto.name} onOpen={() => setMenu(false)} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-muted text-left" label="Send to Team" />
                      <button onClick={() => { setMenu(false); onEdit(auto); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-muted text-left"><Pencil className="w-3 h-3" /> Edit</button>
                      <button onClick={() => { setMenu(false); onDelete(auto); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-xs hover:bg-destructive/10 text-destructive text-left"><Trash2 className="w-3 h-3" /> Delete</button>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Row 2: trigger + steps */}
      <p className="text-[10px] text-muted-foreground mb-1.5">
        <span className="font-medium">{triggerLabel}</span> · {(auto.steps || []).length} step{(auto.steps || []).length === 1 ? "" : "s"}
        {lastUsed ? ` · ${timeAgo(lastUsed.toISOString())}` : " · Never run"}
      </p>

      {/* Row 3: stats bar — clickable to view contacts */}
      <div className="flex items-center gap-2 mt-auto flex-wrap">
        <button onClick={() => onViewContacts?.(auto)} className="flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary transition-colors" title="View enrolled contacts">
          <Users className="w-2.5 h-2.5" /> {(auto.enrolled_count || 0)} enrolled · {(auto.completed_count || 0)} done
        </button>
        {(stats?.opened || 0) > 0 && (
          <span className="flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300" title={`${stats.opened} contact${stats.opened === 1 ? "" : "s"} opened an email`}>
            <Eye className="w-2.5 h-2.5" /> {stats.opened}
          </span>
        )}
        {(stats?.replied || 0) > 0 && (
          <span className="flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300" title={`${stats.replied} contact${stats.replied === 1 ? "" : "s"} replied`}>
            <MessageCircleReply className="w-2.5 h-2.5" /> {stats.replied}
          </span>
        )}
        {auto.last_used_by && (
          <span className="text-[9px] text-muted-foreground truncate" title={`Last used by ${auto.last_used_by}`}>
            {auto.last_used_by}
          </span>
        )}
      </div>
    </div>
  );
}

function timeAgo(iso) {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  if (d < 604800) return `${Math.floor(d / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}