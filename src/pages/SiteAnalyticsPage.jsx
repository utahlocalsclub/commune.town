import { useEffect, useState, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { isUserAdmin } from "@/lib/accessControl";
import { Shield, Loader2, RefreshCw, BarChart3, ChevronLeft, Globe, LineChart } from "lucide-react";
import { Link } from "react-router-dom";
import TrafficFunnelSection from "@/components/siteanalytics/TrafficFunnelSection";
import SearchConsoleSection from "@/components/siteanalytics/SearchConsoleSection";
import DeckEngagementSection from "@/components/siteanalytics/DeckEngagementSection";
import WorkflowRetentionSection from "@/components/siteanalytics/WorkflowRetentionSection";

export default function SiteAnalyticsPage() {
  const { user } = useAuth();
  const admin = isUserAdmin(user);
  const [overview, setOverview] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [siteUrl, setSiteUrl] = useState("");
  const [propertyId, setPropertyId] = useState("");

  const load = useCallback(async (site, prop) => {
    setLoading(true);
    setError("");
    try {
      const res = await base44.functions.invoke("siteAnalytics", { action: "report", siteUrl: site, propertyId: prop });
      setData(res.data);
    } catch (err) {
      setError(err?.response?.data?.error || err.message || "Could not load analytics");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    if (!admin) { setLoading(false); return; }
    base44.functions.invoke("siteAnalytics", { action: "overview" }).then(res => {
      const o = res.data || {};
      setOverview(o);
      const s = o.sites?.[0]?.siteUrl || "";
      const p = o.properties?.[0]?.id || "";
      setSiteUrl(s);
      setPropertyId(p);
      return load(s, p);
    }).catch(err => { setError(err?.response?.data?.error || err.message); setLoading(false); });
  }, [admin]);

  if (!admin) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4 text-center p-8">
        <Shield className="w-16 h-16 text-muted-foreground/30" />
        <h2 className="font-syne font-bold text-xl">Access Denied</h2>
        <p className="text-muted-foreground">You don't have permission to view this page.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-4 flex-wrap">
        <Link to="/admin" className="p-2 rounded-xl bg-muted hover:bg-muted/70 text-muted-foreground" title="Back to Admin Panel">
          <ChevronLeft className="w-5 h-5" />
        </Link>
        <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
          <BarChart3 className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h1 className="text-3xl font-syne font-bold">Site Analytics</h1>
          <p className="text-muted-foreground mt-0.5">Whole-site performance — traffic, signups, search visibility, deck engagement, and workflow retention.</p>
        </div>
        <button onClick={() => load(siteUrl, propertyId)} disabled={loading} className="ml-auto flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />} Refresh
        </button>
      </div>

      {overview && (overview.sites.length > 1 || overview.properties.length > 1) && (
        <div className="flex items-center gap-3 flex-wrap text-sm">
          {overview.sites.length > 1 && (
            <label className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2">
              <Globe className="w-4 h-4 text-muted-foreground" />
              <select value={siteUrl} onChange={e => { setSiteUrl(e.target.value); load(e.target.value, propertyId); }} className="bg-transparent text-sm focus:outline-none">
                {overview.sites.map(s => <option key={s.siteUrl} value={s.siteUrl}>{s.siteUrl}</option>)}
              </select>
            </label>
          )}
          {overview.properties.length > 1 && (
            <label className="flex items-center gap-2 bg-card border border-border rounded-xl px-3 py-2">
              <LineChart className="w-4 h-4 text-muted-foreground" />
              <select value={propertyId} onChange={e => { setPropertyId(e.target.value); load(siteUrl, e.target.value); }} className="bg-transparent text-sm focus:outline-none">
                {overview.properties.map(p => <option key={p.id} value={p.id}>{p.displayName}</option>)}
              </select>
            </label>
          )}
        </div>
      )}

      {error && <div className="text-sm text-destructive bg-destructive/10 px-4 py-3 rounded-xl">{error}</div>}

      {loading && !data ? (
        <div className="flex items-center justify-center py-20"><Loader2 className="w-7 h-7 animate-spin text-primary" /></div>
      ) : (
        <div className="space-y-6">
          <TrafficFunnelSection analytics={data?.analytics} internal={data?.internal} />
          <SearchConsoleSection searchConsole={data?.searchConsole} />
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            <DeckEngagementSection decks={data?.decks} links={data?.links} />
            <WorkflowRetentionSection workflows={data?.workflows} />
          </div>
        </div>
      )}
    </div>
  );
}