import { base44 } from "@/api/base44Client";
import { applyTierOverrides } from "@/lib/accessControl";
import { applyPlanPricing } from "@/lib/plans";

let loaded = false;

// Tier configuration set by the admin in Tier Management (which route needs
// which plan, plan prices, referral commissions). Applied once per session at
// boot so every user's gating/pricing reflects the admin's settings.
export async function loadTierConfig(force = false) {
  if (loaded && !force) return;
  loaded = true;
  try {
    const rows = await base44.entities.TierConfig.filter({ key: "global" });
    const cfg = (rows || [])[0];
    if (cfg) {
      applyTierOverrides(cfg.route_overrides);
      applyPlanPricing({ prices: cfg.plan_prices, commissions: cfg.commission_pcts });
    }
  } catch {}
}