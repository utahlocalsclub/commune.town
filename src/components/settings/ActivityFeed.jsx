import { Activity as ActivityIcon, ShieldCheck } from "lucide-react";

function timeAgo(dateStr) {
  const s = Math.max(0, (Date.now() - new Date(dateStr).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

// Right-rail card: live attribution & activity feed plus the role summary.
export default function ActivityFeed({ entries, roleSummary, teamMode }) {
  return (
    <div className="space-y-4">
      <div className="bg-ca-card border border-ca-line rounded-lg p-4">
        <h3 className="text-sm font-semibold font-ui flex items-center gap-2">
          <ActivityIcon className="w-4 h-4 text-ca-primary" /> Attribution &amp; Activity
        </h3>
        <p className="text-[11px] font-ui uppercase tracking-wide text-muted-foreground mt-0.5">
          {teamMode ? "Team account actions — who did what" : "Your recent account actions"}
        </p>
        <div className="mt-3 space-y-2 max-h-[360px] overflow-y-auto pr-1">
          {(!entries || entries.length === 0) ? (
            <p className="text-xs text-muted-foreground">No account actions yet — connect an account to get started.</p>
          ) : entries.map((e, i) => (
            <div key={e.id || i} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-ca-canvas border border-ca-line">
              <span className="w-1.5 h-1.5 rounded-full bg-ca-active mt-1.5 flex-shrink-0" />
              <div className="min-w-0">
                <p className="text-xs leading-snug break-words">{e.details || e.action}</p>
                <p className="text-[11px] font-ui text-muted-foreground mt-0.5">
                  {e.user_name || ""}{e.created_date ? ` • ${timeAgo(e.created_date)}` : ""}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="bg-ca-card border border-ca-line rounded-lg p-4">
        <h3 className="text-sm font-semibold font-ui flex items-center gap-2">
          <ShieldCheck className={`w-4 h-4 ${teamMode ? "text-ca-team" : "text-ca-personal"}`} /> Role permissions
        </h3>
        <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{roleSummary}</p>
      </div>
    </div>
  );
}