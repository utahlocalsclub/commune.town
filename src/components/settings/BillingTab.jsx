import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { CreditCard, Check, Crown, ArrowRight, Loader2, AlertTriangle, X } from "lucide-react";
import { PLAN_DISPLAY_NAMES } from "@/lib/plans";
import PaymentMethodsPanel from "./PaymentMethodsPanel";

// Billing & Current Plan — shared by the Settings page and the Account page's
// "Current Plan" tab, so both always show the same information.
export default function BillingTab() {
  const { user } = useAuth();
  const [subStatus, setSubStatus] = useState(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);

  useEffect(() => {
    base44.functions.invoke("manage-subscription", { action: "get_status" })
      .then(res => setSubStatus(res.data))
      .catch(() => setSubStatus({ status: "none", plan: user?.plan }));
  }, [user]);

  return (
    <div className="space-y-6">
      {/* Current plan card */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm flex items-center gap-4">
        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
          <Crown className="w-6 h-6 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold">Current Plan: <span className="text-primary capitalize">{PLAN_DISPLAY_NAMES[user?.plan] || "Free"}</span></p>
          <p className="text-sm text-muted-foreground">
            {subStatus?.status === "active" ? "Subscription active" : subStatus?.status === "pending" ? "Payment confirming…" : subStatus?.status === "canceled" ? "Subscription canceled — access ends at billing cycle end" : subStatus?.status === "expired" ? "Subscription expired" : "No active subscription"}
          </p>
        </div>
        <Link to="/pricing" className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-all flex-shrink-0">
          View Plans <ArrowRight className="w-4 h-4" />
        </Link>
      </div>

      {/* Payment methods — current method + add new */}
      <PaymentMethodsPanel />

      {/* Subscription management */}
      {user?.plan !== "free" && user?.subscription_id && (
        <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-muted-foreground" />
            <h3 className="font-syne font-bold">Subscription Management</h3>
          </div>
          <div className="grid sm:grid-cols-2 gap-3 text-sm">
            <div className="bg-muted/50 rounded-xl p-3">
              <p className="text-xs text-muted-foreground">Status</p>
              <p className="font-semibold capitalize">{subStatus?.status || "active"}</p>
            </div>
            <div className="bg-muted/50 rounded-xl p-3">
              <p className="text-xs text-muted-foreground">Subscription ID</p>
              <p className="font-mono text-xs truncate">{user.subscription_id}</p>
            </div>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowCancelConfirm(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium text-destructive border border-destructive/30 hover:bg-destructive/10 transition-all"
            >
              Cancel Subscription
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Soft cancel keeps your plan active until the end of the current billing cycle, then reverts to Free. You won't be charged again.
          </p>
        </div>
      )}

      {/* No subscription */}
      {user?.plan === "free" && (
        <div className="bg-gradient-to-r from-primary/5 to-purple-500/5 rounded-2xl p-5 border border-primary/20 text-center">
          <p className="text-sm text-muted-foreground mb-3">You're on the Free plan. Upgrade to unlock more decks, advanced analytics, automations, and AI tools.</p>
          <Link to="/pricing" className="inline-flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-xl font-medium hover:bg-primary/90">
            <Crown className="w-4 h-4" /> Upgrade Now
          </Link>
        </div>
      )}

      {/* Cancel confirmation modal */}
      {showCancelConfirm && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border">
            <div className="flex items-center justify-between p-5 border-b border-border">
              <h3 className="font-syne font-bold flex items-center gap-2"><AlertTriangle className="w-5 h-5 text-destructive" /> Cancel Subscription?</h3>
              <button onClick={() => setShowCancelConfirm(false)} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-sm text-muted-foreground">Your <span className="font-semibold text-foreground">{PLAN_DISPLAY_NAMES[user?.plan]}</span> plan will remain active until the end of your current billing cycle, then revert to Free.</p>
              <p className="text-sm text-muted-foreground">You'll lose access to premium features at that time, but your data is always preserved.</p>
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowCancelConfirm(false)} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Keep Plan</button>
                <button
                  onClick={async () => {
                    setCancelLoading(true);
                    try {
                      await base44.functions.invoke("manage-subscription", { action: "cancel" });
                      setShowCancelConfirm(false);
                      const res = await base44.functions.invoke("manage-subscription", { action: "get_status" });
                      setSubStatus(res.data);
                    } catch (err) {
                      alert(err?.response?.data?.error || "Failed to cancel. Please try again.");
                    } finally {
                      setCancelLoading(false);
                    }
                  }}
                  disabled={cancelLoading}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-destructive text-white text-sm font-medium hover:bg-destructive/90 disabled:opacity-50"
                >
                  {cancelLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Confirm Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}