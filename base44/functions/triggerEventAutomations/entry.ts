import { createClientFromRequest } from "npm:@base44/sdk@0.8.40";
import { triggerAutomationsForContact } from "../../shared/automationTrigger.ts";

// Event-driven automation trigger layer.
//
// Given an { event, contact_id, stage? }, finds every active + approved
// Automation whose `trigger` matches the event (and, for pipeline_stage_change,
// whose trigger_config.pipeline_stage matches the new stage — or has no stage
// filter), enrolls the contact into each (creating a persisted
// WorkflowEnrollment with a step snapshot), and runs the nurture engine.
//
// Works with or without an app-user session (UI events carry a user token;
// backend events like form-submitted syncs run as the service role), so auth is
// best-effort — used only to attribute the enrollment, never to gate the call.
export default async function triggerEventAutomations(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { event, contact_id, stage } = body || {};
    if (!event || !contact_id) {
      return Response.json(
        { error: "event and contact_id are required" },
        { status: 400 }
      );
    }

    // Resolve the acting user for enrollment attribution (best-effort).
    let user = null;
    try { user = await base44.auth.me(); } catch (e) { /* no session — ok */ }

    const contact = await base44.asServiceRole.entities.Contact
      .get(contact_id).catch(() => null);
    if (!contact) {
      return Response.json({ error: "Contact not found" }, { status: 404 });
    }

    const r = await triggerAutomationsForContact(base44, {
      event,
      contact,
      stage,
      enrollerId: user?.id || contact.created_by_id || null,
    });

    return Response.json({ success: true, event, contact_id, stage: stage || null, matched: r.matched, results: r.results });
  } catch (error) {
    console.error("triggerEventAutomations error:", error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}