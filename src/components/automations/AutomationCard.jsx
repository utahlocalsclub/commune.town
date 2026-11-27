import { Zap, Mail, Clock, GitBranch, Tag as TagIcon, Clipboard, Play, Pencil, Trash2, Check, X, AlertTriangle } from "lucide-react";

const STEP_ICONS = { email: Mail, wait: Clock, if_then: GitBranch, tag: TagIcon, internal: Clipboard };
const CAT_COLORS = {
  website: "bg-blue-100 text-blue-700",
  crm: "bg-purple-100 text-purple-700",
  publication: "bg-green-100 text-green-700",
  scheduled: "bg-amber-100 text-amber-700",
  custom: "bg-gray-100 text-gray-600",
};
const TRIGGER_LABELS = {
  deck_viewed: "Deck Viewed", deck_completed: "Deck Completed", lead_captured: "Lead Captured",
  form_submitted: "Form Submitted", manual: "Manual / On Demand",
  pipeline_stage_change: "Pipeline Change", new_contact: "New Contact", schedule: "Scheduled",
};

export default function AutomationCard({ auto, templates, onToggle, onTest, onEdit, onDelete, onApprove, onReject, isPending }) {
  const steps = auto.steps || [];
  const emailSteps = steps.filter(s => s.type === "email");
  const waitSteps = steps.filter(s => s.type === "wait");
  const missingTemplates = emailSteps.filter(s => s.template_id && !templates.find(t => t.id === s.template_id));
  const catColor = CAT_COLORS[auto.category] || CAT_COLORS.custom;
  const isActive = auto.status === "active" && !isPending;

  const summaryParts = [];
  if (emailSteps.length) summaryParts.push(`✉️ ${emailSteps.length} email${emailSteps.length > 1 ? "s" : ""}`);
  if (waitSteps.length) summaryParts.push(`🕒 ${waitSteps.length} wait${waitSteps.length > 1 ? "s" : ""}`);
  if (steps.length !== emailSteps.length + waitSteps.length) summaryParts.push(`${steps.length - emailSteps.length - waitSteps.length} other`);
  const summary = summaryParts.join(" • ") || "No steps";
  const triggerLabel = TRIGGER_LABELS[auto.trigger] || auto.trigger;

  return (
    <div className={`bg-card rounded-xl border p-4 shadow-sm transition-all ${isPending ? "border-amber-300/50 bg-amber-50/30" : "border-border"}`}>
      <div className="flex items-start gap-3">
        {/* Toggle */}
        {!isPending ? (
          <button
            onClick={() => onToggle(auto)}
            className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 mt-0.5 ${isActive ? "bg-primary" : "bg-muted"}`}
          >
            <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${isActive ? "translate-x-4" : ""}`} />
          </button>
        ) : (
          <div className="w-9 h-5 rounded-full bg-amber-200 flex items-center justify-center flex-shrink-0 mt-0.5">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
          </div>
        )}

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase ${catColor}`}>{auto.category || "custom"}</span>
            <h3 className="text-sm font-semibold text-foreground">{auto.name}</h3>
            {isPending && <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 uppercase">Pending Review</span>}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            {triggerLabel} → {summary}{steps.length > 0 ? ` • ${steps.length} total step${steps.length > 1 ? "s" : ""}` : ""}
          </p>
          {missingTemplates.length > 0 && (
            <div className="flex gap-1 mt-1 flex-wrap">
              {missingTemplates.map((s, i) => (
                <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-red-50 text-red-600">⚠️ Missing template</span>
              ))}
            </div>
          )}
          {emailSteps.length > 0 && !missingTemplates.length && (
            <div className="flex gap-1 mt-1 flex-wrap">
              {emailSteps.map((s, i) => (
                <span key={i} className="text-[10px] px-1.5 py-0.5 rounded bg-green-50 text-green-700">{s.template_name || "Email"}</span>
              ))}
            </div>
          )}
          <p className="text-xs text-muted-foreground/60 mt-1">
            {auto.last_sent ? `Last sent: ${new Date(auto.last_sent).toLocaleDateString()}` : "Never sent"}
            {auto.description ? ` · ${auto.description}` : ""}
          </p>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-1 flex-shrink-0">
          {isPending ? (
            <>
              <button onClick={() => onApprove(auto)} className="flex items-center gap-1 px-2 py-1 text-xs text-green-600 hover:bg-green-50 rounded" title="Approve">
                <Check className="w-3.5 h-3.5" /> Approve
              </button>
              <button onClick={() => onReject(auto)} className="flex items-center gap-1 px-2 py-1 text-xs text-red-600 hover:bg-red-50 rounded" title="Reject">
                <X className="w-3.5 h-3.5" /> Reject
              </button>
            </>
          ) : (
            <>
              <button onClick={() => onTest(auto)} className="flex items-center gap-1 px-2 py-1 text-xs text-muted-foreground hover:text-primary hover:bg-primary/5 rounded" title="Test">
                <Play className="w-3.5 h-3.5" /> Test
              </button>
              <button onClick={() => onEdit(auto)} className="p-1.5 hover:bg-muted rounded" title="Edit">
                <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
              </button>
            </>
          )}
          <button onClick={() => onDelete(auto)} className="p-1.5 hover:bg-muted rounded" title="Delete">
            <Trash2 className="w-3.5 h-3.5 text-muted-foreground hover:text-destructive" />
          </button>
        </div>
      </div>
    </div>
  );
}