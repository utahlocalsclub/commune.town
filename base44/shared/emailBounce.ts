// Bad contact info handling shared by emailBounceSweep (finds bounces in
// Gmail) and findCorrectEmails (reports comm errors, finds replacements and
// puts the contact back in workflows / call lists). A bounced address is
// remembered forever on the contact (bounced_emails) so sendGmail never mails
// it again; bad numbers are kept in bad_phones.
import { b64urlDecode, getHeader } from './gmailBody.ts';

export const BAD_EMAIL_TAG = 'Bad Email';
export const FIX_TASK_PREFIX = 'Find correct';
const EMAIL_RE = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;

export const isValidEmail = (e) => /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(String(e || '').trim());
export const isValidPhone = (p) => String(p || '').replace(/\D/g, '').length >= 10;
export const phoneKey = (p) => String(p || '').replace(/\D/g, '').slice(-10);
export const emailsIn = (s) => (String(s || '').match(EMAIL_RE) || []).map(e => e.toLowerCase());

function allText(payload) {
  if (!payload) return '';
  let out = payload.body?.data ? b64urlDecode(payload.body.data) + '\n' : '';
  for (const p of payload.parts || []) out += allText(p);
  return out;
}

export function parseBounce(msg) {
  const header = getHeader(msg.payload, 'X-Failed-Recipients');
  const text = allText(msg.payload);
  const strong = [
    header,
    (text.match(/Final-Recipient:\s*rfc822;\s*(\S+)/i) || [])[1],
    (text.match(/wasn't delivered to\s+(\S+)/i) || [])[1],
    (text.match(/Original-Recipient:\s*rfc822;\s*(\S+)/i) || [])[1],
  ].flatMap(emailsIn);
  const quotedTo = (text.match(/^To:\s*(.+)$/im) || [])[1];
  return { primary: [...new Set(strong)], fallback: [...new Set([...emailsIn(quotedTo), ...emailsIn(text)])] };
}

const tomorrow9 = () => { const d = new Date(Date.now() + 86400000); d.setUTCHours(16, 0, 0, 0); return d.toISOString(); };

async function openFixTasks(sr, contactId) {
  const open = await sr.entities.TodoItem.filter({ contact_id: contactId, status: 'pending' }, '-created_date', 20).catch(() => []);
  return (open || []).filter(t => (t.title || '').startsWith(FIX_TASK_PREFIX));
}

async function addFixTask(sr, contact, what, why, ownerId) {
  const open = await openFixTasks(sr, contact.id);
  if (open.some(t => t.title.startsWith(`${FIX_TASK_PREFIX} ${what}`))) return;
  await sr.entities.TodoItem.create({
    title: `${FIX_TASK_PREFIX} ${what} for ${contact.name || 'contact'}`,
    description: `${why}\n\nOpen Today → Bad Contact Info and press "Find correct contact info" to look up a new one. If one is found it's saved and the contact goes back on your lists and workflows.`,
    status: 'pending', priority: 'medium', due_date: tomorrow9(),
    contact_id: contact.id, contact_name: contact.name || '', owner_id: ownerId || contact.created_by_id || null, tags: [BAD_EMAIL_TAG],
  }).catch((e) => console.error('fix task create failed:', e.message));
}

// Flag the contact, stop every workflow mailing that address, and add a task
// for tomorrow. quiet = called from the contact card's comm error, which
// already wrote the tag + activity entry itself.
export async function markBounced(sr, contact, badEmail, { quiet = false } = {}) {
  const bad = badEmail.toLowerCase();
  const known = (contact.bounced_emails || []).map(e => e.toLowerCase());
  if (known.includes(bad) && contact.email_fix_status === 'needs_fix') return false;
  if (known.includes(bad) && !quiet) return false;
  const isPrimary = (contact.email || '').toLowerCase() === bad;
  const now = new Date().toISOString();
  const patch = { bounced_emails: [...new Set([...known, bad])] };
  if (isPrimary) {
    Object.assign(patch, { email_bounced: true, email_bounced_at: now, email_fix_status: 'needs_fix', email_fix_note: '' });
    // A bounce is a communication error on the card: red Comm Error button,
    // red email field, counted like one logged by hand.
    if (!quiet) Object.assign(patch, {
      tags: [...new Set([...(contact.tags || []), BAD_EMAIL_TAG, 'Comm Error'])],
      comm_errors_count: (contact.comm_errors_count || 0) + 1,
      activity_log: [...(contact.activity_log || []), { type: 'comm_error', counter: 'comm_error', timestamp: now, note: `Communication Error: email bounced on ${bad} (returned to sender, not a real address). Automated emails stopped. Get a new email address.` }],
    });
  }
  await sr.entities.Contact.update(contact.id, patch);

  const byContact = await sr.entities.WorkflowEnrollment.filter({ contact_id: contact.id, status: { $in: ['active', 'paused'] } }, '-updated_date', 50).catch(() => []);
  const byEmail = await sr.entities.WorkflowEnrollment.filter({ contact_email: { $in: [bad, badEmail] }, status: { $in: ['active', 'paused'] } }, '-updated_date', 50).catch(() => []);
  const enrollments = [...new Map([...(byContact || []), ...(byEmail || [])].map(e => [e.id, e])).values()];
  for (const e of enrollments) {
    await sr.entities.WorkflowEnrollment.update(e.id, {
      status: 'stopped', stop_reason: 'email_bounced', next_step_at: null, completed_at: now,
      log: [...(e.log || []), { step: e.current_step_index || 0, type: 'bounce', result: 'stopped', timestamp: now, note: `${bad} is a bad address` }],
    }).catch(() => {});
  }
  if (isPrimary) {
    await addFixTask(sr, contact, 'email', `The email ${bad} isn't working${quiet ? ' (marked as a communication error)' : ' (it bounced back)'}. All automated emails to ${contact.name || 'this contact'} are stopped${enrollments.length ? ` (${enrollments.length} workflow${enrollments.length > 1 ? 's' : ''} paused)` : ''}.`, enrollments[0]?.user_id);
  }
  return true;
}

// Bad phone number reported from the contact card's comm error.
export async function markBadPhone(sr, contact, badPhone) {
  const key = phoneKey(badPhone);
  const known = (contact.bad_phones || []).map(phoneKey);
  await sr.entities.Contact.update(contact.id, {
    bad_phones: [...new Set([...(contact.bad_phones || []), ...(known.includes(key) ? [] : [badPhone])])],
    phone_fix_status: 'needs_fix', phone_fix_note: '',
  });
  await addFixTask(sr, contact, 'phone number', `The number ${badPhone} isn't working (marked as a communication error), so ${contact.name || 'this contact'} is off your call lists until a working number is found.`);
}

// Nothing left to fix → drop the comm error so they come back onto call lists.
function clearedPatch(contact, kindFixed) {
  const other = kindFixed === 'email' ? contact.phone_fix_status : contact.email_fix_status;
  if (other === 'needs_fix' || other === 'not_found') return {};
  return { tags: (contact.tags || []).filter(t => t !== BAD_EMAIL_TAG && t !== 'Comm Error' && t !== 'Bad #'), comm_errors_count: 0 };
}

async function closeTasks(sr, contactId, what, note) {
  for (const t of (await openFixTasks(sr, contactId)).filter(t => t.title.startsWith(`${FIX_TASK_PREFIX} ${what}`))) {
    await sr.entities.TodoItem.update(t.id, { status: 'completed', outcome_notes: note }).catch(() => {});
  }
}

// Save the new address and put the contact back into every workflow the
// bounce stopped, re-sending the email that bounced.
export async function applyNewEmail(sr, contact, newEmail, note) {
  const now = new Date().toISOString();
  const cleared = clearedPatch(contact, 'email');
  await sr.entities.Contact.update(contact.id, {
    email: newEmail, email_bounced: false, email_fix_status: 'found', email_fix_note: note || '',
    tags: (cleared.tags || contact.tags || []).filter(t => t !== BAD_EMAIL_TAG),
    ...(cleared.comm_errors_count === 0 ? { comm_errors_count: 0 } : {}),
    activity_log: [...(contact.activity_log || []), { type: 'email', timestamp: now, note: `Email address replaced: ${contact.email || '(none)'} → ${newEmail}. ${note || ''}`.trim() }],
  });
  const stopped = await sr.entities.WorkflowEnrollment.filter({ contact_id: contact.id, stop_reason: 'email_bounced' }, '-updated_date', 20).catch(() => []);
  for (const e of stopped || []) {
    const lastSent = [...(e.log || [])].reverse().find(l => l.type === 'email' && l.result === 'sent');
    await sr.entities.WorkflowEnrollment.update(e.id, {
      status: 'active', stop_reason: '', completed_at: null, next_step_at: now, contact_email: newEmail,
      current_step_index: lastSent ? lastSent.step : (e.current_step_index || 0),
      log: [...(e.log || []), { step: lastSent ? lastSent.step : (e.current_step_index || 0), type: 'bounce', result: 'requeued', timestamp: now, note: `New address ${newEmail}, re-sending` }],
    }).catch(() => {});
  }
  await closeTasks(sr, contact.id, 'email', `New email: ${newEmail}`);
  return (stopped || []).length;
}

// Replace every bad number on the card with the working one.
export async function applyNewPhone(sr, contact, newPhone, note) {
  const now = new Date().toISOString();
  const bad = new Set((contact.bad_phones || []).map(phoneKey));
  const patch = { phone_fix_status: 'found', phone_fix_note: note || '', ...clearedPatch(contact, 'phone') };
  const slots = ['phone', 'phone_secondary', 'mobile'].filter(f => contact[f] && bad.has(phoneKey(contact[f])));
  if (slots.length) { patch[slots[0]] = newPhone; slots.slice(1).forEach(f => { patch[f] = ''; }); }
  else patch.phone = newPhone;
  if ((contact.phone_numbers || []).length) patch.phone_numbers = contact.phone_numbers.filter(p => !bad.has(phoneKey(p.number)));
  patch.activity_log = [...(contact.activity_log || []), { type: 'call', timestamp: now, note: `Phone number replaced with ${newPhone}. ${note || ''}`.trim() }];
  await sr.entities.Contact.update(contact.id, patch);
  await closeTasks(sr, contact.id, 'phone', `New number: ${newPhone}`);
}