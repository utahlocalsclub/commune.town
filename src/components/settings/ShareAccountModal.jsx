import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { AlertTriangle, Eye, PenLine, Users, X, Loader2 } from "lucide-react";

// Share one connected account with your team. Each member gets Read (view
// synced data) or Read & Write (also send/post on the account's behalf).
// The warning is always shown before sharing — no one ever sees credentials.
export default function ShareAccountModal({ service, team, share, userEmail, accountLabel, onSaved, onClose }) {
  const [access, setAccess] = useState(() => {
    const map = {};
    (team.member_ids || []).forEach((id, i) => {
      const email = (team.member_emails || [])[i] || "";
      if (id && email && email !== userEmail) {
        const existing = (share?.member_access || []).find(m => m.user_id === id);
        map[id] = existing?.access || "read";
      }
    });
    return map;
  });
  const [saving, setSaving] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [error, setError] = useState("");

  const members = (team.member_ids || [])
    .map((id, i) => ({ id, email: (team.member_emails || [])[i] || "" }))
    .filter(m => m.id && m.email && m.email !== userEmail);

  const setMember = (id, level) => setAccess(a => ({ ...a, [id]: level }));

  const handleSave = async () => {
    setSaving(true);
    setError("");
    try {
      const memberAccess = members.map(m => ({ user_id: m.id, access: access[m.id] || "read" }));
      await base44.functions.invoke("teamAccountSharing", {
        action: "save",
        service: service.type,
        member_access: memberAccess,
        account_label: accountLabel || "",
      });
      onSaved();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to save sharing settings");
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async () => {
    if (!confirm("Stop sharing this account with your team? Members will lose access.")) return;
    setRevoking(true);
    try {
      await base44.functions.invoke("teamAccountSharing", { action: "revoke", service: service.type });
      onSaved();
    } catch (err) {
      setError(err?.response?.data?.error || err?.message || "Failed to stop sharing");
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border max-h-[85vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
              <Users className="w-4.5 h-4.5 text-primary" />
            </div>
            <div>
              <h3 className="font-syne font-bold">Share {service.label} with {team.name}</h3>
              <p className="text-xs text-muted-foreground">{accountLabel ? `Account: ${accountLabel}` : "Choose each member's access"}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        {/* Sharing warning — always visible before sharing */}
        <div className="flex items-start gap-2.5 m-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <p className="text-xs leading-relaxed">
            <b>Sharing gives your teammates access to use this account through the app.</b> Read = view data pulled from it. Read &amp; Write = send emails, post, and act on this account's behalf. They never see your password and can't disconnect your account — you can stop sharing anytime.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto px-5 space-y-2">
          {members.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">No other members in this team yet — invite teammates from the Team page first.</p>
          ) : members.map(m => (
            <div key={m.id} className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-border">
              <p className="text-sm truncate flex-1 min-w-0">{m.email}</p>
              <div className="flex rounded-lg overflow-hidden border border-border flex-shrink-0">
                <button
                  type="button"
                  onClick={() => setMember(m.id, "read")}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium transition-colors ${access[m.id] !== "write" ? "bg-primary text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}
                  title="Can view data pulled from this account"
                >
                  <Eye className="w-3 h-3" /> Read
                </button>
                <button
                  type="button"
                  onClick={() => setMember(m.id, "write")}
                  className={`flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border-l border-border transition-colors ${access[m.id] === "write" ? "bg-primary text-white" : "bg-card text-muted-foreground hover:bg-muted"}`}
                  title="Can also send emails, post, and act on this account's behalf"
                >
                  <PenLine className="w-3 h-3" /> Read &amp; Write
                </button>
              </div>
            </div>
          ))}
        </div>

        {error && <p className="px-5 pb-2 text-xs text-destructive">{error}</p>}

        <div className="flex gap-2 p-4 border-t border-border">
          {share?.active && (
            <button onClick={handleRevoke} disabled={revoking} className="px-4 py-2.5 rounded-xl text-sm font-medium text-destructive border border-destructive/30 hover:bg-destructive/10 disabled:opacity-50">
              {revoking ? <Loader2 className="w-4 h-4 animate-spin" /> : "Stop Sharing"}
            </button>
          )}
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={saving || members.length === 0} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Save Sharing
          </button>
        </div>
      </div>
    </div>
  );
}