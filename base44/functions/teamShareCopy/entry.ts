import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Send-to-Team — shares a record with teammates as a COPY. Once sent, the
// copy belongs to the recipients: they can view and edit it, and nothing they
// do (or the sender does afterwards) syncs back — the two records are fully
// independent. The team lead automatically keeps oversight of every record
// shared inside their team.

const TYPES = {
  contact: { entity: 'Contact', label: 'Contact' },
  emailtemplate: { entity: 'EmailTemplate', label: 'Email template' },
  automation: { entity: 'Automation', label: 'Workflow' },
  landingpage: { entity: 'LandingPage', label: 'Landing page' },
};

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    if (body.action !== 'share') return Response.json({ error: 'Unknown action' }, { status: 400 });

    const type = TYPES[body.type];
    const recordId = body.id;
    const recipientIds = Array.isArray(body.recipient_ids) ? body.recipient_ids : [];
    if (!type) return Response.json({ error: 'Unknown type' }, { status: 400 });
    if (!recordId) return Response.json({ error: 'Missing record id' }, { status: 400 });
    if (!recipientIds.length) return Response.json({ error: 'Pick at least one teammate' }, { status: 400 });

    const svc = base44.asServiceRole;

    // Only share records you own
    let original;
    try {
      original = await svc.entities[type.entity].get(recordId);
    } catch (e) {
      return Response.json({ error: 'Record not found' }, { status: 404 });
    }
    if (original.created_by_id !== user.id) {
      return Response.json({ error: 'You can only send records you own' }, { status: 403 });
    }

    // Recipients must be teammates of the sender
    const teams = await svc.entities.Team.list('-updated_date', 200);
    const team = (teams || []).find(t => (t.member_ids || []).includes(user.id));
    if (!team) return Response.json({ error: 'Join or create a team before sending records' }, { status: 400 });
    const memberIds = team.member_ids || [];
    const recipients = [...new Set(recipientIds.filter(r => memberIds.includes(r) && r !== user.id))];
    if (!recipients.length) return Response.json({ error: 'Pick at least one teammate' }, { status: 400 });

    // The team creator always keeps oversight of everything shared in their team
    if (team.team_lead_id && team.team_lead_id !== user.id && !recipients.includes(team.team_lead_id)) {
      recipients.push(team.team_lead_id);
    }

    // Build the copy: strip platform fields, grant recipients, no ongoing link
    const { id, created_date, updated_date, created_by_id, created_by, ...copyData } = original;
    copyData.shared_with_ids = recipients;
    // Landing-page copies get a fresh slug (slugs are globally unique public URLs)
    // and always start as drafts — the recipient reviews and publishes their own.
    if (type.entity === 'LandingPage') {
      copyData.slug = (copyData.slug ? copyData.slug + '-' : 'page-') + Math.random().toString(36).slice(2, 6);
      copyData.status = 'draft';
      copyData.published_date = null;
    }
    const copy = await svc.entities[type.entity].create(copyData);

    await svc.entities.AuditLog.create({
      user_id: user.id,
      user_email: user.email,
      user_name: user.full_name,
      action: 'team_share_copy',
      entity_type: type.entity,
      entity_id: copy.id,
      entity_name: original.name || recordId,
      details: `Sent a copy to ${recipients.length} teammate(s) in "${team.name}"`,
      team_id: team.id,
    });

    return Response.json({ success: true, copy: { id: copy.id, name: copy.name || null } });
  } catch (error) {
    console.error('teamShareCopy error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}