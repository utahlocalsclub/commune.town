import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import {
  Megaphone, Loader2, TrendingUp, MousePointerClick, Eye,
  DollarSign, Target, Users, ChevronDown
} from "lucide-react";

const DATE_PRESETS = [
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "last_3d", label: "Last 3 days" },
  { value: "last_7d", label: "Last 7 days" },
  { value: "last_14d", label: "Last 14 days" },
  { value: "last_30d", label: "Last 30 days" },
  { value: "last_90d", label: "Last 90 days" },
  { value: "maximum", label: "Lifetime" },
];

const STATUS_COLORS = {
  ACTIVE: "bg-green-100 text-green-700",
  PAUSED: "bg-yellow-100 text-yellow-700",
  DELETED: "bg-red-100 text-red-700",
  ARCHIVED: "bg-gray-100 text-gray-600",
};

function fmtMoney(v, cur) {
  if (v == null) return "—";
  const n = Number(v);
  if (isNaN(n)) return "—";
  return `${(n / 100).toLocaleString("en-US", { style: "currency", currency: cur || "USD", maximumFractionDigits: 2 })}`;
}

export default function MetaAds() {
  const [accounts, setAccounts] = useState([]);
  const [selectedAccount, setSelectedAccount] = useState(null);
  const [datePreset, setDatePreset] = useState("last_30d");
  const [loading, setLoading] = useState(true);
  const [insights, setInsights] = useState(null);
  const [campaignInsights, setCampaignInsights] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true); setError("");
      try {
        const res = await base44.functions.invoke("metaAds", { action: "accounts" });
        const accs = res.data?.accounts || [];
        setAccounts(accs);
        if (accs.length) setSelectedAccount(accs[0]);
      } catch (err) {
        setError(err?.response?.data?.error || err?.message || "Could not load ad accounts");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (!selectedAccount) return;
    let active = true;
    (async () => {
      setLoading(true); setError("");
      try {
        const [ov, ci, camp] = await Promise.all([
          base44.functions.invoke("metaAds", { action: "insights", accountId: selectedAccount.id, datePreset }),
          base44.functions.invoke("metaAds", { action: "campaignInsights", accountId: selectedAccount.id, datePreset }),
          base44.functions.invoke("metaAds", { action: "campaigns", accountId: selectedAccount.id }),
        ]);
        if (!active) return;
        setInsights(ov.data?.insights || null);
        setCampaignInsights(ci.data?.insights || []);
        setCampaigns(camp.data?.campaigns || []);
      } catch (err) {
        if (!active) return;
        setError(err?.response?.data?.error || err?.message || "Failed to load insights");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [selectedAccount?.id, datePreset]);

  const cur = selectedAccount?.currency || "USD";
  const totalSpend = insights ? Number(insights.spend) : null;
  const impressions = insights ? Number(insights.impressions) : null;
  const clicks = insights ? Number(insights.clicks) : null;
  const reach = insights ? Number(insights.reach) : null;
  const ctr = insights ? Number(insights.ctr) : null;
  const cpc = insights ? Number(insights.cpc) : null;
  const cpm = insights ? Number(insights.cpm) : null;
  const conversions = insights?.actions?.find(a => a.action_type === "offsite_conversion")?.value || null;

  const stats = [
    { label: "Spend", value: totalSpend != null ? `${Number(totalSpend).toLocaleString("en-US", { style: "currency", currency: cur })}` : "—", icon: DollarSign, color: "text-red-500", bg: "bg-red-50" },
    { label: "Impressions", value: impressions != null ? impressions.toLocaleString() : "—", icon: Eye, color: "text-blue-500", bg: "bg-blue-50" },
    { label: "Clicks", value: clicks != null ? clicks.toLocaleString() : "—", icon: MousePointerClick, color: "text-purple-500", bg: "bg-purple-50" },
    { label: "Reach", value: reach != null ? reach.toLocaleString() : "—", icon: Users, color: "text-green-500", bg: "bg-green-50" },
    { label: "CTR", value: ctr != null ? `${ctr.toFixed(2)}%` : "—", icon: Target, color: "text-orange-500", bg: "bg-orange-50" },
    { label: "CPC", value: cpc != null ? `${Number(cpc).toFixed(2)}` : "—", icon: TrendingUp, color: "text-teal-500", bg: "bg-teal-50" },
    { label: "CPM", value: cpm != null ? `${Number(cpm).toFixed(2)}` : "—", icon: TrendingUp, color: "text-indigo-500", bg: "bg-indigo-50" },
    { label: "Conversions", value: conversions != null ? Number(conversions).toLocaleString() : "—", icon: Target, color: "text-pink-500", bg: "bg-pink-50" },
  ];

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl sm:text-2xl font-syne font-bold flex items-center gap-2">
          <Megaphone className="w-6 h-6 text-primary" /> Meta Ads
        </h1>
        <div className="flex items-center gap-2">
          {accounts.length > 0 && (
            <div className="relative">
              <select
                value={selectedAccount?.id || ""}
                onChange={e => setSelectedAccount(accounts.find(a => a.id === e.target.value))}
                className="appearance-none pl-3 pr-8 py-2 bg-card border border-border rounded-xl text-sm font-medium"
              >
                {accounts.map(a => <option key={a.id} value={a.id}>{a.name} ({a.account_id})</option>)}
              </select>
              <ChevronDown className="w-4 h-4 absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            </div>
          )}
          <div className="relative">
            <select value={datePreset} onChange={e => setDatePreset(e.target.value)} className="appearance-none pl-3 pr-8 py-2 bg-card border border-border rounded-xl text-sm">
              {DATE_PRESETS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
            <ChevronDown className="w-4 h-4 absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
          </div>
        </div>
      </div>

      {error && <div className="text-sm text-destructive bg-destructive/10 px-3 py-2 rounded-xl">{error}</div>}

      {!loading && !error && accounts.length === 0 ? (
        <div className="text-center py-20">
          <Megaphone className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
          <p className="text-muted-foreground">No ad accounts found. Connect Meta Ads in Settings.</p>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 text-muted-foreground animate-spin" /></div>
      ) : (
        <>
          {/* Overview stats */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.map(s => (
              <div key={s.label} className="bg-card rounded-2xl p-4 border border-border shadow-sm">
                <div className={`w-9 h-9 rounded-lg ${s.bg} flex items-center justify-center mb-2`}>
                  <s.icon className={`w-4 h-4 ${s.color}`} />
                </div>
                <p className="text-xl font-syne font-bold">{s.value}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Campaign performance table */}
          <div className="bg-card rounded-2xl p-5 border border-border shadow-sm">
            <h2 className="font-syne font-bold text-lg mb-4">Campaigns</h2>
            {campaignInsights.length === 0 && campaigns.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">No campaigns with data for this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground uppercase">
                      <th className="py-2 px-2 font-semibold">Campaign</th>
                      <th className="py-2 px-2 font-semibold">Status</th>
                      <th className="py-2 px-2 font-semibold text-right">Spend</th>
                      <th className="py-2 px-2 font-semibold text-right">Impr.</th>
                      <th className="py-2 px-2 font-semibold text-right">Clicks</th>
                      <th className="py-2 px-2 font-semibold text-right">CTR</th>
                      <th className="py-2 px-2 font-semibold text-right">CPC</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(campaignInsights.length > 0 ? campaignInsights : campaigns.map(c => ({ campaign_name: c.name, spend: 0, impressions: 0, clicks: 0, ctr: 0, cpc: 0 }))).map((c, i) => {
                      const match = campaigns.find(cp => cp.name === c.campaign_name || cp.id === c.campaign_id);
                      const status = match?.status || "—";
                      return (
                        <tr key={c.campaign_id || i} className="border-b border-border/50 hover:bg-muted/30">
                          <td className="py-2.5 px-2 font-medium max-w-56 truncate" title={c.campaign_name}>{c.campaign_name}</td>
                          <td className="py-2.5 px-2"><span className={`text-xs px-2 py-0.5 rounded-full font-medium ${STATUS_COLORS[status] || "bg-gray-100 text-gray-600"}`}>{status}</span></td>
                          <td className="py-2.5 px-2 text-right">{Number(c.spend || 0).toLocaleString("en-US", { style: "currency", currency: cur })}</td>
                          <td className="py-2.5 px-2 text-right">{Number(c.impressions || 0).toLocaleString()}</td>
                          <td className="py-2.5 px-2 text-right">{Number(c.clicks || 0).toLocaleString()}</td>
                          <td className="py-2.5 px-2 text-right">{Number(c.ctr || 0).toFixed(2)}%</td>
                          <td className="py-2.5 px-2 text-right">{Number(c.cpc || 0).toFixed(2)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}