import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Queue a GROUP of contacts into a workflow WITHOUT sending anything right now.
// Each enrollment gets a staggered next_step_at so the scheduled
// "Process Nurture Queue" workflow releases them gradually instead of the whole
// batch going out at once.
export default async function queueWorkflowEnrollments(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const automationId = body.automation_id;
    const contactIds = Array.isArray(body.contact_ids) ? body.contact_ids.filter(Boolean) : [];
    const spacingMinutes = Math.max(1, Math.min(1440, Number(body.spacing_minutes) || 30));

    if (!automationId) return Response.json({ error: 'automation_id is required' }, { status: 400 });
    if (!contactIds.length) return Response.json({ error: 'contact_ids is required' }, { status: 400 });

    const automation = await base44.asServiceRole.entities.Automation.get(automationId).catch(() => null);
    if (!automation) return Response.json({ error: 'Automation not found' }, { status: 404 });

    // Contacts — fetched in chunks (never one request per contact)
    const contacts = [];
    for (let i = 0; i < contactIds.length; i += 20) {
      const chunk = contactIds.slice(i, i + 20);
      const rows = await base44.asServiceRole.entities.Contact.filter({ id: { $in: chunk } }).catch(() => []);
      contacts.push(...(rows || []));
    }

    // Skip anyone already actively enrolled in this workflow
    const active = await base44.asServiceRole.entities.WorkflowEnrollment
      .filter({ automation_id: automationId, status: 'active' })
      .catch(() => []);
    const activeIds = new Set((active || []).map((e) => e.contact_id));

    const startBase = body.start_at ? new Date(body.start_at) : new Date();
    const nowIso = new Date().toISOString();
    const records = [];
    const skipped = [];
    let slot = 0;

    for (const c of contacts) {
      if (activeIds.has(c.id)) { skipped.push({ name: c.name, reason: 'already in this workflow' }); continue; }
      if (!c.email) { skipped.push({ name: c.name, reason: 'no email address' }); continue; }
      const tags = c.tags || [];
      if (c.do_not_call || c.pipeline_phase === 'Lost' || tags.includes('Not Interested') || tags.includes('Not a Good Fit')) {
        skipped.push({ name: c.name, reason: 'do not contact' });
        continue;
      }
      const due = new Date(startBase.getTime() + slot * spacingMinutes * 60000).toISOString();
      slot++;
      records.push({
        automation_id: automationId,
        automation_name: automation.name,
        contact_id: c.id,
        contact_name: c.name,
        contact_email: c.email,
        user_id: user.id,
        team_id: c.team_id || null,
        status: 'active',
        current_step_index: 0,
        next_step_at: due,
        started_at: nowIso,
        log: [],
        steps_snapshot: automation.steps || [],
      });
    }

    if (!records.length) {
      return Response.json({ success: true, queued: 0, skipped: skipped.length, skipped_detail: skipped.slice(0, 40) });
    }

    const created = await base44.asServiceRole.entities.WorkflowEnrollment.bulkCreate(records);

    try {
      await base44.asServiceRole.entities.Automation.update(automationId, {
        enrolled_count: (automation.enrolled_count || 0) + records.length,
        usage_count: (automation.usage_count || 0) + records.length,
        last_used_at: nowIso,
        last_used_by: user.email || user.id,
      });
    } catch (e) {
      console.error('queueWorkflowEnrollments count update failed:', e.message);
    }

    return Response.json({
      success: true,
      queued: (created || records).length,
      skipped: skipped.length,
      skipped_detail: skipped.slice(0, 40),
      spacing_minutes: spacingMinutes,
      first_at: records[0].next_step_at,
      last_at: records[records.length - 1].next_step_at,
    });
  } catch (error) {
    console.error('queueWorkflowEnrollments error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}