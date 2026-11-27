import { Link } from "react-router-dom";
import { Lock, ArrowRight, Check, Sparkles } from "lucide-react";
import { PLAN_DISPLAY_NAMES } from "@/lib/plans";
import { getPlanDisplayName } from "@/lib/accessControl";

export default function LockedFeature({ requiredPlan, featureName }) {
  const planName = getPlanDisplayName(requiredPlan);

  const benefits = {
    starter: [
      "Call List & Calling Sessions",
      "Email Templates & Automations",
      "Workflow Builder",
      "Google Calendar Sync",
      "5 Decks & Full Analytics",
    ],
    pro: [
      "20 Decks",
      "Smart Forms (Google Forms)",
      "Meta & Google Ads",
      "Social Media Management",
      "SMS Integration",
    ],
    unlimited: [
      "Unlimited Decks",
      "AI Workforce & AI Tools",
      "AI Task Delegation",
      "Advanced Tracking",
      "Full Platform Access",
    ],
    team: [
      "Up to 100 Team Members",
      "Shared Workspace",
      "Per-User Access Control",
      "Team Chat",
      "Everything in Gold",
    ],
  };

  const planBenefits = benefits[requiredPlan] || [];

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card rounded-2xl border border-border shadow-xl p-8 text-center">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Lock className="w-8 h-8 text-primary" />
        </div>
        <h2 className="font-syne font-bold text-2xl mb-2">{featureName || "This Feature"} Requires {planName}</h2>
        <p className="text-muted-foreground text-sm mb-6">
          You're on the Free plan. Upgrade to <span className="font-semibold text-foreground">{planName}</span> to unlock this and more.
        </p>

        {planBenefits.length > 0 && (
          <div className="bg-muted/30 rounded-xl p-4 mb-6 text-left">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">What you'll get:</p>
            <ul className="space-y-2">
              {planBenefits.map((b, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <Check className="w-4 h-4 text-emerald-500 flex-shrink-0 mt-0.5" />
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Link to="/pricing" className="flex items-center justify-center gap-2 bg-primary text-white px-6 py-3 rounded-xl text-sm font-semibold hover:bg-primary/90 transition-all">
            <Sparkles className="w-4 h-4" /> View Plans & Upgrade <ArrowRight className="w-4 h-4" />
          </Link>
          <Link to="/dashboard" className="text-sm text-muted-foreground hover:text-foreground transition-colors">
            Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}