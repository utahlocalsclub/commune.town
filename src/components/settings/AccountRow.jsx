import { useState } from "react";
import { Loader2, Link2, RefreshCw, ArrowLeftRight, Unlink, ChevronDown, HelpCircle, ShieldCheck } from "lucide-react";

// One connected-account row on the Connected Accounts page. Works in both
// scopes: personal (own account, full management) and team (team-owned
// account — managed only by the team lead, members see status + attribution).
export default function AccountRow({ service, connected, handle, pill, attribution, note, guide, busy, canManage, onConnect, onReconnect, onSwitch, onDisconnect }) {
  const [expanded, setExpanded] = useState(false);
  const Icon = service.icon;
  const btn = "flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium font-ui border transition-colors disabled:opacity-50";
  const ghost = `${btn} border-ca-line text-muted-foreground hover:bg-ca-canvas`;

  return (
    <div className="bg-ca-card border border-ca-line rounded-lg p-4 flex flex-col gap-3 sm:flex-row sm:items-start">
      <div className="flex items-start gap-3 flex-1 min-w-0">
        <div className="w-10 h-10 rounded-lg bg-ca-canvas border border-ca-line flex items-center justify-center flex-shrink-0">
          <Icon className={`w-5 h-5 ${service.color}`} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-semibold font-ui">{service.label}</p>
            {connected && <span className="w-2 h-2 rounded-full bg-ca-active flex-shrink-0" title="Connected" />}
            {pill && (
              <span className={`text-[11px] font-ui px-2 py-0.5 rounded-full border font-medium flex-shrink-0 ${pill.kind === "team" ? "bg-ca-team/10 text-ca-team border-ca-team/25" : "bg-ca-personal/10 text-ca-personal border-ca-personal/25"}`}>
                {pill.label}
              </span>
            )}
          </div>
          <p className={`mt-1 truncate ${connected ? "text-[13px] font-ui text-muted-foreground" : "text-[13px] font-ui text-muted-foreground"}`}>
            {connected ? (handle || "Connected") : service.description}
          </p>
          {attribution && (
            <p className="text-[11px] font-ui uppercase tracking-wide text-muted-foreground mt-1">Actions log as {attribution}</p>
          )}
          {note && <p className="text-[11px] text-muted-foreground italic mt-1">{note}</p>}
          {guide && (
            <>
              <button onClick={() => setExpanded((e) => !e)} className="flex items-center gap-1 text-[11px] font-medium font-ui text-ca-primary hover:underline mt-1.5">
                <HelpCircle className="w-3 h-3" />
                {expanded ? "Hide guide" : "What you can do & how to connect"}
                <ChevronDown className={`w-3 h-3 transition-transform ${expanded ? "rotate-180" : ""}`} />
              </button>
              {expanded && (
                <div className="mt-2 p-3 rounded-lg bg-ca-canvas border border-ca-line text-xs space-y-2">
                  <div>
                    <p className="text-[11px] font-ui uppercase tracking-wide text-muted-foreground mb-1">What you can do</p>
                    <ul className="list-disc list-inside space-y-0.5 text-muted-foreground">
                      {(guide.can || []).map((c, i) => <li key={i}>{c}</li>)}
                    </ul>
                  </div>
                  <div>
                    <p className="text-[11px] font-ui uppercase tracking-wide text-muted-foreground mb-1">How to connect &amp; use</p>
                    <ol className="list-decimal list-inside space-y-0.5 text-muted-foreground">
                      {(guide.how || []).map((h, i) => <li key={i}>{h}</li>)}
                    </ol>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 sm:flex-col sm:items-stretch flex-shrink-0">
        {connected ? (
          canManage ? (
            <>
              <button onClick={onReconnect} disabled={busy} className={ghost} title="Re-run the sign-in to refresh the connection">
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />} Reconnect
              </button>
              <button onClick={onSwitch} disabled={busy} className={ghost} title="Connect a different account">
                <ArrowLeftRight className="w-3.5 h-3.5" /> Switch
              </button>
              <button onClick={onDisconnect} disabled={busy} className={`${ghost} hover:text-destructive`}>
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Unlink className="w-3.5 h-3.5" />} Disconnect
              </button>
            </>
          ) : (
            <span className="text-[11px] font-ui uppercase tracking-wide text-muted-foreground flex items-center gap-1 px-1 py-1.5">
              <ShieldCheck className="w-3.5 h-3.5" /> Lead-managed
            </span>
          )
        ) : canManage ? (
          <button onClick={onConnect} disabled={busy} className={`${btn} border-ca-primary bg-ca-primary text-white hover:opacity-90`}>
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />} Connect
          </button>
        ) : (
          <span className="text-[11px] font-ui uppercase tracking-wide text-muted-foreground px-1 py-1.5">Not connected</span>
        )}
      </div>
    </div>
  );
}