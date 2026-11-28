import { PLAN_DISPLAY_NAMES } from "./plans";

// Tier hierarchy: higher = more access
export const PLAN_HIERARCHY = {
  free: 0,
  starter: 1,
  pro: 2,
  unlimited: 3,
  team: 4,
};

// Route prefix → minimum required plan key
export const ROUTE_ACCESS = {
  "/dashboard": "free",
  "/activities": "free",
  "/decks": "free",
  "/slide-links": "free",
  "/landing-pages": "unlimited",
  "/analytics": "free",
  "/accounts": "free",
  "/contacts": "free",
  "/crm": "free",
  "/kanban": "free",
  "/documents": "pro",
  "/discord": "pro",
  "/media-library": "free",
  "/pricing": "free",
  "/profile": "free",
  "/groups": "free",
  "/settings": "free",
  "/taxes": "free",
  "/add-lead": "free",
  "/opportunity": "free",
  "/call-list": "starter",
  "/email-templates": "starter",
  "/automations": "starter",
  "/calendar": "starter",
  "/today": "starter",
  "/planner": "starter",
  "/forms": "pro",
  "/social": "pro",
  "/stack/social": "free",
  "/stack/newsletters": "free",
  "/meta-ads": "pro",
  "/listings": "pro",
  "/ai": "unlimited",
  "/workforce": "unlimited",
  "/ai-tasks": "unlimited",
  "/ai-coach": "unlimited",
  "/tracking-data": "unlimited",
  "/team": "team",
  "/super-admin": "team",
};

export function getUserPlan(user) {
  if (!user) return "free";
  // Team members ride on the team's plan — attaching to a team unlocks the
  // full toolset without each member paying individually.
  if (user.team_id) return "team";
  return user.plan || "free";
}

export function isUserAdmin(user) {
  if (!user) return false;
  return user.role === "admin" || user.role === "super_admin" || user.email === "owner@example.com";
}

export function getRequiredPlan(path) {
  // Match the longest prefix
  let bestMatch = "free";
  let bestLen = 0;
  for (const [route, plan] of Object.entries(ROUTE_ACCESS)) {
    if (path.startsWith(route) && route.length > bestLen) {
      bestMatch = plan;
      bestLen = route.length;
    }
  }
  return bestMatch;
}

export function hasRouteAccess(user, path) {
  // Admins and the app creator always have full access
  if (isUserAdmin(user)) return true;
  const userPlan = getUserPlan(user);
  const userLevel = PLAN_HIERARCHY[userPlan] ?? 0;
  const requiredPlan = getRequiredPlan(path);
  const requiredLevel = PLAN_HIERARCHY[requiredPlan] ?? 0;
  return userLevel >= requiredLevel;
}

export function isRouteLocked(user, path) {
  return !hasRouteAccess(user, path);
}

export function getPlanDisplayName(planKey) {
  return PLAN_DISPLAY_NAMES[planKey] || "Free";
}

// Admin tier overrides (set in Tier Management) — mutates the live route
// map in place so every sync gating check picks the change up.
export function applyTierOverrides(routeOverrides = {}) {
  Object.entries(routeOverrides || {}).forEach(([route, plan]) => {
    if (ROUTE_ACCESS[route] && PLAN_HIERARCHY[plan] != null) {
      ROUTE_ACCESS[route] = plan;
    }
  });
}

// Returns the list of nav paths the user does NOT have access to
export function getLockedPaths(user, allPaths) {
  return allPaths.filter(p => isRouteLocked(user, p));
}

// Friendly section names for the "what does this plan unlock" eye popovers.
export const ROUTE_LABELS = {
  "/dashboard": "Dashboard",
  "/activities": "Tasks & Activities",
  "/decks": "My Decks",
  "/slide-links": "Shared Links",
  "/landing-pages": "Landing Pages",
  "/analytics": "Analytics",
  "/accounts": "Accounts",
  "/contacts": "Contacts",
  "/crm": "Pipeline",
  "/kanban": "Kanban Board",
  "/documents": "Documents",
  "/discord": "Discord",
  "/media-library": "Media Library",
  "/groups": "Groups",
  "/settings": "Settings",
  "/taxes": "Taxes",
  "/add-lead": "Contact Cards",
  "/opportunity": "Opportunity Detail",
  "/call-list": "Call List",
  "/email-templates": "Templates",
  "/automations": "Workflows",
  "/calendar": "Calendar",
  "/today": "Today",
  "/planner": "Week Planner",
  "/forms": "Google Forms",
  "/social": "Social Media",
  "/stack/social": "Social",
  "/stack/newsletters": "Newsletters",
  "/meta-ads": "Meta Ads",
  "/listings": "Listings & Reviews",
  "/ai": "AI Tools",
  "/workforce": "AI Workforce",
  "/ai-tasks": "AI Tasks",
  "/ai-coach": "AI Coach",
  "/tracking-data": "Tracking Data",
  "/team": "Teams",
  "/super-admin": "Super Admin",
  "/pricing": "Pricing",
  "/profile": "Profile",
};

// What a plan unlocks vs. what stays locked — powers the eye popovers on the
// tier board and the pricing page. routeMap defaults to the live map (with
// the admin's tier overrides applied).
export function getPlanAccessSummary(planKey, routeMap = ROUTE_ACCESS) {
  const level = PLAN_HIERARCHY[planKey] ?? 0;
  const unlocked = [];
  const locked = [];
  Object.entries(routeMap).forEach(([route, req]) => {
    const entry = { route, label: ROUTE_LABELS[route] || route, requiredPlan: req };
    if ((PLAN_HIERARCHY[req] ?? 0) <= level) unlocked.push(entry);
    else locked.push(entry);
  });
  return { unlocked, locked };
}