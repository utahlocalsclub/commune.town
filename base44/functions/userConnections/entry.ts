import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { CONNECTOR_IDS, checkConnection, getOwnConnection, getAccountIdentity } from '../../shared/resolveConnection.ts';

// All integrations that can appear in the Connected Accounts panel. Every
// service is app-user capable: each user connects their OWN account in their
// personal workspace, and the team lead connects accounts owned by the TEAM
// while in the team workspace.
const SERVICES = [
  { type: 'gmail', label: 'Gmail', connectorId: CONNECTOR_IDS.gmail },
  { type: 'googlecalendar', label: 'Google Calendar', connectorId: CONNECTOR_IDS.googlecalendar },
  { type: 'googlesheets', label: 'Google Sheets', connectorId: CONNECTOR_IDS.googlesheets },
  { type: 'googledrive', label: 'Google Drive', connectorId: CONNECTOR_IDS.googledrive },
  { type: 'googleforms', label: 'Google Forms', connectorId: CONNECTOR_IDS.googleforms },
  { type: 'facebook_pages', label: 'Facebook Pages', connectorId: CONNECTOR_IDS.facebook_pages },
  { type: 'meta_ads', label: 'Meta Ads', connectorId: CONNECTOR_IDS.meta_ads },
  { type: 'googledocs', label: 'Google Docs', connectorId: CONNECTOR_IDS.googledocs },
  { type: 'instagram', label: 'Instagram', connectorId: CONNECTOR_IDS.instagram },
  { type: 'google_contacts', label: 'Google Contacts', connectorId: CONNECTOR_IDS.google_contacts },
  { type: 'google_analytics', label: 'Google Analytics', connectorId: CONNECTOR_IDS.google_analytics },
  { type: 'googlemeet', label: 'Google Meet', connectorId: CONNECTOR_IDS.googlemeet },
  { type: 'google_photos', label: 'Google Photos', connectorId: CONNECTOR_IDS.google_photos },
  { type: 'linkedin', label: 'LinkedIn', connectorId: CONNECTOR_IDS.linkedin },
  { type: 'github', label: 'GitHub', connectorId: CONNECTOR_IDS.github },
];

const ACCOUNT_ACTIONS = ['account_connect', 'account_disconnect', 'team_account_use', 'team_account_connect', 'team_account_disconnect'];

export default async function userConnections(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    // Personal per-user connections only — shared workspace connections are
    // never reported to the panel (admins get the exact same view as everyone).
    const results = await Promise.all(SERVICES.map(async (s) => {
      const status = await checkConnection(base44, s.type);
      let identity = null;
      if (status.connected) {
        const own = await getOwnConnection(base44, s.type);
        if (own && own.accessToken) identity = await getAccountIdentity(s.type, own.accessToken);
      }
      return {
        type: s.type,
        label: s.label,
        connectorId: s.connectorId,
        connected: status.connected,
        source: status.source,
        identity,
      };
    }));

    // Team context: the user's team, whether they lead it, the team's own
    // connected accounts, and recent team-account activity (attributed).
    const svc = base44.asServiceRole;
    const teams = await svc.entities.Team.list('-updated_date', 200).catch(() => []);
    const team = (teams || []).find(t =>
      (t.member_ids || []).includes(user.id) || t.team_lead_id === user.id) || null;
    const isTeamLead = !!team && (team.team_lead_id === user.id || user.role === 'admin');

    const asArr = (x) => Array.isArray(x) ? x : (x?.items || []);
    // Attribution feed shows ONLY the signed-in user's own actions — never
    // other people's account activity.
    const [teamConnections, teamActivity, myActivity] = await Promise.all([
      team ? svc.entities.TeamConnection.filter({ team_id: team.id, active: true }, '-created_date', 50).catch(() => []) : [],
      team ? svc.entities.AuditLog.filter({ team_id: team.id, created_by_id: user.id, action: { $in: ACCOUNT_ACTIONS } }, '-created_date', 15).catch(() => []) : [],
      base44.entities.AuditLog.filter({ created_by_id: user.id, action: { $in: ACCOUNT_ACTIONS } }, '-created_date', 15).catch(() => []),
    ]);

    const workspace = (user.active_workspace === 'team' && team) ? 'team' : 'personal';
    return Response.json({
      connections: results,
      userEmail: user.email,
      workspace,
      team: team ? { id: team.id, name: team.name, team_lead_id: team.team_lead_id } : null,
      isTeamLead,
      teamConnections: asArr(teamConnections),
      teamActivity: asArr(teamActivity),
      activity: asArr(myActivity),
    });
  } catch (err) {
    console.error('userConnections error:', err);
    return Response.json({ error: err.message || 'Failed to load connections' }, { status: 500 });
  }
}