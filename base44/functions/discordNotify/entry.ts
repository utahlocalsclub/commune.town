import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { isAppOwner } from '../../shared/resolveConnection.ts';

// Posts a Discord embed to the webhook URL configured for `channel_key`.
// Body: { channel_key, title, description, url, color, fields, team_id }
// action defaults to 'send'; 'test' uses the same path with a test payload.
export default async function discordNotify(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    const body = await req.json().catch(() => ({}));
    const asArr = (x) => Array.isArray(x) ? x : (x?.items || []);

    // The acting user's Discord config, or their team's. Never the first
    // config in the app — that posted one user's leads into another user's server.
    let config = null;
    const teamId = body.team_id || null;
    if (teamId) {
      if (user && !isAppOwner(user)) {
        const teams = asArr(await base44.asServiceRole.entities.Team.filter({ id: teamId }).catch(() => []));
        const team = teams[0];
        const member = team && (team.team_lead_id === user.id || (team.member_ids || []).includes(user.id));
        if (!member) {
          return Response.json({ skipped: true, reason: 'Not a member of this team' }, { status: 200 });
        }
      }
      const matches = asArr(await base44.asServiceRole.entities.DiscordConfig.filter({ team_id: teamId }).catch(() => []));
      config = matches.find((c) => c.active !== false) || null;
    }
    if (!config) {
      const actingId = body.user_id || body.created_by_id || user?.id || null;
      if (!actingId) {
        return Response.json({ skipped: true, reason: 'No Discord config for this user' }, { status: 200 });
      }
      const matches = asArr(await base44.asServiceRole.entities.DiscordConfig.filter({ created_by_id: actingId }).catch(() => []));
      config = matches.find((c) => !c.team_id && c.active !== false) || matches.find((c) => c.active !== false) || null;
    }
    if (!config) {
      return Response.json({ skipped: true, reason: 'No Discord config for this user' }, { status: 200 });
    }

    const channelKey = body.channel_key;
    if (!channelKey) return Response.json({ error: 'channel_key required' }, { status: 400 });
    const webhook = config.channel_webhooks?.[channelKey];
    if (!webhook) {
      return Response.json({ error: `No webhook URL configured for channel "${channelKey}".` }, { status: 400 });
    }

    const embed = {
      title: body.title || 'Notification',
      description: body.description || undefined,
      url: body.url || undefined,
      color: typeof body.color === 'number' ? body.color : 0x3b82f6,
      fields: (body.fields || []).map((f) => ({ name: f.name, value: String(f.value), inline: f.inline !== false })),
      timestamp: new Date().toISOString(),
      footer: { text: 'Commune.town' },
    };

    const r = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Commune.town', embeds: [embed] }),
    });
    if (!r.ok) {
      const t = await r.text();
      console.error('Discord webhook rejected:', t);
      return Response.json({ error: `Discord rejected the message: ${t.slice(0, 200)}` }, { status: 400 });
    }
    return Response.json({ success: true });
  } catch (err) {
    console.error('discordNotify error:', err);
    return Response.json({ error: err.message || 'Discord notify failed' }, { status: 500 });
  }
}