import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action, entity_name, filter, sort, limit, skip, team_id, data, entity_id } = body;

    if (!entity_name) return Response.json({ error: 'entity_name required' }, { status: 400 });

    // Team sharing is an explicit exception. Only these entities can be read
    // through a team, and only after the membership check below. A client
    // cannot point this function at another entity to bypass RLS.
    const TEAM_ENTITIES = new Set([
      'Contact', 'Activity', 'TodoItem', 'CalendarEvent', 'Opportunity',
      'Account', 'Deck', 'Slide', 'DeckForm', 'SlideLink', 'MediaItem', 'CRMLead', 'ContactGroup', 'CallListGroup',
      'EmailTemplate', 'Automation', 'LandingPage', 'Lead', 'CustomAgent',
      'EmailRule', 'TwilioConfig', 'TelnyxConfig', 'DiscordConfig', 'TeamActivityEvent',
      'AITask', 'PendingMessage', 'BusinessListing', 'Review', 'ReviewRequest', 'TaxRecord',
      'TimeBlock', 'WorkflowEnrollment', 'KanbanCard', 'SaleType',
    ]);
    if (!TEAM_ENTITIES.has(entity_name)) {
      return Response.json({ error: 'This record is not shared with a team' }, { status: 403 });
    }

    // Verify the user is part of this team
    let resolvedTeamId = team_id;
    if (!resolvedTeamId) {
      resolvedTeamId = user.team_id;
    }
    if (!resolvedTeamId) {
      // Look up team membership
      const teams = await base44.asServiceRole.entities.Team.list('-updated_date', 200);
      const myTeam = (teams || []).find(t => (t.member_ids || []).includes(user.id));
      if (!myTeam) return Response.json({ error: 'You are not part of a team' }, { status: 403 });
      resolvedTeamId = myTeam.id;
    }

    // Security: verify team membership
    const teams = await base44.asServiceRole.entities.Team.filter({ id: resolvedTeamId });
    if (!teams || teams.length === 0) return Response.json({ error: 'Team not found' }, { status: 404 });
    const team = teams[0];
    if (!(team.member_ids || []).includes(user.id) && team.team_lead_id !== user.id) {
      return Response.json({ error: 'Not a team member' }, { status: 403 });
    }

    const entity = base44.asServiceRole.entities[entity_name];
    if (!entity) return Response.json({ error: `Entity ${entity_name} not found` }, { status: 400 });

    // Merge team_id into filter for team-scoped queries
    const teamFilter = { ...(filter || {}), team_id: resolvedTeamId };

    if (action === 'list') {
      const results = await entity.filter(teamFilter, sort || '-updated_date', limit || 500);
      return Response.json({ data: results });
    }

    if (action === 'filter') {
      const results = await entity.filter(teamFilter, sort || '-updated_date', limit || 500);
      return Response.json({ data: results });
    }

    if (action === 'get') {
      if (!entity_id) return Response.json({ error: 'entity_id required for get' }, { status: 400 });
      const record = await entity.get(entity_id).catch(() => null);
      // Strict separation: only records stamped with THIS team are visible in
      // the Team Workspace — personal records (no team_id) are not.
      if (!record || record.team_id !== resolvedTeamId) {
        return Response.json({ error: 'Not found in this workspace' }, { status: 404 });
      }
      return Response.json({ data: record });
    }

    if (action === 'create') {
      if (!data) return Response.json({ error: 'data required for create' }, { status: 400 });
      const record = await entity.create({ ...data, team_id: resolvedTeamId });
      return Response.json({ data: record });
    }

    if (action === 'update') {
      if (!entity_id || !data) return Response.json({ error: 'entity_id and data required for update' }, { status: 400 });
      // Strict separation — only this team's records can be updated from the Team Workspace
      const existing = await entity.get(entity_id).catch(() => null);
      if (!existing || existing.team_id !== resolvedTeamId) {
        return Response.json({ error: 'Not found in this workspace' }, { status: 404 });
      }
      // Don't allow changing team_id via update
      const { team_id: _omit, ...updateData } = data;
      const record = await entity.update(entity_id, updateData);
      return Response.json({ data: record });
    }

    if (action === 'delete') {
      if (!entity_id) return Response.json({ error: 'entity_id required for delete' }, { status: 400 });
      // Verify ownership before delete
      const record = await entity.get(entity_id);
      if (record && record.team_id !== resolvedTeamId) {
        return Response.json({ error: 'Not in your team workspace' }, { status: 403 });
      }
      await entity.delete(entity_id);
      return Response.json({ success: true });
    }

    if (action === 'bulk_create') {
      if (!Array.isArray(data) || data.length === 0) return Response.json({ error: 'data (array) required for bulk_create' }, { status: 400 });
      const records = await entity.bulkCreate(data.map((d) => ({ ...d, team_id: resolvedTeamId })));
      return Response.json({ data: records });
    }

    if (action === 'update_many') {
      if (!filter || !data) return Response.json({ error: 'filter and data required for update_many' }, { status: 400 });
      const { team_id: _omit, ...updateData } = data;
      const result = await entity.updateMany({ ...filter, team_id: resolvedTeamId }, updateData);
      return Response.json({ data: result });
    }

    if (action === 'delete_many') {
      if (!filter) return Response.json({ error: 'filter required for delete_many' }, { status: 400 });
      const result = await entity.deleteMany({ ...filter, team_id: resolvedTeamId });
      return Response.json({ data: result });
    }

    return Response.json({ error: 'Unknown action: ' + action }, { status: 400 });
  } catch (error) {
    console.error('workspaceQuery error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});