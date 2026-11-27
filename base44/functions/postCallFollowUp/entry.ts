import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';

function base64UrlEncode(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Minimal MIME for a plain follow-up email (no attachments).
function buildMime(to, subject, text) {
  const boundary = "alt_" + Math.random().toString(36).slice(2);
  const headers = [
    `To: ${to}`,
    `Subject: ${subject}`,
    `MIME-Version: 1.0`,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ].join('\r\n');
  const body = [
    ``,
    `--${boundary}`,
    `Content-Type: text/plain; charset=UTF-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    text || '',
    ``,
    `--${boundary}`,
    `Content-Type: text/html; charset=UTF-8`,
    `Content-Transfer-Encoding: 8bit`,
    ``,
    (text || '').split(/\n/).map(l => `<div style="margin:0 0 8px 0;line-height:1.5;">${l || '&nbsp;'}</div>`).join(''),
    ``,
    `--${boundary}--`,
  ].join('\r\n');
  return headers + '\r\n' + body;
}

// Automatic post-call follow-up: generates a personalized follow-up email from
// the call context, sends it through the caller's Gmail, then saves a copy to
// the contact's Media section (media_files) and logs an Activity. Failures
// (no Gmail, suppressed contact) are non-fatal — the draft is still saved.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const { contactId, callNote } = await req.json();
    if (!contactId) return Response.json({ error: 'contactId required' }, { status: 400 });

    const contact = await base44.asServiceRole.entities.Contact.get(contactId);
    if (!contact) return Response.json({ error: 'Contact not found' }, { status: 404 });
    if (!contact.email) return Response.json({ skipped: 'no_email' });
    if (contact.do_not_call) return Response.json({ skipped: 'do_not_call' });
    const tags = contact.tags || [];
    if (tags.includes('Not Interested') || tags.includes('Do Not Email')) return Response.json({ skipped: 'suppressed' });

    const conn = await resolveConnection(base44, 'gmail');
    const senderFirst = (user.full_name || '').split(' ')[0] || 'our team';
    const contactFirst = (contact.name || 'there').split(' ')[0];

    // Generate a short, warm, personalized follow-up body.
    let body = '';
    try {
      const prompt =
        'Write a short, warm, professional follow-up email body after a sales phone call. ' +
        'Contact first name: ' + contactFirst + '. ' +
        'Company: ' + (contact.company || 'n/a') + '. ' +
        'Industry: ' + (contact.call_list_industry || (contact.industries || []).join(', ') || 'n/a') + '. ' +
        'Pipeline phase: ' + (contact.pipeline_phase || 'New') + '. ' +
        'Call note: ' + (callNote || contact.call_notes || 'Spoke with contact') + '. ' +
        'Sender first name: ' + senderFirst + '. ' +
        'Under 110 words. Plain text only, no subject line. Reference the call naturally and suggest one clear next step. Sign off with the sender first name.';
      const res = await base44.asServiceRole.integrations.Core.InvokeLLM({ prompt, model: 'gemini_3_flash' });
      body = typeof res === 'string' ? res : (res && (res.text || res.content)) || '';
    } catch (e) { /* fall through to default */ }
    if (!body || body.length < 20) {
      body = `Hi ${contactFirst},\n\nThanks for your time today — it was great connecting. I put together a quick recap and a suggested next step below. Just reply here and we'll get it scheduled.\n\nBest,\n${senderFirst}`;
    }

    const subject = `Following up on our call${contact.company ? ' — ' + contact.company : ''}`;
    const now = new Date().toISOString();

    let sent = false;
    if (conn && conn.accessToken) {
      try {
        const raw = base64UrlEncode(buildMime(contact.email, subject, body));
        const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
          method: 'POST',
          headers: { Authorization: `Bearer ${conn.accessToken}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ raw }),
        });
        sent = r.ok;
        if (!r.ok) console.error('postCallFollowUp gmail send failed:', r.status, await r.text());
      } catch (e) { console.error('postCallFollowUp gmail error:', e.message); }
    }

    // Save a copy to the contact's Media section (media_files) and log activity.
    const mediaEntry = {
      url: null,
      name: `Post-Call Follow-Up — ${new Date().toLocaleDateString()}`,
      type: 'email',
      uploaded_at: now,
      tags: ['post-call-followup'],
      comments: [{ text: `${subject}\n\n${body}`, author: user.full_name, author_id: user.id, timestamp: now }],
    };
    const media_files = [...(contact.media_files || []), mediaEntry];
    const activity_log = [...(contact.activity_log || []), {
      type: 'email',
      timestamp: now,
      note: `Auto post-call follow-up ${sent ? 'sent' : 'drafted (Gmail not connected)'}`,
      details: subject,
    }];
    try {
      await base44.asServiceRole.entities.Contact.update(contactId, {
        media_files, activity_log,
        emails_count: (contact.emails_count || 0) + 1,
        last_activity: now,
      });
    } catch (e) { console.error('postCallFollowUp contact update failed:', e.message); }

    try {
      await base44.asServiceRole.entities.Activity.create({
        type: 'email', subject, description: body,
        status: sent ? 'completed' : 'planned',
        contact_id: contactId, contact_name: contact.name, owner: user.full_name,
      });
    } catch (e) { /* non-critical */ }

    return Response.json({ success: true, sent, contactId, subject });
  } catch (error) {
    console.error('postCallFollowUp error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}