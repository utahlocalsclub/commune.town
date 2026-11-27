import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Check, Crown, Users, Gift, ArrowLeft, Loader2, Eye, Lock, Shield, Info, TrendingUp } from "lucide-react";
import { PLANS, PLAN_DISPLAY_NAMES, REFERRAL_FREE_THRESHOLD, REFERRAL_PAYOUT_THRESHOLD, getCommissionPct } from "@/lib/plans";
import { getPlanAccessSummary, isUserAdmin, ROUTE_ACCESS } from "@/lib/accessControl";
import { loadTierConfig } from "@/lib/tierConfig";
import InfoEye from "@/components/InfoEye";
import { getFeatureInfo } from "@/lib/featureDescriptions";

export default function Pricing() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [annual, setAnnual] = useState(false);
  const [redirecting, setRedirecting] = useState(null);

  // Load the admin's tier overrides so the eye popovers show live section access.
  useEffect(() => { loadTierConfig(); }, []);

  const startCheckout = async (plan) => {
    setRedirecting(plan.key);
    try {
      const res = await base44.functions.invoke("create-checkout", {
        plan_key: plan.key,
        billing_cycle: annual ? "annual" : "monthly",
        email: user?.email,
      });
      if (res.data?.redirect_url) {
        window.location.href = res.data.redirect_url;
      } else {
        alert(res.data?.error || "Failed to start checkout. Please try again.");
        setRedirecting(null);
      }
    } catch (err) {
      alert(err?.response?.data?.error || "Checkout failed. Please try again.");
      setRedirecting(null);
    }
  };

  const myPlanName = user?.plan ? (PLAN_DISPLAY_NAMES[user.plan] || "Free") : "Free";
  const myCommission = getCommissionPct(user?.plan || "free");
  const teamExample = Math.round(499 * myCommission / 100);

  return (
    <div className="p-6 space-y-6 max-w-6xl mx-auto">
      <button onClick={() => navigate(-1)} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <div className="text-center">
        <h1 className="text-4xl font-syne font-bold">Plans & Pricing</h1>
        <p className="text-muted-foreground mt-2 max-w-xl mx-auto">Choose the plan that fits your business. Upgrade, downgrade, or cancel anytime.</p>
      </div>

      {/* Admins automatically have every plan's capabilities plus more */}
      {isUserAdmin(user) && (
        <div className="bg-yellow-100 dark:bg-yellow-950/30 border border-yellow-300 dark:border-yellow-800 rounded-2xl px-4 py-3 flex items-center gap-3 justify-center">
          <Shield className="w-5 h-5 text-yellow-600 flex-shrink-0" />
          <p className="text-sm text-yellow-700 dark:text-yellow-400"><span className="font-semibold">You're an admin</span> — every plan and every section is already unlocked for you, no matter which plan shows below.</p>
        </div>
      )}

      {/* YOUR plan + YOUR referral rate — crystal clear this is specific to the logged-in user */}
      {user && !isUserAdmin(user) && (
        <div className="bg-gradient-to-r from-primary/15 via-purple-500/10 to-green-500/10 rounded-2xl p-5 border border-primary/25">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0">
              <Crown className="w-6 h-6 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="font-semibold">You're on the {myPlanName} plan — <span className="text-primary">your</span> referral rate is {myCommission}%</p>
              <p className="text-sm text-muted-foreground mt-1">That {myCommission}% is <span className="font-semibold">yours specifically because of your specific plan</span> — and it grows automatically as your referrals upgrade your plan (up to Gold).</p>
              <div className="mt-2 bg-card/70 rounded-xl border border-border px-3 py-2 text-sm">
                <p className="flex items-center gap-1.5 font-medium"><TrendingUp className="w-4 h-4 text-green-500" /> Refer just ONE $499/mo Team customer and you earn <span className="text-green-600 font-bold">${teamExample}/mo</span> — every month they pay.</p>
                <p className="text-xs text-muted-foreground mt-1">You're not just subscribing — you can genuinely earn money by helping other people (and their businesses) win with better digital tools. Once you're making more than ${REFERRAL_PAYOUT_THRESHOLD}/mo in commissions, we start paying you out.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Referral program — the full story */}
      <div className="bg-gradient-to-r from-primary/10 to-green-500/10 rounded-2xl p-5 border border-primary/20">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center flex-shrink-0">
            <Gift className="w-6 h-6 text-primary" />
          </div>
          <div>
            <p className="font-semibold">Earn every month with referrals — starting on Free</p>
            <p className="text-sm text-muted-foreground">Start on the Free plan and earn <span className="font-semibold text-foreground">10% back every month</span> that a person you referred pays their bill. Refer a $499/mo Team plan, for example, and Free earns ~$50/mo — every single month. Refer {REFERRAL_FREE_THRESHOLD} people on your same plan and your plan is <span className="font-semibold text-green-600">FREE</span>.</p>
          </div>
        </div>
        <ul className="text-xs text-muted-foreground mt-3 space-y-1 pl-14">
          <li>· Referral commissions automatically bump your plan up to the next tier, all the way up to Gold.</li>
          <li>· Payouts start once you earn more than ${REFERRAL_PAYOUT_THRESHOLD}/mo in commissions.</li>
          <li>· If your referral pays annually, your commission is half the monthly rate — but you get a big chunk of it up front.</li>
          <li className="italic">The referral program is in testing and details may change.</li>
        </ul>
      </div>

      {/* Billing toggle */}
      <div className="flex items-center justify-center gap-4">
        <span className={`text-sm font-medium ${!annual ? "text-foreground" : "text-muted-foreground"}`}>Monthly</span>
        <button onClick={() => setAnnual(a => !a)} className={`relative w-12 h-6 rounded-full transition-colors ${annual ? "bg-primary" : "bg-muted"}`}>
          <span className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white shadow transition-transform ${annual ? "translate-x-6" : ""}`} />
        </button>
        <span className={`text-sm font-medium ${annual ? "text-foreground" : "text-muted-foreground"}`}>Annual <span className="text-green-600 font-semibold text-xs ml-1">Save up to 34%</span></span>
      </div>

      {/* Plan cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {PLANS.map(plan => {
          const price = annual ? plan.annualPrice : plan.monthlyPrice;
          const savePct = plan.monthlyPrice > 0 ? Math.round((1 - plan.annualPrice / plan.monthlyPrice) * 100) : 0;
          const isCurrent = user?.plan === plan.key;
          return (
            <div key={plan.key} className={`bg-card rounded-2xl p-5 border-2 ${plan.color} relative flex flex-col ${isCurrent ? "ring-2 ring-primary ring-offset-2 ring-offset-background bg-primary/5" : ""}`}>
              {plan.badge && <span className="absolute -top-3 left-1/2 -translate-x-1/2 text-xs px-3 py-1 bg-primary text-white rounded-full font-semibold whitespace-nowrap">{plan.badge}</span>}
              {isCurrent && <span className="absolute -top-3 right-3 text-xs px-3 py-1 bg-green-500 text-white rounded-full font-semibold">Your Plan</span>}
              <div className="mb-4">
                <h3 className="font-syne font-bold text-lg">{plan.name}</h3>
                <div className="flex items-baseline gap-0.5 mt-1">
                  <span className="text-2xl font-bold">{price === 0 ? "Free" : `$${price}`}</span>
                  {price > 0 && <span className="text-muted-foreground text-sm">/mo</span>}
                </div>
                {annual && savePct > 0 && <span className="inline-block mt-1 text-xs font-semibold text-green-600 bg-green-50 border border-green-200 px-2 py-0.5 rounded-full">{savePct}% off</span>}
                {annual && price > 0 && <p className="text-xs text-muted-foreground mt-0.5">Billed ${price * 12}/yr</p>}
                <p className="text-[11px] font-medium text-primary mt-1 flex items-center gap-1">
                  <Gift className="w-3 h-3" /> {plan.commissionPct}% monthly referral commission
                </p>
              </div>
              <ul className="space-y-2 flex-1 mb-4">
                {plan.features.map(f => (
                  <li key={f} className="flex items-start gap-2 text-xs text-muted-foreground">
                    <Check className="w-3.5 h-3.5 text-green-500 flex-shrink-0 mt-0.5" />
                    <span className="flex-1">{f}</span>
                    <InfoEye description={getFeatureInfo(f)} title={f} className="mt-0.5" />
                  </li>
                ))}
              </ul>
              <PlanAccessEye plan={plan} />
              <button
                disabled={isCurrent || plan.key === "free" || redirecting === plan.key}
                onClick={() => plan.key !== "free" && !isCurrent && startCheckout(plan)}
                className={`w-full py-2 rounded-xl text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${isCurrent || plan.key === "free" ? "bg-muted text-muted-foreground cursor-not-allowed" : "bg-primary text-white hover:bg-primary/90"}`}
              >
                {redirecting === plan.key ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Redirecting…</> : isCurrent ? "Current Plan" : plan.key === "free" ? "Free" : `Upgrade to ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Team plan details */}
      <div className="bg-gradient-to-r from-primary/10 to-purple-500/10 rounded-2xl p-6 border border-primary/20">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center">
            <Users className="w-5 h-5 text-primary" />
          </div>
          <h3 className="font-syne font-bold text-xl">Team Plan — $499/mo ($399/mo billed annually)</h3>
        </div>
        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <p className="text-sm text-muted-foreground mb-3">Build a team and earn while you grow. The Team Leader pays $499/mo and earns <span className="font-semibold text-primary">50% commission</span> on every team member's plan.</p>
            <ul className="space-y-2">
              <li className="flex items-start gap-2 text-sm"><Check className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" /> Up to 100 team members — the limit stops at 100; reach out for custom pricing beyond that</li>
              <li className="flex items-start gap-2 text-sm"><Check className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" /> 10 Gold members paying monthly covers the entire Team Plan</li>
              <li className="flex items-start gap-2 text-sm"><Check className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" /> Shared Team Commune.town workspace with all team data</li>
              <li className="flex items-start gap-2 text-sm"><Check className="w-4 h-4 text-green-500 flex-shrink-0 mt-0.5" /> Each member keeps their personal Commune.town too</li>
            </ul>
          </div>
          <div className="bg-primary/5 rounded-xl p-4 border border-primary/20">
            <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Example</p>
            <p className="text-sm">If you have 10 Gold members paying $99/mo each, you earn <span className="font-semibold text-primary">$495/mo</span> in commission — nearly covering your entire $499 Team Plan.</p>
            <p className="text-sm mt-2">Refer 4 people on the same plan? <span className="font-semibold text-green-600">Your personal plan is free.</span></p>
          </div>
        </div>
        {user?.plan !== "team" && (
          <button onClick={() => startCheckout(PLANS.find(p => p.key === "team"))} disabled={redirecting === "team"} className="mt-4 flex items-center gap-2 bg-primary text-white px-6 py-2.5 rounded-xl font-medium hover:bg-primary/90 transition-all disabled:opacity-50">
            {redirecting === "team" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crown className="w-4 h-4" />} Start Team Plan
          </button>
        )}
      </div>

      {/* Integrated-systems note */}
      <div className="bg-muted/40 border border-border rounded-2xl p-5 flex items-start gap-3">
        <Info className="w-5 h-5 text-muted-foreground flex-shrink-0 mt-0.5" />
        <p className="text-sm text-muted-foreground">
          Commune.town plugs into <span className="font-semibold text-foreground">a lot of integrated systems</span> — AI, email, SMS, calendars, social, ads, and more — and as your plan price increases, our cost to run those tools increases too. We may need to adjust certain pricing, features, or capabilities as we go down the road and see how people use the system. We'll always give you notice first.
        </p>
      </div>
    </div>
  );
}

// The little eye on each plan card — click it to see exactly which sections of
// the site this plan unlocks and which stay locked.
function PlanAccessEye({ plan }) {
  const [open, setOpen] = useState(false);
  const { unlocked, locked } = getPlanAccessSummary(plan.key, ROUTE_ACCESS);
  return (
    <div className="mb-4">
      <button onClick={() => setOpen(o => !o)} className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground hover:text-primary">
        <Eye className="w-3.5 h-3.5" /> What this plan unlocks
      </button>
      {open && (
        <div className="mt-2 p-2.5 bg-muted/50 rounded-lg border border-border text-left">
          <div className="max-h-44 overflow-y-auto space-y-1 mb-2">
            {unlocked.map(u => (
              <p key={u.route} className="flex items-center gap-1.5 text-[11px]"><Check className="w-3 h-3 text-green-500 flex-shrink-0" />{u.label}</p>
            ))}
          </div>
          {locked.length > 0 && (
            <>
              <p className="text-[10px] font-semibold text-muted-foreground uppercase mb-1">Not included</p>
              <div className="max-h-32 overflow-y-auto space-y-1">
                {locked.map(u => (
                  <p key={u.route} className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><Lock className="w-3 h-3 flex-shrink-0" />{u.label}</p>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}