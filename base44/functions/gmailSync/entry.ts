import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';
import { onlyOwned } from '../../shared/accountScope.ts';

// Syncs recent Gmail inbox messages into the CRM: matches each message to a
// Contact by sender email, logs an Activity + appends to the contact's
// activity_log, and (optionally) uses one LLM call to extract a short note +
// follow-up date per matched contact to update their profile.
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';

function getHeader(payload, name) {
  const h = (payload?.headers || []).find(x => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : '';
}
function emailOf(fromHeader) {
  const m = (fromHeader || '').match(/<([^>]+)>/);
  return (m ? m[1] : (fromHeader || '')).trim().toLowerCase();
}

export default async function gmailSync(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const conn = await resolveActingConnection(base44, 'gmail', user.id);
    if (!conn) return Response.json({ error: 'Gmail not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const auth = { Authorization: `Bearer ${conn.accessToken}` };
    const body = await req.json().catch(() => ({}));
    const max = Math.min(Number(body.maxResults) || 25, 40);

    // 1. List recent inbox messages
    const listRes = await fetch(`${GMAIL}/messages?maxResults=${max}&labelIds=INBOX`, { headers: auth });
    const listJson = await listRes.json();
    if (!listRes.ok) return Response.json({ error: listJson.error?.message || 'Gmail list failed' }, { status: listRes.status });
    const ids = (listJson.messages || []).map(m => m.id).slice(0, max);

    // 2. Fetch metadata for each
    const metaHeaders = ['Subject', 'From', 'Date'];
    const msgs = [];
    for (const id of ids) {
      const mh = metaHeaders.map(h => `metadataHeaders=${encodeURIComponent(h)}`).join('&');
      const mr = await fetch(`${GMAIL}/messages/${id}?format=metadata&${mh}`, { headers: auth });
      if (!mr.ok) continue;
      const mj = await mr.json();
      msgs.push({
        id, subject: getHeader(mj.payload, 'Subject') || '(no subject)',
        from: getHeader(mj.payload, 'From'),
        fromEmail: emailOf(getHeader(mj.payload, 'From')),
        date: getHeader(mj.payload, 'Date'),
        snippet: mj.snippet || '',
      });
    }

    // 3. Match messages to contacts by sender email
    const contacts = onlyOwned(await base44.asServiceRole.entities.Contact.filter({ created_by_id: user.id }, '-updated_date', 2000), user.id);
    const byEmail = new Map();
    for (const c of contacts) {
      if (c.email) byEmail.set(c.email.trim().toLowerCase(), c);
      if (c.email_secondary) byEmail.set(c.email_secondary.trim().toLowerCase(), c);
    }
    const matched = []; // { contact, messages: [] }
    const byContactId = new Map();
    for (const m of msgs) {
      const c = byEmail.get(m.fromEmail);
      if (!c) continue;
      if (!byContactId.has(c.id)) { const entry = { contact: c, messages: [] }; byContactId.set(c.id, entry); matched.push(entry); }
      byContactId.get(c.id).messages.push(m);
    }

    if (matched.length === 0) return Response.json({ synced: 0, matchedContacts: 0, message: 'No inbox messages matched your contacts.' });

    // Preview mode: return what WOULD be synced without writing anything
    if (body.preview) {
      return Response.json({
        success: true,
        preview: true,
        matched: matched.map(({ contact, messages }) => ({
          contactId: contact.id,
          contactName: contact.name,
          contactEmail: contact.email || '',
          messages: messages.map(m => ({ id: m.id, subject: m.subject, from: m.from, date: m.date, snippet: m.snippet })),
        })),
      });
    }

    // 4. Log an Activity per message + append to contact activity_log
    let created = 0;
    for (const { contact, messages } of matched) {
      const existing = (contact.activity_log || []).slice();
      const newEntries = [];
      for (const m of messages) {
        const note = `${m.subject} — ${m.snippet}`.slice(0, 280);
        newEntries.push({ type: 'email', timestamp: m.date ? new Date(m.date).toISOString() : new Date().toISOString(), note, details: `from ${m.from}` });
        try {
          await base44.asServiceRole.entities.Activity.create({
            type: 'email', subject: m.subject, status: 'completed',
            contact_id: contact.id, contact_name: contact.name,
            description: m.snippet, owner: m.from, team_id: contact.team_id,
          });
          created++;
        } catch (e) { /* activity log still appended below */ }
      }
      await base44.asServiceRole.entities.Contact.update(contact.id, {
        activity_log: [...existing, ...newEntries],
        last_activity: new Date().toISOString(),
        emails_count: (contact.emails_count || 0) + newEntries.length,
      });
    }

    // 5. One LLM pass to extract a short note + optional follow-up per contact
    let updatedProfiles = 0;
    try {
      const summary = matched.map(({ contact, messages }, i) => ({
        contactId: contact.id, contactName: contact.name,
        recent: messages.map(m => `${m.subject}: ${m.snippet}`).join(' | ').slice(0, 500),
      }));
      const llm = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `For each contact, write ONE concise sentence summarizing their recent email intent and extract a follow-up date if mentioned (ISO yyyy-mm-dd, else null). Be brief.\nContacts:\n${JSON.stringify(summary)}`,
        response_json_schema: {
          type: 'object',
          properties: { results: { type: 'array', items: { type: 'object', properties: { contactId: { type: 'string' }, note: { type: 'string' }, followup_date: { type: 'string' } } } } },
        },
      });
      const results = (llm && llm.results) || [];
      for (const r of results) {
        if (!r.contactId) continue;
        const patch = {};
        if (r.note) patch.notes = r.note;
        if (r.followup_date) patch.followup_date = new Date(r.followup_date).toISOString();
        if (Object.keys(patch).length) {
          await base44.asServiceRole.entities.Contact.update(r.contactId, patch);
          updatedProfiles++;
        }
      }
    } catch (e) { console.error('gmailSync LLM parse failed:', e); }

    return Response.json({ synced: created, matchedContacts: matched.length, updatedProfiles, message: `Synced ${created} emails across ${matched.length} contacts.` });
  } catch (err) {
    console.error('gmailSync error:', err);
    return Response.json({ error: err.message || 'Gmail sync failed' }, { status: 500 });
  }
}