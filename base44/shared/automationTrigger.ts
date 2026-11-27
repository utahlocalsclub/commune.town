import { processEnrollment } from "./nurtureEngine.ts";
import { isDoNotContact } from "./doNotContact.ts";

// Shared event→automation trigger, used by triggerEventAutomations (app events)
// and landingPagePublic (public lead capture). Finds every active + approved
// Automation whose `trigger` matches the event, enrolls the contact (persisted
// WorkflowEnrollment with a step snapshot), and runs the nurture engine.
//
// ownerId (optional) restricts matching to automations that specific user owns
// — public lead capture passes the page owner's id so a stranger's form submit
// can only ever start that owner's own workflows, never anyone else's.

export async function triggerAutomationsForContact(base44, { event, contact, stage, ownerId, enrollerId }) {
  const svc = base44.asServiceRole;

  // Site-wide do-not-contact gate: never enroll a flagged contact in ANY
  // workflow. Read the live record (the event snapshot can be stale) and fall
  // back to the snapshot if the read fails.
  let live = contact;
  try {
    const fresh = await svc.entities.Contact.get(contact.id);
    if (fresh) live = fresh;
  } catch (e) { /* keep the event snapshot */ }
  if (isDoNotContact(live)) {
    return { matched: 0, results: [], skipped: "do_not_contact" };
  }

  const autos = await svc.entities.Automation
    .filter({ status: "active", review_status: "approved" }, "-updated_date", 200)
    .catch(() => []);

  const matching = (autos || []).filter((a) => {
    if (a.trigger !== event) return false;
    if (ownerId && a.created_by_id !== ownerId) return false;
    if (event === "pipeline_stage_change") {
      const want = a.trigger_config?.pipeline_stage;
      return !want || want === stage;
    }
    return true;
  });

  const results = [];

  for (const a of matching) {
    // Skip if this contact is already actively enrolled in this workflow.
    const existing = await svc.entities.WorkflowEnrollment
      .filter({ automation_id: a.id, contact_id: contact.id, status: "active" })
      .catch(() => []);
    if (existing && existing.length) {
      results.push({ automation_id: a.id, name: a.name, status: "skipped", reason: "already_enrolled" });
      continue;
    }
    // Workflows that finish instantly (e.g. one email + a tag) were no longer
    // "active" a second later, so a re-dial, a Previous/Next, or a double fire
    // enrolled the contact again and sent the same email twice. Event triggers
    // now run at most once per contact per workflow in 24 hours.
    if (event !== "manual") {
      const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
      const recent = await svc.entities.WorkflowEnrollment
        .filter({ automation_id: a.id, contact_id: contact.id, created_date: { $gte: since } }, "-created_date", 1)
        .catch(() => []);
      if (recent && recent.length) {
        results.push({ automation_id: a.id, name: a.name, status: "skipped", reason: "ran_in_last_24h" });
        continue;
      }
    }

    const now = new Date().toISOString();
    const enrollment = await svc.entities.WorkflowEnrollment.create({
      automation_id: a.id,
      automation_name: a.name,
      contact_id: contact.id,
      contact_name: contact.name,
      contact_email: contact.email,
      user_id: enrollerId || ownerId || contact.created_by_id || null,
      team_id: contact.team_id || null,
      status: "active",
      current_step_index: 0,
      next_step_at: now,
      started_at: now,
      last_step_at: now,
      log: [],
      steps_snapshot: a.steps || [],
    });

    // Bump enrolled count (best-effort).
    try {
      await svc.entities.Automation.update(a.id, { enrolled_count: (a.enrolled_count || 0) + 1 });
    } catch (e) { /* non-critical */ }

    try {
      const r = await processEnrollment(base44, enrollment);
      results.push({ automation_id: a.id, name: a.name, status: r.status, nextStepAt: r.nextStepAt });
    } catch (e) {
      console.error("automationTrigger run error:", a?.name, e?.message || e);
      results.push({ automation_id: a.id, name: a.name, status: "failed", error: e?.message || String(e) });
    }
  }

  return { matched: matching.length, results };
}