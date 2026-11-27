import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Gift, Copy, Check, Users, DollarSign, Crown, Sparkles } from "lucide-react";

export default function Referrals() {
  const { user } = useAuth();
  const [referrals, setReferrals] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [code, setCode] = useState(user?.referral_code || "");

  useEffect(() => {
    if (user && !user.referral_code) {
      const newCode = `SHQ-${user.full_name?.replace(/\s+/g, "").toUpperCase().substring(0, 6)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
      base44.auth.updateMe({ referral_code: newCode });
      setCode(newCode);
    }
    Promise.all([
      base44.entities.Referral.filter({ referrer_id: user?.id }, "-created_date"),
      base44.functions.invoke("referralProcessing", { action: "get_referral_stats" }).catch(() => null),
    ]).then(([data, statsRes]) => {
      setReferrals(data);
      if (statsRes?.data) setStats(statsRes.data);
      setLoading(false);
    });
  }, [user]);

  const referralUrl = `${window.location.origin}?ref=${code}`;

  const copyCode = () => {
    navigator.clipboard.writeText(referralUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const totalEarned = stats?.totalEarned || 0;
  const paidOut = stats?.paidOut || 0;
  const pendingEarnings = stats?.pendingEarnings || 0;
  const activeReferrals = stats?.activeReferrals || 0;
  const referralsUntilFree = stats?.referralsUntilFree || 4;
  const isTeamLeader = stats?.isTeamLeader;

  return (
    <div className="p-6 space-y-8 max-w-4xl mx-auto">
      <div>
        <h1 className="text-3xl font-syne font-bold">Referral Program</h1>
        <p className="text-muted-foreground mt-1">
          {isTeamLeader
            ? "As a Team Leader, you earn 50% commission on every team member's plan."
            : "Share your link, earn 30% per referral, and get your plan FREE after 4 referrals."}
        </p>
      </div>

      {/* Hero card */}
      <div className="bg-gradient-to-br from-primary to-purple-500/70 rounded-3xl p-8 text-white">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Gift className="w-5 h-5" />
              <span className="font-semibold text-white/80 text-sm">Your Referral Link</span>
            </div>
            <p className="font-syne font-bold text-2xl mb-4">
              {isTeamLeader ? "50% Team Commission 🏆" : "30% Off + Free Plan at 4 🎉"}
            </p>
            <p className="text-white/70 text-sm max-w-md">
              {isTeamLeader
                ? "When team members sign up via your link and purchase any plan, you earn 50% of their subscription — every month."
                : "When someone signs up with your link, they get 30% off. You earn 30% commission. Refer 4 people on your plan and your plan is FREE."}
            </p>
          </div>
          <div className="flex-shrink-0 text-center">
            <p className="text-white/60 text-xs mb-1">Your code</p>
            <p className="font-mono font-bold text-3xl tracking-wider">{code || "Generating..."}</p>
          </div>
        </div>
        <div className="mt-6 flex items-center gap-2 bg-white/20 rounded-xl p-3 backdrop-blur-sm">
          <span className="text-sm text-white/80 flex-1 truncate font-mono">{referralUrl}</span>
          <button onClick={copyCode} className="flex items-center gap-1.5 bg-white text-primary text-sm font-medium px-4 py-2 rounded-lg hover:bg-white/90 transition-colors flex-shrink-0">
            {copied ? <><Check className="w-4 h-4" /> Copied!</> : <><Copy className="w-4 h-4" /> Copy Link</>}
          </button>
        </div>
      </div>

      {/* Free plan progress (personal only) */}
      {!isTeamLeader && (
        <div className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950/20 dark:to-emerald-950/20 rounded-2xl p-5 border border-green-200 dark:border-green-900">
          <div className="flex items-center gap-3 mb-3">
            <Crown className="w-5 h-5 text-green-600" />
            <p className="font-semibold text-green-700 dark:text-green-400">Free Plan Progress</p>
          </div>
          <div className="flex items-center gap-2 mb-2">
            {[1, 2, 3, 4].map(n => (
              <div key={n} className={`flex-1 h-3 rounded-full ${n <= activeReferrals ? "bg-green-500" : "bg-green-200 dark:bg-green-900"}`} />
            ))}
          </div>
          <p className="text-sm text-green-700 dark:text-green-400">
            {referralsUntilFree === 0
              ? "🎉 Your plan is FREE! You've referred 4+ people."
              : `${activeReferrals} of 4 referrals — refer ${referralsUntilFree} more for a FREE plan!`}
          </p>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Active Referrals", value: activeReferrals, icon: Users, color: "text-blue-500 bg-blue-50" },
          { label: "Pending Earnings", value: `$${pendingEarnings.toFixed(2)}`, icon: DollarSign, color: "text-yellow-500 bg-yellow-50" },
          { label: "Total Earned", value: `$${totalEarned.toFixed(2)}`, icon: Gift, color: "text-green-500 bg-green-50" },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-card rounded-2xl p-5 border border-border shadow-sm text-center">
            <div className={`w-10 h-10 rounded-xl ${color} flex items-center justify-center mx-auto mb-3`}>
              <Icon className="w-5 h-5" />
            </div>
            <p className="text-xl font-syne font-bold">{loading ? "—" : value}</p>
            <p className="text-xs text-muted-foreground mt-1">{label}</p>
          </div>
        ))}
      </div>

      {/* How it works */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
        <h2 className="font-syne font-bold text-lg mb-5">How It Works</h2>
        <div className="grid sm:grid-cols-3 gap-4">
          {(isTeamLeader ? [
            { step: "1", title: "Share Team Link", desc: "Share your team referral link with potential team members." },
            { step: "2", title: "They Join & Subscribe", desc: "When they sign up and purchase any plan (Bronze+), it's tracked automatically." },
            { step: "3", title: "You Earn 50%", desc: "You receive 50% of their monthly subscription — every month they stay subscribed." },
          ] : [
            { step: "1", title: "Share Your Link", desc: "Share your unique referral link. They get 30% off their plan." },
            { step: "2", title: "They Sign Up", desc: "When someone clicks your link and purchases any plan, you earn 30% commission." },
            { step: "3", title: "4 = FREE Plan", desc: "Refer 4 people on your plan and your plan becomes completely free." },
          ]).map(({ step, title, desc }) => (
            <div key={step} className="text-center">
              <div className="w-10 h-10 rounded-full bg-primary/10 text-primary font-syne font-bold text-lg flex items-center justify-center mx-auto mb-3">{step}</div>
              <h3 className="font-semibold text-sm mb-1">{title}</h3>
              <p className="text-xs text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Referral history */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-sm">
        <h2 className="font-syne font-bold text-lg mb-4">Referral History</h2>
        {loading ? (
          <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-12 bg-muted rounded-xl animate-pulse" />)}</div>
        ) : referrals.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            <Gift className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">No referrals yet. Share your link to start earning!</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Email</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Status</th>
                  <th className="text-left text-xs font-semibold text-muted-foreground pb-3">Plan</th>
                  <th className="text-right text-xs font-semibold text-muted-foreground pb-3">Commission</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {referrals.map(r => (
                  <tr key={r.id}>
                    <td className="py-3 text-sm">{r.referred_email || "—"}</td>
                    <td className="py-3">
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                        r.status === "paid_out" ? "bg-green-100 text-green-700" :
                        r.status === "paid" ? "bg-blue-100 text-blue-700" :
                        r.status === "signed_up" ? "bg-purple-100 text-purple-700" :
                        "bg-gray-100 text-gray-600"
                      }`}>{r.status}</span>
                    </td>
                    <td className="py-3 text-sm capitalize">{r.plan_purchased || "—"}</td>
                    <td className="py-3 text-right text-sm font-semibold">${(r.commission_amount || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}