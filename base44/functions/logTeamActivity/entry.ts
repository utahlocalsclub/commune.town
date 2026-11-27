import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Writes one entry to the centralized Team Activity Feed. Called by the
// "Team Feed" workflows whenever a member creates/updates a contact, modifies
// a deck, or changes a deal stage. Throttles so chatty autosaves on the same
// record don't flood the feed.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const { entity_type, entity_id, entity_name, action, details, team_id, user_id } = body;
    if (!entity_type || !entity_id) return Response.json({ skipped: true, reason: 'missing entity' });

    // Resolve the acting user's name/email for the feed display
    let user_name = '';
    let user_email = '';
    if (user_id) {
      try {
        const users = await base44.asServiceRole.entities.User.filter({ id: user_id });
        const u = (users || [])[0];
        if (u) { user_name = u.full_name || ''; user_email = u.email || ''; }
      } catch (e) { console.error('User lookup failed:', e.message); }
    }

    // Throttle: skip if the same user already logged this same entity+action
    // within the last 15 minutes (contact-card autosave fires many updates).
    try {
      const recent = await base44.asServiceRole.entities.TeamActivityEvent.filter(
        { entity_id: entity_id, action: action || 'updated' },
        '-created_date',
        5
      );
      const cutoff = Date.now() - 15 * 60000;
      const dupe = (recent || []).find(e => e.user_id === user_id && new Date(e.created_date).getTime() > cutoff);
      if (dupe) return Response.json({ skipped: true, reason: 'throttled' });
    } catch (e) { console.error('Throttle check failed:', e.message); }

    await base44.asServiceRole.entities.TeamActivityEvent.create({
      user_id: user_id || null,
      user_name: user_name || '',
      user_email: user_email || '',
      action: action || 'updated',
      entity_type: entity_type,
      entity_id: entity_id,
      entity_name: entity_name || '',
      details: details || '',
      team_id: team_id || null,
    });

    return Response.json({ success: true });
  } catch (error) {
    console.error('logTeamActivity error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}