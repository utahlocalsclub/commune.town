import { getUserPlan, isUserAdmin, getPlanAccessSummary } from "./accessControl";
import { PLANS } from "./plans";

// Plan gate for N.A.O.M.I. — the site's official AI. A compact ACCESS CONTEXT
// block injected with every message sent to a built-in agent's conversation,
// so she always knows exactly what THIS user's plan includes. She helps only
// as far as the user's plan allows, points them to upgrade when they ask for
// more, and fully supports the same features the moment they've upgraded.
export function getPlanGateContext(user) {
  if (!user) return "";
  if (isUserAdmin(user)) {
    return "\n\n[ACCESS CONTEXT] This user is a site admin — full access to every feature on the site.";
  }
  const planKey = getUserPlan(user);
  const plan = PLANS.find(p => p.key === planKey) || PLANS[0];
  const { unlocked, locked } = getPlanAccessSummary(planKey);
  const allowed = unlocked.map(u => u.label).join(", ") || "none";
  const lockedList = locked.map(l => l.label).join(", ") || "none — every feature is included";
  return `\n\n[ACCESS CONTEXT — authoritative, set by the site, refreshed every message] The user is on the ${plan.name} plan.
Features their plan INCLUDES: ${allowed}.
Features their plan DOES NOT include: ${lockedList}.
RULES: (1) Only help with, navigate to, and use tools for features in the INCLUDES list. (2) If they ask for anything in the DOES-NOT-INCLUDE list, do not do it and never say it's broken — tell them warmly it's part of a higher plan and they can unlock it by upgrading, and end your reply with [[NAOMI:{"action":"navigate","path":"/pricing"}]]. (3) The moment a later message's ACCESS CONTEXT shows a feature is included, support it fully.`;
}