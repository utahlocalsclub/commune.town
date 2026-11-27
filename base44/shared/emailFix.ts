// AI lookup of a working email / phone for a contact flagged with bad info.
// Shared by findCorrectEmails (button presses) and emailBounceSweep (runs
// automatically the moment a bounce is found).
import { applyNewEmail, applyNewPhone, isValidEmail, isValidPhone, phoneKey, FIX_TASK_PREFIX } from './emailBounce.ts';

async function lookUp(sr, c, wantEmail, wantPhone) {
  const badE = (c.bounced_emails || []).join(', ');
  const badP = (c.bad_phones || []).join(', ');
  const prompt = `Find real, currently working contact info for this business contact.
${wantEmail ? `Need: EMAIL. These emails don't work, do NOT return them: ${badE || '(old one)'}` : ''}
${wantPhone ? `Need: PHONE NUMBER. These numbers don't work, do NOT return them: ${badP || '(old one)'}` : ''}
Name: ${c.name || ''}
Company: ${c.company || (c.is_company ? c.name : '')}
Website: ${c.website || ''}
Address: ${[c.street, c.city, c.state].filter(Boolean).join(', ')}
Look at their website contact page, Google Business Profile, Facebook page, and business directories. Only return info you actually found published for this exact business/person; leave a field empty if not found.`;
  const r = await sr.integrations.Core.InvokeLLM({
    prompt, add_context_from_internet: true, model: 'gemini_3_flash',
    response_json_schema: { type: 'object', properties: { email: { type: 'string' }, phone: { type: 'string' }, source: { type: 'string' }, confidence: { type: 'string', enum: ['high', 'medium', 'low'] } } },
  });
  if (r?.confidence === 'low') return {};
  const email = String(r?.email || '').trim().toLowerCase();
  const phone = String(r?.phone || '').trim();
  const out = { source: r?.source || 'web search' };
  if (wantEmail && isValidEmail(email) && !(c.bounced_emails || []).map(e => e.toLowerCase()).includes(email)) out.email = email;
  if (wantPhone && isValidPhone(phone) && !(c.bad_phones || []).map(phoneKey).includes(phoneKey(phone))) out.phone = phone;
  return out;
}

async function flagNotFound(sr, c, what) {
  const field = what === 'email' ? { email_fix_status: 'not_found', email_fix_note: 'AI could not find a working address.' } : { phone_fix_status: 'not_found', phone_fix_note: 'AI could not find a working number.' };
  await sr.entities.Contact.update(c.id, field);
  const open = await sr.entities.TodoItem.filter({ contact_id: c.id, status: 'pending' }, '-created_date', 20).catch(() => []);
  for (const t of (open || []).filter(t => (t.title || '').startsWith(`${FIX_TASK_PREFIX} ${what}`))) {
    await sr.entities.TodoItem.update(t.id, { priority: 'high', description: `${t.description || ''}\n\nThe AI searched and could NOT find one. Look it up yourself and type it in on the contact card or under Today → Bad Contact Info.` }).catch(() => {});
  }
}

export async function fixOne(sr, c) {
  const wantEmail = c.email_fix_status === 'needs_fix';
  const wantPhone = c.phone_fix_status === 'needs_fix';
  let hit = {};
  try { hit = await lookUp(sr, c, wantEmail, wantPhone); } catch (e) { console.error('lookup failed for', c.id, e.message); }
  const res = { id: c.id, name: c.name };
  let fresh = c;
  if (wantEmail) {
    if (hit.email) { res.requeued = await applyNewEmail(sr, fresh, hit.email, `Found by AI (${hit.source}).`); res.email = hit.email; fresh = await sr.entities.Contact.get(c.id); }
    else { await flagNotFound(sr, c, 'email'); res.emailNotFound = true; }
  }
  if (wantPhone) {
    if (hit.phone) { await applyNewPhone(sr, fresh, hit.phone, `Found by AI (${hit.source}).`); res.phone = hit.phone; }
    else { await flagNotFound(sr, c, 'phone'); res.phoneNotFound = true; }
  }
  res.status = (res.email || res.phone) ? 'found' : 'not_found';
  return res;
}