export const PLANS = [
  {
    name: "Free",
    key: "free",
    monthlyPrice: 0,
    annualPrice: 0,
    deckLimit: 1,
    pipelineLimit: 1,
    commissionPct: 10,
    // Extra accounts this plan can add (beyond the owner). -1 = unlimited.
    extraSeats: -1,
    features: [
      "Full Dashboard with live metrics & AI briefing",
      "1 Presentation Deck (all deck features)",
      "Basic Analytics & deck view tracking",
      "Accounts & Contacts management",
      "Deals Pipeline (1 pipeline)",
      "Documents & Media Library",
      "Multiple free accounts — add as many as you like",
      "10% Monthly Referral Commission",
      "Community support",
    ],
    color: "border-border",
    badge: null,
    cta: "Start Free",
    icon: "🚀",
  },
  {
    name: "Bronze",
    key: "starter",
    monthlyPrice: 19,
    annualPrice: 15,
    deckLimit: 5,
    pipelineLimit: 3,
    commissionPct: 19,
    extraSeats: 1,
    features: [
      "Everything in Free",
      "5 Presentation Decks",
      "Call List & Calling Sessions",
      "Email Templates & Automations",
      "Visual Workflow Builder",
      "Google Calendar Integration",
      "Full Analytics & CRM Lead Tracking",
      "Today Review Queue & Week Planner",
      "Eligible for Team Membership",
      "Add 1 extra Bronze-level account",
      "19% Monthly Referral Commission",
    ],
    color: "border-amber-500",
    badge: null,
    cta: "Choose Bronze",
    icon: "🥉",
  },
  {
    name: "Silver",
    key: "pro",
    monthlyPrice: 49,
    annualPrice: 39,
    deckLimit: 20,
    pipelineLimit: 10,
    commissionPct: 30,
    extraSeats: 2,
    features: [
      "Everything in Bronze",
      "20 Presentation Decks",
      "Smart Forms (Google Forms integration)",
      "Meta & Google Ads Integration",
      "Social Media Management",
      "SMS / Text Integration",
      "Listings & Reviews Management",
      "Multiple Pipelines",
      "Add 2 extra Silver-level accounts",
      "30% Monthly Referral Commission",
    ],
    color: "border-slate-400",
    badge: "Most Popular",
    cta: "Choose Silver",
    icon: "🥈",
  },
  {
    name: "Gold",
    key: "unlimited",
    monthlyPrice: 99,
    annualPrice: 79,
    deckLimit: -1,
    pipelineLimit: -1,
    commissionPct: 50,
    extraSeats: 3,
    features: [
      "Everything in Silver",
      "Unlimited Presentation Decks",
      "AI Workforce & AI Task Delegation",
      "AI Tools & AI Coach",
      "Advanced Tracking & Data Explorer",
      "Your own lead-capture landing pages — commune.town/u/yourname",
      "Priority Support",
      "Full Platform Access — everything unlocked",
      "Add 3 extra Gold-level accounts",
      "50% Monthly Referral Commission",
    ],
    color: "border-yellow-400",
    badge: "Best Value",
    cta: "Choose Gold",
    icon: "🥇",
  },
  {
    name: "Team",
    key: "team",
    monthlyPrice: 499,
    annualPrice: 399,
    deckLimit: -1,
    pipelineLimit: -1,
    commissionPct: 50,
    extraSeats: 100,
    features: [
      "Everything in Gold",
      "Up to 100 Team Members — more with custom pricing",
      "Shared Workspace (email, social, contacts, CRM)",
      "Per-User Tool Access Control by Admin",
      "Team Chat & Collaboration",
      "Usage Credits Included (AI, email, SMS)",
      "Dedicated Support",
      "50% Monthly Referral Commission",
    ],
    color: "border-primary",
    badge: "Teams",
    cta: "Choose Team",
    icon: "👥",
  },
];

export const PLAN_DISPLAY_NAMES = {
  free: "Free",
  starter: "Bronze",
  pro: "Silver",
  unlimited: "Gold",
  team: "Team",
};

export const REFERRAL_DISCOUNT_PCT = 30;
export const REFERRAL_FREE_THRESHOLD = 4;
export const TEAM_COMMISSION_PCT = 50;
export const REFERRAL_PAYOUT_THRESHOLD = 100;

export const getPlanByKey = (key) => PLANS.find(p => p.key === key) || PLANS[0];

export const getDeckLimit = (planKey) => {
  const plan = getPlanByKey(planKey);
  return plan?.deckLimit ?? 1;
};

export const getPipelineLimit = (planKey) => {
  const plan = getPlanByKey(planKey);
  return plan?.pipelineLimit ?? 1;
};

export const getCommissionPct = (planKey) => {
  const plan = getPlanByKey(planKey);
  return plan?.commissionPct ?? 0;
};

export const getExtraSeats = (planKey) => {
  const plan = getPlanByKey(planKey);
  return plan?.extraSeats ?? -1;
};

// Admin pricing overrides (set in Tier Management) — mutates the live PLANS
// array in place so pricing/commission UI picks the change up.
export function applyPlanPricing({ prices = {}, commissions = {} } = {}) {
  PLANS.forEach(p => {
    if (prices[p.key]?.monthly != null) p.monthlyPrice = Number(prices[p.key].monthly);
    if (prices[p.key]?.annual != null) p.annualPrice = Number(prices[p.key].annual);
    if (commissions[p.key] != null) p.commissionPct = Number(commissions[p.key]);
  });
}

// Monthly usage credits included per plan (AI calls, emails, SMS)
export const PLAN_CREDITS = {
  free: 50,
  starter: 500,
  pro: 2000,
  unlimited: 10000,
  team: 50000,
};