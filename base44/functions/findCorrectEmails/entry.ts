import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { applyNewEmail, applyNewPhone, markBounced, markBadPhone, isValidEmail, isValidPhone, phoneKey } from '../../shared/emailBounce.ts';
import { fixOne as fixWithAI } from '../../shared/emailFix.ts';

// "Find correct contact info". Modes:
//  { contactId, report: [{kind:'email'|'phone', value}] } — comm error on the card named the bad info
//  { contactId, manualEmail } — a hand-typed email OR phone number
//  { contactId, aiFind: true } — AI searches for this one contact (contact card button)
//  {} — the AI searches the web for working emails/phones for every flagged contact
const PER_CALL = 8;
const OPEN = ['needs_fix'];
const fixOne = (base44, c) => fixWithAI(base44.asServiceRole, c);

async function getOwnContact(base44, id) {
  // User-scoped read: only contacts this user can see can be changed.
  return base44.entities.Contact.get(id).catch((e) => (e.status === 404 ? null : Promise.reject(e)));
}

export default async function findCorrectEmails(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch(() => null);
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const sr = base44.asServiceRole;
    const { contactId, manualEmail, report, aiFind } = await req.json().catch(() => ({}));

    if (Array.isArray(report)) {
      let c = contactId && await getOwnContact(base44, contactId);
      if (!c) return Response.json({ error: 'Contact not found' }, { status: 404 });
      for (const r of report) {
        if (r.kind === 'email' && isValidEmail(r.value)) await markBounced(sr, c, String(r.value).trim(), { quiet: true });
        else if (r.kind === 'phone' && r.value) await markBadPhone(sr, c, String(r.value).trim());
        c = await sr.entities.Contact.get(c.id);
      }
      return Response.json({ success: true });
    }

    if (aiFind) {
      const c = contactId && await getOwnContact(base44, contactId);
      if (!c) return Response.json({ error: 'Contact not found' }, { status: 404 });
      // A "not found" contact can be searched again from the card.
      const retry = { ...c };
      if (c.email_fix_status === 'not_found') retry.email_fix_status = 'needs_fix';
      if (c.phone_fix_status === 'not_found') retry.phone_fix_status = 'needs_fix';
      const result = await fixOne(base44, retry);
      return Response.json({ success: true, results: [result], remaining: 0 });
    }

    if (manualEmail !== undefined) {
      const value = String(manualEmail || '').trim();
      const c = contactId && await getOwnContact(base44, contactId);
      if (!c) return Response.json({ error: 'Contact not found' }, { status: 404 });
      if (value.includes('@')) {
        const email = value.toLowerCase();
        if (!isValidEmail(email)) return Response.json({ error: 'Enter a valid email or phone number' }, { status: 400 });
        if ((c.bounced_emails || []).map(e => e.toLowerCase()).includes(email)) return Response.json({ error: 'That address already bounced' }, { status: 400 });
        const requeued = await applyNewEmail(sr, c, email, 'Entered by hand.');
        return Response.json({ success: true, results: [{ id: c.id, name: c.name, status: 'found', email, requeued }], remaining: 0 });
      }
      if (!isValidPhone(value)) return Response.json({ error: 'Enter a valid email or phone number' }, { status: 400 });
      if ((c.bad_phones || []).map(phoneKey).includes(phoneKey(value))) return Response.json({ error: 'That number is already marked bad' }, { status: 400 });
      await applyNewPhone(sr, c, value, 'Entered by hand.');
      return Response.json({ success: true, results: [{ id: c.id, name: c.name, status: 'found', phone: value }], remaining: 0 });
    }

    const q = { $or: [{ email_fix_status: { $in: OPEN } }, { phone_fix_status: { $in: OPEN } }] };
    const batch = (await base44.entities.Contact.filter(q, '-updated_date', PER_CALL)) || [];
    const results = [];
    for (let i = 0; i < batch.length; i += 4) {
      const settled = await Promise.allSettled(batch.slice(i, i + 4).map(c => fixOne(base44, c)));
      settled.forEach(s => { if (s.status === 'fulfilled') results.push(s.value); else console.error(s.reason); });
    }
    const left = (await base44.entities.Contact.filter(q, '-updated_date', 200)) || [];
    return Response.json({ success: true, results, remaining: left.length });
  } catch (err) {
    console.error('findCorrectEmails error:', err);
    return Response.json({ error: err.message }, { status: 500 });
  }
}