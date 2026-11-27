import { isRecentlyPressed } from "./ContactMetricsBar";

/**
 * Stacked action tile: the count sits on top (click it for timestamps +
 * manual adjust), the action name below (click it to log the action).
 * The whole tile highlights once the action has ever been pressed.
 */
export default function ActionCounterButton({ icon: Icon, label, cfg, source, disabled = false, onClick, onOpenHistory, buttonClass }) {
  const count = source?.[cfg.countField] || 0;
  const recent = isRecentlyPressed(source?.activity_log || [], cfg.key);
  const used = count > 0;
  return (
    <div className={`flex flex-col rounded-lg border overflow-hidden min-w-0 ${used ? (recent ? "bg-primary text-white border-primary" : "bg-primary/15 text-primary border-primary") : "border-border"}`}>
      <button
        onClick={() => onOpenHistory(cfg)}
        title={`${label}: ${count} — click for timestamps & manual adjust`}
        className={`py-0.5 text-sm font-bold tabular-nums leading-tight ${used ? "" : "bg-muted text-muted-foreground hover:text-foreground"}`}
      >
        {count}
      </button>
      <button
        onClick={onClick}
        disabled={disabled}
        className={`flex-1 px-1.5 py-1 text-[11px] font-medium whitespace-nowrap disabled:opacity-50 flex items-center justify-center gap-1 ${used ? "" : buttonClass}`}
      >
        <Icon className="w-3 h-3 flex-shrink-0" /> <span className="truncate">{label}</span>
      </button>
    </div>
  );
}