// Resolves an OAuth connection for the current app user.
//
// Model (personal + team-owned connected accounts):
//   1. TEAM WORKSPACE — when the user has switched into a team workspace
//      (active_workspace === 'team' + active_team_id on their user record,
//      synced by the workspace switcher) and their team has an active
//      TeamConnection for the service, the TEAM'S account is used. The
//      connection owner (the team lead who consented it) acts through their
//      own fresh per-user grant; other members act through the workspace's
//      shared consent — the only token the platform lets multiple users
//      share. Write actions are attributed to the signed-in member in the
//      AuditLog (opts.logAction labels the action).
//   2. PERSONAL — the caller's own per-user connection, admins included
//      (full parity: nobody's personal workspace ever borrows the
//      workspace's shared account).
//   3. NO USER CONTEXT (scheduled workflows) — the workspace's shared
//      connection, so background automations keep running.
//
// Personal connections are NEVER exposed to other users.
//
// The shared platform token (getConnection) belongs to the app owner
// (owner@example.com). Background jobs may use it only when they are
// acting for that owner. Every other user must use their own per-user
// connector, or the job skips — it must not fall back to the owner's token.

export const APP_OWNER_EMAIL = 'owner@example.com';

export function isAppOwner(user) {
  if (!user || !user.email) return false;
  return String(user.email).trim().toLowerCase() === APP_OWNER_EMAIL;
}

async function loadUser(base44, userId) {
  if (!userId) return null;
  try {
    return await base44.asServiceRole.entities.User.get(userId);
  } catch (e) {
    return null;
  }
}

// Connection for a specific acting user.
//   - The user on this request, acting as themselves: their team connection
//     (when the team workspace is active) or their own per-user connector.
//   - The app owner, from their own request or from a scheduled run with no
//     signed-in user: the shared platform token, which is their account.
//   - Anyone else, or a missing connector: null. Callers skip the work.
export async function resolveActingConnection(base44, type, actingUserId, opts = {}) {
  let caller = null;
  try { caller = await base44.auth.me(); } catch (e) { /* scheduled / anonymous */ }

  const actingId = actingUserId || caller?.id || null;
  if (!actingId) return null;

  if (caller && caller.id === actingId) {
    const resolved = await resolveConnection(base44, type, opts);
    if (resolved && resolved.source !== 'shared') return resolved;
    if (isAppOwner(caller)) {
      const shared = await tryShared(base44, type);
      if (shared) return { accessToken: shared.accessToken, connectionConfig: shared.connectionConfig, source: 'shared_owner' };
    }
    return null;
  }

  // Scheduled run or a service call acting for someone who is not the caller.
  // Only the app owner's shared token is available without their session.
  const acting = await loadUser(base44, actingId);
  if (!acting || !isAppOwner(acting)) return null;
  if (caller && !isAppOwner(caller)) return null;
  const shared = await tryShared(base44, type);
  if (!shared) return null;
  return { accessToken: shared.accessToken, connectionConfig: shared.connectionConfig, source: 'shared_owner' };
}

export const CONNECTOR_IDS = {
  gmail: 'YOUR_GMAIL_CONNECTOR_ID',
  facebook_pages: 'YOUR_FACEBOOK_PAGES_CONNECTOR_ID',
  googlecalendar: 'YOUR_GOOGLECALENDAR_CONNECTOR_ID',
  instagram: 'YOUR_INSTAGRAM_CONNECTOR_ID',
  googlesheets: 'YOUR_GOOGLESHEETS_CONNECTOR_ID',
  googledrive: 'YOUR_GOOGLEDRIVE_CONNECTOR_ID',
  googleforms: 'YOUR_GOOGLEFORMS_CONNECTOR_ID',
  meta_ads: 'YOUR_META_ADS_CONNECTOR_ID',
  googledocs: 'YOUR_GOOGLEDOCS_CONNECTOR_ID',
  google_photos: 'YOUR_GOOGLE_PHOTOS_CONNECTOR_ID',
  google_contacts: 'YOUR_GOOGLE_CONTACTS_CONNECTOR_ID',
  google_analytics: 'YOUR_GOOGLE_ANALYTICS_CONNECTOR_ID',
  googlemeet: 'YOUR_GOOGLEMEET_CONNECTOR_ID',
  linkedin: 'YOUR_LINKEDIN_CONNECTOR_ID',
  github: 'YOUR_GITHUB_CONNECTOR_ID',
};

// Whether the user belongs to a team-plan workspace. Kept for compatibility;
// team-account access no longer depends on the plan — it depends on the
// team owning a TeamConnection for the service.
export async function isTeamPlanMember(base44, user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (user.plan === 'team') return true;
  try {
    const team = await getMyTeam(base44, user);
    return !!team;
  } catch (e) {
    return false;
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────

const teamCache = new Map(); // userId -> { team, at }
const TEAM_CACHE_MS = 30000;

async function getMyTeam(base44, user) {
  if (!user) return null;
  const cached = teamCache.get(user.id);
  if (cached && Date.now() - cached.at < TEAM_CACHE_MS) return cached.team;
  try {
    const teams = await base44.asServiceRole.entities.Team.list('-updated_date', 200);
    const team = (teams || []).find(t =>
      (t.member_ids || []).includes(user.id) || t.team_lead_id === user.id) || null;
    teamCache.set(user.id, { team, at: Date.now() });
    return team;
  } catch (e) {
    return null;
  }
}

async function getActiveTeamConnection(base44, teamId, service) {
  try {
    const list = await base44.asServiceRole.entities.TeamConnection.filter(
      { team_id: teamId, service, active: true }, '-created_date', 1);
    const arr = Array.isArray(list) ? list : (list?.items || []);
    return arr[0] || null;
  } catch (e) {
    return null;
  }
}

async function tryAppUser(base44, connectorId) {
  if (!connectorId) return null;
  try {
    const conn = await base44.asServiceRole.connectors.getCurrentAppUserConnection(connectorId);
    if (conn && conn.accessToken) {
      return { accessToken: conn.accessToken, connectionConfig: conn.connectionConfig };
    }
  } catch (e) { /* no per-user connection */ }
  return null;
}

async function tryShared(base44, type) {
  try {
    const conn = await base44.asServiceRole.connectors.getConnection(type);
    if (conn && conn.accessToken) {
      return { accessToken: conn.accessToken, connectionConfig: conn.connectionConfig };
    }
  } catch (e) { /* no shared connection */ }
  return null;
}

// The caller's own per-user connection (used for identity display).
export async function getOwnConnection(base44, type) {
  return await tryAppUser(base44, CONNECTOR_IDS[type]);
}

// Attribution: every write action through a team account is logged with the
// signed-in member, plus the last-use stamp shown on the team's card.
async function logTeamAccountAction(base44, user, team, type, action, tc) {
  try {
    await base44.asServiceRole.entities.AuditLog.create({
      user_id: user.id, user_email: user.email, user_name: user.full_name || user.email,
      action: 'team_account_use', entity_type: 'TeamConnection', entity_id: tc?.id, entity_name: type,
      details: `${user.full_name || user.email} ${action} through the team ${type} connection (${team.name})`,
      team_id: team.id,
    });
    if (tc?.id) {
      await base44.asServiceRole.entities.TeamConnection.update(tc.id, {
        last_used_date: new Date().toISOString(),
        last_used_by: user.full_name || user.email,
      });
    }
  } catch (e) {
    console.error('team attribution log failed:', e?.message || e);
  }
}

// ── Resolution ────────────────────────────────────────────────────────────

export async function resolveConnection(base44, type, opts = {}) {
  let user = null;
  try { user = await base44.auth.me(); } catch (e) { /* scheduled / no user context */ }

  // 1. Team workspace context — the team's account comes first.
  if (user && user.active_workspace === 'team' && user.active_team_id) {
    try {
      const team = await getMyTeam(base44, user);
      if (team && team.id === user.active_team_id) {
        const tc = await getActiveTeamConnection(base44, team.id, type);
        if (tc) {
          const isOwner = tc.connected_by_id === user.id;
          const conn = (isOwner ? await tryAppUser(base44, CONNECTOR_IDS[type]) : null)
            || await tryShared(base44, type);
          if (conn) {
            if (opts.logAction) {
              await logTeamAccountAction(base44, user, team, type, opts.logAction, tc);
            }
            return { accessToken: conn.accessToken, connectionConfig: conn.connectionConfig, source: 'team' };
          }
        }
      }
    } catch (e) { /* fall through to personal */ }
  }

  // 2. Personal: the caller's own per-user connection — admins included.
  const own = await tryAppUser(base44, CONNECTOR_IDS[type]);
  if (own) {
    return { accessToken: own.accessToken, connectionConfig: own.connectionConfig, source: 'app_user' };
  }

  // 3. Scheduled / no user context: the workspace's shared connection keeps
  //    background automations running.
  if (!user) {
    const shared = await tryShared(base44, type);
    if (shared) {
      return { accessToken: shared.accessToken, connectionConfig: shared.connectionConfig, source: 'shared' };
    }
  }

  return null;
}

// Reports whether the CURRENT user has their OWN per-user connection for a
// service (the personal Connected Accounts panel). Shared connections are
// never reported — the panel shows personal accounts only, admins included.
export async function checkConnection(base44, type) {
  const conn = await tryAppUser(base44, CONNECTOR_IDS[type]);
  return conn ? { connected: true, source: 'app_user' } : { connected: false, source: null };
}

// Fetches the connected account's display identity (email/name/username) from
// the provider's userinfo endpoint, so the Connected Accounts panel can show
// WHICH account each service is tied to. Best-effort — returns null on failure.
export async function getAccountIdentity(type, accessToken) {
  try {
    if (['gmail', 'googlecalendar', 'googlesheets', 'googledrive', 'googleforms', 'googledocs', 'google_contacts', 'google_analytics', 'googlemeet', 'google_photos'].includes(type)) {
      const r = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${accessToken}` } });
      if (r.ok) { const j = await r.json(); return { email: j.email || null, name: j.name || null, username: j.email || null }; }
    } else if (['meta_ads', 'facebook_pages'].includes(type)) {
      const r = await fetch('https://graph.facebook.com/v25.0/me?fields=name,email', { headers: { Authorization: `Bearer ${accessToken}` } });
      if (r.ok) { const j = await r.json(); return { email: j.email || null, name: j.name || null, username: j.name || null }; }
    } else if (type === 'instagram') {
      const r = await fetch(`https://graph.instagram.com/me?fields=id,username&access_token=${accessToken}`);
      if (r.ok) { const j = await r.json(); return { email: null, name: j.username || null, username: j.username || null }; }
    } else if (type === 'linkedin') {
      const r = await fetch('https://api.linkedin.com/v2/userinfo', { headers: { Authorization: `Bearer ${accessToken}` } });
      if (r.ok) { const j = await r.json(); return { email: j.email || null, name: j.name || null, username: j.name || null }; }
    } else if (type === 'github') {
      const r = await fetch('https://api.github.com/user', { headers: { Authorization: `Bearer ${accessToken}` } });
      if (r.ok) { const j = await r.json(); return { email: j.email || null, name: j.name || j.login || null, username: j.login || null }; }
    }
  } catch (e) { /* ignore — identity is best-effort */ }
  return null;
}