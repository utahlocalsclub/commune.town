import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { processEnrollment } from '../../shared/nurtureEngine.ts';

// Enroll a single contact into an automation's nurture sequence. Creates an
// active WorkflowEnrollment (snapshotting the automation's steps) and runs the
// first step immediately. The scheduled Process Nurture Queue workflow handles
// the subsequent timed touches + reply detection.
export default async function enrollContact(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const { automation_id, contact_id } = body;
    if (!automation_id || !contact_id) {
      return Response.json({ error: 'automation_id and contact_id are required' }, { status: 400 });
    }

    const [automation, contact] = await Promise.all([
      base44.asServiceRole.entities.Automation.get(automation_id).catch(() => null),
      base44.asServiceRole.entities.Contact.get(contact_id).catch(() => null),
    ]);
    if (!automation) return Response.json({ error: 'Automation not found' }, { status: 404 });
    if (!contact) return Response.json({ error: 'Contact not found' }, { status: 404 });

    // Prevent a duplicate active enrollment for the same workflow + contact.
    const existing = await base44.asServiceRole.entities.WorkflowEnrollment
      .filter({ automation_id, contact_id, status: 'active' })
      .catch(() => []);
    if (existing && existing.length) {
      return Response.json({ error: 'Already enrolled in this workflow', enrollment: existing[0] }, { status: 409 });
    }

    const now = new Date().toISOString();
    const enrollment = await base44.asServiceRole.entities.WorkflowEnrollment.create({
      automation_id,
      automation_name: automation.name,
      contact_id,
      contact_name: contact.name,
      contact_email: contact.email,
      user_id: user.id,
      team_id: contact.team_id || null,
      status: 'active',
      current_step_index: 0,
      next_step_at: now,
      started_at: now,
      last_step_at: now,
      log: [],
      steps_snapshot: automation.steps || [],
    });

    // Bump enrolled count + usage stats (best-effort).
    try {
      await base44.asServiceRole.entities.Automation.update(automation_id, {
        enrolled_count: (automation.enrolled_count || 0) + 1,
        usage_count: (automation.usage_count || 0) + 1,
        last_used_at: now,
        last_used_by: user.email || user.id,
      });
    } catch (e) { /* non-critical */ }

    // Send the first touch now.
    const result = await processEnrollment(base44, enrollment);

    return Response.json({ success: true, enrollment, result });
  } catch (error) {
    console.error('enrollContact error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}