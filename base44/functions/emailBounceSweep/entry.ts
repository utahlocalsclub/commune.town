import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';
import { parseBounce, markBounced } from '../../shared/emailBounce.ts';
import { fixOne } from '../../shared/emailFix.ts';

// Finds "address not found / undeliverable" bounce messages in Gmail, flags
// the contact's address as bad, stops their workflows, and adds a task for
// tomorrow to find the right address. Safe to run repeatedly.
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

export default async function emailBounceSweep(req) {
  try {
    const base44 = createClientFromRequest(req);
    const caller = await base44.auth.me().catch(() => null);
    if (caller && caller.role !== 'admin') return Response.json({ error: 'Admins only' }, { status: 403 });
    const sr = base44.asServiceRole;

    const conn = await resolveConnection(base44, 'gmail');
    if (!conn) return Response.json({ error: 'Gmail not connected' }, { status: 400 });
    const auth = { Authorization: `Bearer ${conn.accessToken}` };

    let me = '';
    const pr = await fetch(`${GMAIL}/profile`, { headers: auth, signal: AbortSignal.timeout(10000) }).catch(() => null);
    if (pr?.ok) me = ((await pr.json()).emailAddress || '').toLowerCase();

    const q = 'from:(mailer-daemon OR postmaster) newer_than:3d';
    const lr = await fetch(`${GMAIL}/messages?maxResults=50&q=${encodeURIComponent(q)}`, { headers: auth, signal: AbortSignal.timeout(15000) });
    if (!lr.ok) return Response.json({ error: `Gmail list failed: ${lr.status}` }, { status: 500 });
    const ids = ((await lr.json()).messages || []).map(m => m.id);

    const results = { bounces: ids.length, flagged: 0, alreadyHandled: 0, noContact: 0 };
    for (let i = 0; i < ids.length; i += 6) {
      const msgs = await Promise.all(ids.slice(i, i + 6).map(id =>
        fetch(`${GMAIL}/messages/${id}?format=full`, { headers: auth, signal: AbortSignal.timeout(15000) }).then(r => r.ok ? r.json() : null).catch(() => null)));
      for (const msg of msgs) {
        if (!msg) continue;
        const { primary, fallback } = parseBounce(msg);
        const skip = (e) => !e || e === me || /mailer-daemon|postmaster|googlemail\.com$|google\.com$/.test(e);
        const candidates = (primary.length ? primary : fallback).filter(e => !skip(e));
        let matched = false;
        for (const addr of candidates) {
          const contacts = await sr.entities.Contact.filter({ $or: [{ email: addr }, { email_secondary: addr }, { additional_emails: addr }] }, '-updated_date', 10).catch(() => []);
          for (const c of contacts || []) {
            matched = true;
            if (await markBounced(sr, c, addr)) results.flagged++;
            else results.alreadyHandled++;
          }
          if (matched) break;
        }
        if (!matched) results.noContact++;
      }
    }
    // Right away, have the AI look for a working address for every contact
    // still waiting on one (newly bounced first). Found = saved + workflows resume.
    const waiting = (await sr.entities.Contact.filter({ email_fix_status: 'needs_fix' }, '-email_bounced_at', 8).catch(() => [])) || [];
    results.aiFound = 0; results.aiNotFound = 0;
    for (let i = 0; i < waiting.length; i += 4) {
      const settled = await Promise.allSettled(waiting.slice(i, i + 4).map(c => fixOne(sr, c)));
      settled.forEach(s => { if (s.status === 'fulfilled') { if (s.value.email) results.aiFound++; else results.aiNotFound++; } else console.error(s.reason); });
    }
    console.log('emailBounceSweep:', JSON.stringify(results));
    return Response.json({ success: true, ...results });
  } catch (err) {
    console.error('emailBounceSweep error:', err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}