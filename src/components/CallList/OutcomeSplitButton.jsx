import { Check, ChevronDown } from "lucide-react";

/**
 * Outcome toggle with an attached ▼ button. The main part toggles the outcome
 * (use it when the action was already done); the ▼ opens the real action
 * (book the meeting, schedule the call back, run a workflow, send a template).
 */
export default function OutcomeSplitButton({ outcome, active, onToggle, onInitiate }) {
  const Icon = outcome.icon;
  const base = active ? `${outcome.color} text-white border-transparent shadow-md` : "border-border text-foreground hover:bg-muted";
  return (
    <div className={`flex items-stretch rounded-xl border overflow-hidden transition-all ${base}`}>
      <button onClick={onToggle} className="flex-1 min-w-0 flex items-center gap-2 px-3 py-3 text-sm font-medium">
        <Icon className="w-4 h-4 flex-shrink-0" />
        <span className="truncate flex-1 text-left">{outcome.label}</span>
        {active && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
      </button>
      <button onClick={onInitiate} title={outcome.initiateTitle} className={`px-2 border-l flex items-center ${active ? "border-white/30 hover:bg-black/10" : "border-border hover:bg-muted"}`}>
        <ChevronDown className="w-4 h-4" />
      </button>
    </div>
  );
}