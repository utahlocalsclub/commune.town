import { Eye, CreditCard, UserPlus, MousePointerClick, TrendingUp, AlertCircle } from "lucide-react";

export default function TrafficFunnelSection({ analytics, internal }) {
  const hasGa = analytics && !analytics.error;
  const steps = [
    { label: "Website visitors", value: hasGa ? analytics.visitors : null, icon: Eye, hint: "Last 28 days, from Google Analytics" },
    { label: "Pricing page visits", value: hasGa ? analytics.pricingViews : null, icon: CreditCard, hint: "People who checked out the plans" },
    { label: "Accounts created", value: internal ? internal.newUsers30d : null, icon: UserPlus, hint: "Last 30 days, on the platform" },
    { label: "Sign-up requests", value: internal ? internal.waitlistTotal : null, icon: MousePointerClick, hint: "People who asked to join (waitlist, total)" },
  ];
  const base = Math.max(1, ...steps.map(s => s.value || 0));
  return (
    <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
      <h3 className="font-semibold mb-1 flex items-center gap-2"><TrendingUp className="w-4 h-4 text-primary" /> Site Performance &amp; Conversion Funnel</h3>
      <p className="text-xs text-muted-foreground mb-4">How people move from visiting the website to signing up.</p>
      {!hasGa && (
        <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 rounded-xl mb-4">
          <AlertCircle className="w-4 h-4" /> {analytics?.error || "Google Analytics not connected"}
        </div>
      )}
      <div className="space-y-3">
        {steps.map((s) => {
          const Icon = s.icon;
          const pct = s.value ? Math.max(3, Math.round((s.value / base) * 100)) : 0;
          return (
            <div key={s.label}>
              <div className="flex items-center gap-2 text-sm">
                <Icon className="w-4 h-4 text-muted-foreground" />
                <span className="font-medium">{s.label}</span>
                <span className="ml-auto font-bold">{s.value === null || s.value === undefined ? "—" : s.value.toLocaleString()}</span>
              </div>
              <div className="h-2.5 bg-muted rounded-full mt-1.5 overflow-hidden">
                <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">{s.hint}</p>
            </div>
          );
        })}
      </div>
      {hasGa && (
        <div className="mt-4 pt-4 border-t border-border">
          <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">Traffic sources (last 28 days)</p>
          {(analytics.sources || []).map(s => (
            <div key={s.name} className="flex items-center gap-2 text-sm py-1">
              <span className="capitalize w-32 truncate">{s.name}</span>
              <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary/70 rounded-full" style={{ width: `${Math.round((s.sessions / Math.max(1, analytics.sessions)) * 100)}%` }} />
              </div>
              <span className="w-14 text-right text-xs font-medium">{s.sessions.toLocaleString()}</span>
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground mt-2">
            Sessions total: <b>{analytics.sessions.toLocaleString()}</b> · Landing &amp; hub pageviews: <b>{analytics.landingViews.toLocaleString()}</b> · Shared deck links opened from the web: <b>{analytics.sharedDeckOpens.toLocaleString()}</b>
          </p>
        </div>
      )}
    </div>
  );
}