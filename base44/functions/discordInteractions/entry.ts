import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { actingAccountId, onlyOwned } from '../../shared/accountScope.ts';
import nacl from 'npm:tweetnacl@1.0.3';

const BOT_TOKEN = Deno.env.get('DISCORD_BOT_TOKEN');
const APP_ID = Deno.env.get('DISCORD_APP_ID');
const PUBLIC_KEY = Deno.env.get('DISCORD_PUBLIC_KEY');

function hexToBytes(hex) {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

function verifySignature(req, rawBody) {
  const sig = req.headers.get('X-Signature-Ed25519');
  const ts = req.headers.get('X-Signature-Timestamp');
  if (!sig || !ts || !PUBLIC_KEY) return false;
  try {
    const msg = new TextEncoder().encode(ts + rawBody);
    return nacl.sign.detached.verify(msg, hexToBytes(sig), hexToBytes(PUBLIC_KEY));
  } catch (e) {
    console.error('Discord sig verify error:', e);
    return false;
  }
}

async function handleCommand(base44, cmd, opts) {
  if (cmd === 'help') {
    return "**Commune.town Bot** commands:\n• `/lead query: <name>` — search CRM leads\n• `/deals stage: won|lost|open` — list deals\n• `/followups` — overdue follow-ups\n• `/help` — this list";
  }
  if (cmd === 'lead') {
    const q = String(opts.query || '').toLowerCase();
    const ownerId = await actingAccountId(base44);
    const contacts = onlyOwned(await base44.asServiceRole.entities.Contact.filter({ created_by_id: ownerId }, '-created_date', 25), ownerId);
    const matches = (contacts || []).filter(c => (c.name || '').toLowerCase().includes(q) || (c.company || '').toLowerCase().includes(q)).slice(0, 10);
    if (!matches.length) return `No leads found for "${opts.query}".`;
    return `**Leads matching "${opts.query}"**\n` + matches.map(c => `• ${c.name}${c.company ? ' — ' + c.company : ''}${c.phone ? ' · ' + c.phone : ''}${c.pipeline_phase ? ' [' + c.pipeline_phase + ']' : ''}`).join('\n');
  }
  if (cmd === 'deals') {
    const stage = String(opts.stage || 'open').toLowerCase();
    const ownerId = await actingAccountId(base44);
    const opps = onlyOwned(await base44.asServiceRole.entities.Opportunity.filter({ created_by_id: ownerId }, '-updated_date', 50), ownerId);
    let filtered;
    if (stage === 'won') filtered = (opps || []).filter(o => o.status === 'won');
    else if (stage === 'lost') filtered = (opps || []).filter(o => o.status === 'lost');
    else filtered = (opps || []).filter(o => o.status !== 'won' && o.status !== 'lost');
    if (!filtered.length) return `No ${stage} deals.`;
    return `**${stage.toUpperCase()} deals** (${filtered.length})\n` + filtered.slice(0, 15).map(o => `• ${o.name}${o.contact_name ? ' — ' + o.contact_name : ''}${o.expected_revenue ? ' · $' + o.expected_revenue : ''} [${o.status}]`).join('\n');
  }
  if (cmd === 'followups') {
    const now = new Date().toISOString();
    const ownerId = await actingAccountId(base44);
    const contacts = onlyOwned(await base44.asServiceRole.entities.Contact.filter({ followup_date: { $lt: now }, created_by_id: ownerId }), ownerId);
    const list = (contacts || []).slice(0, 15);
    if (!list.length) return 'No overdue follow-ups. 🎉';
    return `**Overdue follow-ups** (${list.length})\n` + list.map(c => `• ${c.name}${c.followup_date ? ' — due ' + new Date(c.followup_date).toLocaleDateString() : ''}${c.phone ? ' · ' + c.phone : ''}`).join('\n');
  }
  return 'Unknown command. Try `/help`.';
}

export default async function discordInteractions(req) {
  const rawBody = await req.text();
  let parsed = {};
  try { parsed = JSON.parse(rawBody); } catch { /* not JSON */ }

  // Register slash commands — invoked from the admin page (has a user session).
  if (parsed.action === 'register') {
    try {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: 'Unauthorized — sign in to register commands.' }, { status: 401 });
    } catch (e) { return Response.json({ error: 'Unauthorized' }, { status: 401 }); }
    if (!BOT_TOKEN || !APP_ID) return Response.json({ error: 'DISCORD_BOT_TOKEN / DISCORD_APP_ID secrets not set.' }, { status: 500 });
    const commands = [
      { name: 'lead', description: 'Search CRM leads by name or company', options: [{ type: 3, name: 'query', description: 'Name or company to search', required: true }] },
      { name: 'deals', description: 'List deals by stage', options: [{ type: 3, name: 'stage', description: 'won, lost, or open', required: false }] },
      { name: 'followups', description: 'Show overdue follow-ups' },
      { name: 'help', description: 'List Commune.town bot commands' },
    ];
    try {
      const r = await fetch(`https://discord.com/api/v10/applications/${APP_ID}/commands`, {
        method: 'PUT',
        headers: { Authorization: `Bot ${BOT_TOKEN}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(commands),
      });
      const j = await r.json();
      if (!r.ok) { console.error('Discord register failed:', j); return Response.json({ error: j.message || 'Register failed' }, { status: 400 }); }
      return Response.json({ success: true, count: commands.length });
    } catch (e) { console.error('Discord register error:', e); return Response.json({ error: e.message }, { status: 500 }); }
  }

  // Discord interaction — verify the Ed25519 signature.
  if (!verifySignature(req, rawBody)) {
    return Response.json({ error: 'invalid request signature' }, { status: 401 });
  }
  if (parsed.type === 1) return Response.json({ type: 1 }); // Pong

  if (parsed.type === 2) {
    const cmd = parsed.data?.name;
    const opts = Object.fromEntries((parsed.data?.options || []).map(o => [o.name, o.value]));
    try {
      const base44 = createClientFromRequest(req);
      const text = await handleCommand(base44, cmd, opts);
      return Response.json({ type: 4, data: { content: text.slice(0, 1900) } });
    } catch (e) {
      console.error('Discord command error:', e);
      return Response.json({ type: 4, data: { content: '⚠️ Command failed: ' + (e.message || '').slice(0, 200) } });
    }
  }
  return Response.json({ type: 4, data: { content: 'Unknown interaction.' } });
}