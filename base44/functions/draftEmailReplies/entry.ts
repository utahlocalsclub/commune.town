import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Draft an AI reply for emails that need one. Called on-demand from the Hub
// Email "Review" tab (one triage record at a time via triageId) — NOT on a
// schedule. Skips emails the rep sent themselves and dedupes by thread so a
// single conversation only ever gets one draft. Creates a PendingMessage
// (channel=email, status=pending) that lands in the review queue, then marks
// the triage record handled so it won't be redrafted.

const GMAIL = 'https://gmail.googleapis.com/gmail/v1';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const singleId = body?.triageId || null;

    // User's own email — never draft a reply to an email the rep sent.
    const caller = await base44.auth.me().catch(() => null);
    let userEmail = '';
    try {
      const conn = await resolveConnection(base44, 'gmail');
      if (conn) {
        const pr = await fetch(`${GMAIL}/users/me/profile`, { headers: { Authorization: `Bearer ${conn.accessToken}` } });
        if (pr.ok) userEmail = ((await pr.json()).emailAddress || '').toLowerCase();
      }
    } catch {}

    let triageRecords;
    if (singleId) {
      const one = await base44.asServiceRole.entities.EmailTriage.get(singleId).catch(() => null);
      triageRecords = one ? [one] : [];
    } else {
      triageRecords = await base44.asServiceRole.entities.EmailTriage
        .filter({ action_needed: true, handled: false }, '-received_date', 50)
        .catch(() => []);
    }

    // Skip self (sent emails mis-triaged before the fix)
    triageRecords = (triageRecords || []).filter(t => {
      const from = (t.from_email || '').toLowerCase();
      return userEmail ? from !== userEmail : true;
    });

    // Dedupe by thread — only one draft per conversation (latest message)
    const byThread = new Map();
    for (const t of triageRecords) {
      const key = t.thread_id || t.id;
      if (!byThread.has(key)) byThread.set(key, t);
    }
    const deduped = [...byThread.values()];

    let drafted = 0, skipped = 0, errors = 0;
    let createdDraft = null;

    for (const t of deduped) {
      try {
        if (caller && caller.role !== 'admin' && t.created_by_id && t.created_by_id !== caller.id) {
          skipped++;
          continue;
        }
        // Already has a pending draft? Don't redraft.
        const existing = await base44.asServiceRole.entities.PendingMessage
          .filter({ automation_id: t.id, status: 'pending' }, '-created_date', 1).catch(() => []);
        if (existing && existing.length) {
          if (singleId) createdDraft = existing[0];
          if (!t.handled) await base44.asServiceRole.entities.EmailTriage.update(t.id, { handled: true }).catch(() => {});
          skipped++;
          continue;
        }

        let contact = null;
        if (t.contact_id) contact = await base44.asServiceRole.entities.Contact.get(t.contact_id).catch(() => null);

        const prompt = `You are drafting a reply email on behalf of a sales rep at Example Co.

INCOMING EMAIL:
From: ${t.from_name || ''} <${t.from_email}>
Subject: ${t.subject || '(no subject)'}
Body: ${t.snippet || '(empty)'}

AI TRIAGE SUMMARY: ${t.ai_summary || '(none)'}
AI RECOMMENDATION: ${t.recommendation || '(none)'}
URGENCY: ${t.urgency || 'low'}
${contact ? `CONTACT CONTEXT: ${contact.name || ''}${contact.company ? ' at ' + contact.company : ''}${contact.notes ? '\nNotes: ' + String(contact.notes).slice(0, 300) : ''}` : 'CONTACT CONTEXT: (no matching contact)'}

Draft a SHORT, warm, casual-professional reply that sounds like one real person answering someone they actually know:
- 2-4 sentences. Addresses the sender's question and takes the recommended action (confirm a call, provide info, propose a time, etc.)
- Friendly and professional but relaxed — no stiff corporate filler ("I hope this email finds you well", "Dear Sir/Madam", "at your earliest convenience")
- Sign off with just "{{sender_name}}" on its own line — no "Best," unless it fits naturally
- Does NOT include the original message quote or any preamble about being an AI
- Format as real HTML: <p> tags with SHORT paragraphs and real line breaks — never one long run-on block

Return JSON: { "subject": "Re: ...", "body_html": "<p>...</p>" }`;

        const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt,
          response_json_schema: {
            type: 'object',
            properties: { subject: { type: 'string' }, body_html: { type: 'string' } },
          },
        });

        const subject = res.subject || (t.subject && t.subject.toLowerCase().startsWith('re:') ? t.subject : 'Re: ' + (t.subject || 'your email'));
        const html = res.body_html || '<p>Thanks for your email — I\'ll get back to you shortly.</p>';

        const ownerId = t.created_by_id || caller?.id || null;
        const created = await base44.asServiceRole.entities.PendingMessage.create({
          channel: 'email',
          status: 'pending',
          to: t.from_email,
          subject,
          body: html,
          contact_id: t.contact_id || null,
          contact_name: t.contact_name || t.from_name || t.from_email,
          automation_id: t.id,
          automation_name: 'Email Triage',
          step_index: 0,
          template_name: 'AI Drafted Reply',
          owner_user_id: ownerId,
        });
        if (singleId) createdDraft = created;

        await base44.asServiceRole.entities.EmailTriage.update(t.id, { handled: true }).catch(() => {});
        drafted++;
      } catch (e) {
        console.error('draft error for triage', t?.id, e?.message);
        errors++;
      }
    }

    return Response.json({
      status: 'ok', drafted, skipped, errors, considered: deduped.length,
      draft: createdDraft ? { id: createdDraft.id, subject: createdDraft.subject, body: createdDraft.body, to: createdDraft.to } : null,
    });
  } catch (err) {
    console.error('draftEmailReplies error:', err);
    return Response.json({ error: err?.message || 'Drafting failed' }, { status: 500 });
  }
}