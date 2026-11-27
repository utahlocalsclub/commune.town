import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { CONNECTOR_IDS, getOwnConnection, getAccountIdentity } from '../../shared/resolveConnection.ts';

// Team-owned connected accounts.
//
//   team_connect    { service }  — called after the TEAM LEAD completes the
//     in-app sign-in for a service while in the team workspace. Records WHICH
//     account the team uses and who connected it. The lead's fresh consent
//     identifies the account; if the lead skipped the popup but the workspace
//     has a shared consent for the service, that account is recorded instead
//     (it's the token members act through).
//   team_disconnect { service }  — lead only. Deactivates the team's account
//     for that service; members stop seeing it.
//
// Legacy SharedAccount actions (list / save / revoke) are kept for backward
// compatibility — the personal "share with team" model is retired in favor
// of team-owned connections.

const VALID_ACCESS = ['read', 'write'];

async function myTeam(base44, user) {
  const teams = await base44.asServiceRole.entities.Team.list('-updated_date', 200);
  return (teams || []).find(t =>
    (t.member_ids || []).includes(user.id) || t.team_lead_id === user.id) || null;
}

function asArr(x) {
  return Array.isArray(x) ? x : (x?.items || []);
}

// Keep only real teammates of the owner, with a valid access level.
function cleanMemberAccess(team, ownerId, requested) {
  const ids = team.member_ids || [];
  const emails = team.member_emails || [];
  const out = [];
  for (const req of (requested || [])) {
    const idx = ids.indexOf(req.user_id);
    if (idx < 0 || req.user_id === ownerId) continue;
    out.push({
      user_id: req.user_id,
      email: emails[idx] || '',
      access: VALID_ACCESS.includes(req.access) ? req.access : 'read',
    });
  }
  return out;
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const svc = base44.asServiceRole;

    // ── Team-owned connections ────────────────────────────────────────────
    if (body.action === 'team_connect') {
      const service = body.service;
      if (!service || !CONNECTOR_IDS[service]) return Response.json({ error: 'Unknown service' }, { status: 400 });
      const team = await myTeam(base44, user);
      if (!team) return Response.json({ error: 'Join or create a team before connecting team accounts' }, { status: 400 });
      if (team.team_lead_id !== user.id && user.role !== 'admin') {
        return Response.json({ error: 'Only the team lead can connect team accounts' }, { status: 403 });
      }

      // Which account did the lead consent? Their own fresh grant first,
      // then the workspace's shared consent (the token members act through).
      let identity = null;
      const own = await getOwnConnection(base44, service);
      if (own && own.accessToken) identity = await getAccountIdentity(service, own.accessToken);
      if (!identity) {
        try {
          const shared = await svc.connectors.getConnection(service);
          if (shared && shared.accessToken) identity = await getAccountIdentity(service, shared.accessToken);
        } catch (e) { /* no shared consent either */ }
      }
      if (!identity) {
        return Response.json({ error: 'Finish signing in to the account first, then save it to the team again' }, { status: 400 });
      }
      const label = identity.email || identity.username || identity.name || '';

      const existing = asArr(await svc.entities.TeamConnection.filter(
        { team_id: team.id, service, active: true }, '-created_date', 1))[0];
      const payload = {
        team_id: team.id, team_name: team.name, service, connector_id: CONNECTOR_IDS[service],
        connected_by_id: user.id, connected_by_email: user.email, connected_by_name: user.full_name || '',
        account_label: label, active: true,
      };
      let rec;
      if (existing) rec = await svc.entities.TeamConnection.update(existing.id, payload);
      else rec = await svc.entities.TeamConnection.create(payload);

      await svc.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'team_account_connect', entity_type: 'TeamConnection', entity_id: rec.id, entity_name: service,
        details: `${user.full_name || user.email} connected the team ${service} account (${label}) for ${team.name}`,
        team_id: team.id,
      });
      return Response.json({ team_connection: rec });
    }

    if (body.action === 'team_disconnect') {
      const service = body.service;
      const team = await myTeam(base44, user);
      if (!team) return Response.json({ error: 'Join a team first' }, { status: 400 });
      if (team.team_lead_id !== user.id && user.role !== 'admin') {
        return Response.json({ error: 'Only the team lead can disconnect team accounts' }, { status: 403 });
      }
      const tc = asArr(await svc.entities.TeamConnection.filter(
        { team_id: team.id, service, active: true }, '-created_date', 1))[0];
      if (!tc) return Response.json({ error: 'No active team connection for this service' }, { status: 404 });
      await svc.entities.TeamConnection.update(tc.id, { active: false });
      await svc.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'team_account_disconnect', entity_type: 'TeamConnection', entity_id: tc.id, entity_name: service,
        details: `${user.full_name || user.email} disconnected the team ${service} account for ${team.name}`,
        team_id: team.id,
      });
      return Response.json({ ok: true });
    }

    // ── Legacy SharedAccount actions (retired model — kept for compatibility) ──
    if (body.action === 'list') {
      const team = await myTeam(base44, user);
      const shares = await svc.entities.SharedAccount.list('-updated_date', 200);
      const all = shares || [];
      const mine = all.filter(s => s.owner_id === user.id);
      const sharedWithMe = team
        ? all.filter(s => s.active && s.team_id === team.id && s.owner_id !== user.id &&
            (s.member_access || []).some(m => m.user_id === user.id))
        : [];
      return Response.json({ team, mine, sharedWithMe });
    }

    if (body.action === 'save') {
      const service = body.service;
      if (!service || !CONNECTOR_IDS[service]) return Response.json({ error: 'Unknown service' }, { status: 400 });
      const team = await myTeam(base44, user);
      if (!team) return Response.json({ error: 'Join or create a team before sharing accounts' }, { status: 400 });
      if (team.team_lead_id !== user.id && user.role !== 'admin') {
        return Response.json({ error: 'Only the team lead can manage team-shared accounts' }, { status: 403 });
      }

      const memberAccess = cleanMemberAccess(team, user.id, body.member_access);
      const shares = await svc.entities.SharedAccount.list('-updated_date', 200);
      const existing = (shares || []).find(s => s.owner_id === user.id && s.service === service && s.team_id === team.id);

      const payload = {
        service,
        connector_id: CONNECTOR_IDS[service],
        team_id: team.id,
        team_name: team.name,
        owner_id: user.id,
        owner_email: user.email,
        owner_name: user.full_name || '',
        account_label: body.account_label || '',
        member_access: memberAccess,
        active: memberAccess.length > 0,
      };
      let share;
      if (existing) share = await svc.entities.SharedAccount.update(existing.id, payload);
      else share = await svc.entities.SharedAccount.create(payload);

      await svc.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'account_share', entity_type: 'SharedAccount', entity_id: share.id, entity_name: service,
        details: `Shared ${service} with team "${team.name}" (${memberAccess.length} member${memberAccess.length === 1 ? '' : 's'})`,
        team_id: team.id,
      });
      return Response.json({ share });
    }

    if (body.action === 'revoke') {
      const shares = await svc.entities.SharedAccount.list('-updated_date', 200);
      const existing = (shares || []).find(s => s.owner_id === user.id && s.service === body.service);
      if (!existing) return Response.json({ error: 'No share found for this service' }, { status: 404 });
      await svc.entities.SharedAccount.update(existing.id, { active: false, member_access: [] });
      return Response.json({ ok: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('teamAccountSharing error:', err);
    return Response.json({ error: err.message || 'Failed to manage account sharing' }, { status: 500 });
  }
}