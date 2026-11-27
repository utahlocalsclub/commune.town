import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Link2, RefreshCw, Download, Check, AlertCircle, Building2 } from "lucide-react";

export default function GoogleBusinessProfilePanel({ teamId, onSynced }) {
  const [loading, setLoading] = useState(true);
  const [connected, setConnected] = useState(false);
  const [accounts, setAccounts] = useState([]);
  const [accountId, setAccountId] = useState("");
  const [locations, setLocations] = useState([]);
  const [locationName, setLocationName] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [redirectUri, setRedirectUri] = useState("");
  const [syncResult, setSyncResult] = useState(null);

  const fetchStatus = async () => {
    try {
      const res = await base44.functions.invoke("googleBusinessProfile", { action: "status" });
      setConnected(!!res.data?.connected);
      setAccounts(res.data?.accounts || []);
      setError("");
    } catch (e) {
      const msg = e?.response?.data?.error || e?.message || "Failed";
      if (/not connected|needsConnect/i.test(msg)) setConnected(false);
      else setError(msg);
    } finally { setLoading(false); }
  };

  useEffect(() => {
    fetchStatus();
    base44.functions.invoke("googleBusinessProfile", { action: "redirect_uri" }).then(r => setRedirectUri(r.data?.redirect_uri || "")).catch(() => {});
  }, []);

  const connect = async () => {
    setBusy("connect");
    try {
      const res = await base44.functions.invoke("googleBusinessProfile", { action: "auth_url" });
      const url = res.data?.url;
      if (!url) throw new Error("No auth url");
      const popup = window.open(url, "_blank");
      const timer = setInterval(() => { if (!popup || popup.closed) { clearInterval(timer); fetchStatus(); setBusy(""); } }, 700);
    } catch (e) { setError(e?.response?.data?.error || e?.message); setBusy(""); }
  };

  const disconnect = async () => {
    if (!confirm("Disconnect Google Business Profile?")) return;
    setBusy("disconnect");
    try { await base44.functions.invoke("googleBusinessProfile", { action: "disconnect" }); setConnected(false); setAccounts([]); setLocations([]); setLocationName(""); }
    catch (e) { setError(e?.response?.data?.error || e?.message); }
    finally { setBusy(""); }
  };

  const loadLocations = async (accName) => {
    setAccountId(accName); setLocations([]); setLocationName(""); setSyncResult(null);
    try { const res = await base44.functions.invoke("googleBusinessProfile", { action: "locations", account_id: accName }); setLocations(res.data?.locations || []); }
    catch (e) { setError(e?.response?.data?.error || e?.message); }
  };

  const sync = async () => {
    if (!locationName) return;
    setBusy("sync"); setSyncResult(null);
    try {
      const loc = locations.find(l => l.name === locationName);
      const res = await base44.functions.invoke("googleBusinessProfile", { action: "sync", account_id: accountId, location_name: locationName, location_title: loc?.title || "", team_id: teamId });
      setSyncResult(res.data);
      if (onSynced) await onSynced();
    } catch (e) { setError(e?.response?.data?.error || e?.message); }
    finally { setBusy(""); }
  };

  if (loading) return <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="space-y-4">
      <div className="bg-card border border-border rounded-xl p-5">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-lg bg-blue-100 flex items-center justify-center"><Building2 className="w-5 h-5 text-blue-600" /></div>
            <div>
              <p className="font-semibold text-sm">Google Business Profile</p>
              <p className="text-xs text-muted-foreground">{connected ? "Connected — sync locations and reviews" : "Connect to pull live reviews"}</p>
            </div>
          </div>
          {connected ? (
            <button onClick={disconnect} disabled={busy === "disconnect"} className="flex items-center gap-1.5 px-3 py-1.5 border border-border rounded-lg text-xs hover:bg-muted disabled:opacity-50">
              {busy === "disconnect" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Disconnect
            </button>
          ) : (
            <button onClick={connect} disabled={busy === "connect"} className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
              {busy === "connect" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />} Connect Google
            </button>
          )}
        </div>

        {!connected && (
          <div className="mt-4 text-xs text-muted-foreground space-y-2 bg-muted/40 rounded-lg p-3">
            <p className="font-medium text-foreground">Before connecting, register this redirect URI in your Google Cloud OAuth client (APIs & Services → Credentials):</p>
            <code className="block bg-background border border-border rounded p-2 break-all text-[11px]">{redirectUri || "loading…"}</code>
            <p>Add the <code>https://www.googleapis.com/auth/business.manage</code> scope and enable the Business Profile API. Your Google Cloud project must also have GBP API access approved for your account.</p>
          </div>
        )}

        {error && <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 px-3 py-2 rounded-lg mt-3"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" /><span className="break-words">{error}</span></div>}
      </div>

      {connected && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground">Business account</label>
            <select value={accountId} onChange={e => loadLocations(e.target.value)} className="w-full mt-1 px-2.5 py-2 bg-background border border-border rounded-lg text-sm">
              <option value="">Select an account…</option>
              {accounts.map(a => <option key={a.name} value={a.name}>{a.accountName || a.name}</option>)}
            </select>
          </div>
          {accountId && (
            <div>
              <label className="text-xs font-medium text-muted-foreground">Location</label>
              <select value={locationName} onChange={e => setLocationName(e.target.value)} className="w-full mt-1 px-2.5 py-2 bg-background border border-border rounded-lg text-sm">
                <option value="">Select a location…</option>
                {locations.map(l => <option key={l.name} value={l.name}>{l.title || l.name.split('/').pop()}</option>)}
              </select>
            </div>
          )}
          {locationName && (
            <button onClick={sync} disabled={busy === "sync"} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
              {busy === "sync" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Sync reviews
            </button>
          )}
          {syncResult && (
            <div className="flex items-start gap-2 text-xs bg-green-50 text-green-700 dark:bg-green-900/20 dark:text-green-400 px-3 py-2 rounded-lg">
              <Check className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              <span>Synced {syncResult.total} review{syncResult.total !== 1 ? "s" : ""} — {syncResult.created} new, {syncResult.updated} updated. Reviews now appear in the Reviews tab.</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}