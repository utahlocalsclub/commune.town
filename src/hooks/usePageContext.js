import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { base44 } from "@/api/base44Client";

const ROUTE_LABELS = {
  "/": "Dashboard",
  "/contacts": "Contacts",
  "/kanban": "Pipeline",
  "/call-list": "Call List",
  "/calendar": "Calendar",
  "/activities": "Activities",
  "/accounts": "Accounts",
  "/todos": "To-Dos",
  "/automations": "Automations",
  "/email-templates": "Email Templates",
  "/decks": "Decks",
  "/today": "Today",
  "/planner": "Week Planner",
  "/media-library": "Media Library",
  "/social": "Social Media",
  "/listings": "Listings",
  "/groups": "Groups",
  "/team": "Team",
  "/ai": "AI Tools",
};

function derive(location) {
  const p = location.pathname;
  const sp = new URLSearchParams(location.search || "");
  if (p.startsWith("/add-lead")) {
    return { route: "/add-lead", label: "Contact Card", contactId: sp.get("id"), oppId: sp.get("opp") };
  }
  if (p.startsWith("/opportunity")) {
    return { route: "/opportunity", label: "Opportunity", oppId: sp.get("id") };
  }
  let label = null;
  for (const key of Object.keys(ROUTE_LABELS)) {
    if (p === key || p.startsWith(key + "/")) { label = ROUTE_LABELS[key]; break; }
  }
  if (!label) {
    if (p === "/") label = "Dashboard";
    else {
      const seg = p.split("/").filter(Boolean)[0];
      label = seg ? seg.charAt(0).toUpperCase() + seg.slice(1) : "Commune.town";
    }
  }
  return { route: p, label };
}

/**
 * usePageContext — tracks the current route and, when on a contact/opportunity
 * card, enriches it with the contact name + pipeline stage so the AI chat can
 * ground its answers in what the user is viewing.
 */
export function usePageContext() {
  const location = useLocation();
  const [ctx, setCtx] = useState(() => derive(location));

  useEffect(() => {
    const base = derive(location);
    setCtx(base);
    if (!base.contactId) return;
    let active = true;
    (async () => {
      try {
        const c = await base44.entities.Contact.get(base.contactId);
        if (!active) return;
        let oppStage;
        if (base.oppId) {
          try { const o = await base44.entities.Opportunity.get(base.oppId); oppStage = o?.pipeline_stage; } catch {}
        }
        setCtx({ ...base, contactName: c?.name, contactCompany: c?.company, oppStage });
      } catch { /* ignore — context stays route-only */ }
    })();
    return () => { active = false; };
  }, [location.pathname, location.search]);

  return ctx;
}

export function buildContextString(ctx) {
  if (!ctx) return "";
  if (ctx.contactId) {
    const name = ctx.contactName || "a contact";
    const co = ctx.contactCompany ? ` at ${ctx.contactCompany}` : "";
    const stage = ctx.oppStage ? ` (pipeline stage: ${ctx.oppStage})` : "";
    return `Page context: The user is viewing the contact card for ${name}${co}${stage}.`;
  }
  return `Page context: The user is on the ${ctx.label} page.`;
}