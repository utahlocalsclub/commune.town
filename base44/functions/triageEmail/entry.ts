import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveActingConnection } from '../../shared/resolveConnection.ts';
import { actingAccountId, onlyOwned } from '../../shared/accountScope.ts';
import { isNewsletterLike, isAutomatedNotification } from '../../shared/emailClassify.ts';
import { normalizePhone, digitsOnly } from '../../shared/telnyxHelpers.ts';

// Gmail real-time triage — runs on the Gmail mailbox webhook. For each new
// message: fetch it, quick-filter newsletters/marketing, detect phone
// numbers, AI-classify real emails, apply Commune.town/* Gmail labels, match to a
// Contact, and surface important ones (meeting requests / new callback
// numbers / action needed) as a Communication Hub activity + a Today task +
// a contact follow-up so they don't get missed.

const GMAIL = 'https://gmail.googleapis.com/gmail/v1';

// Newsletter/automated-sender detection now lives in base44/shared/emailClassify.ts.

const LABELS = {
  triage: 'Commune.town/Triage',
  important: 'Commune.town/Important',
  meeting: 'Commune.town/Meeting',
  newsletter: 'Commune.town/Newsletter',
};

function header(headers, name) {
  const h = (headers || []).find(x => (x.name || '').toLowerCase() === name.toLowerCase());
  return h ? h.value : '';
}

function decodeB64Url(s) {
  try {
    const b64 = (s || '').replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    // decode utf-8
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  } catch { return ''; }
}

function getBody(payload) {
  if (!payload) return '';
  let text = '';
  function walk(part) {
    if (text) return;
    if ((part.mimeType || '').startsWith('text/plain') && part.body?.data) { text = part.body.data; return; }
    if (part.parts) part.parts.forEach(walk);
  }
  walk(payload);
  if (!text && payload.body?.data) text = payload.body.data;
  return decodeB64Url(text);
}

function extractPhones(text) {
  const re = /(?:(?:\+?1\s*[-.\s]?)?\(?\d{3}\)?\s*[-.\s]?\s*)\d{3}\s*[-.\s]?\s*\d{4}(?:\s*(?:ext|x|extension)\s*\d{1,6})?/g;
  const found = (text.match(re) || []);
  const cleaned = found.map(s => s.replace(/\s+/g, ' ').trim());
  // filter out numbers that are clearly not phones (too few digits, or years)
  return cleaned.filter(s => {
    const digits = s.replace(/\D/g, '');
    return digits.length >= 10 && !/^19\d{2}$/.test(s.trim()) && !/^20\d{2}$/.test(s.trim());
  }).slice(0, 5);
}

function detectGoogleVoice(fromEmail, subject, body) {
  const isGV = /voice-noreply@google\.com|txt\.voice\.google\.com|@googlevoice\.com/i.test(fromEmail)
    || /voicemail from|missed call from|transcript of your/i.test(subject);
  if (!isGV) return null;
  const numMatch = (subject + ' ' + body).match(/\+1\d{10}|\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/);
  const number = numMatch ? numMatch[0].replace(/\D/g, '').replace(/^1/, '') : null;
  let transcript = '';
  const tm = body.match(/transcript[:\s]*([\s\S]+?)(?:\n\nPlay|\n--|\nGet Google Voice|Sent from|$)/i);
  if (tm) transcript = tm[1].trim();
  if (!transcript) transcript = body.split('\n').filter(l => !/google voice|play message|settings|unsubscribe|sent from/i.test(l)).join(' ').trim().slice(0, 800);
  const isVoicemail = /voicemail|transcript/i.test(subject + ' ' + body);
  const isMissed = /missed call/i.test(subject);
  return { number, transcript, isVoicemail, isMissed };
}

export default async function triageEmail(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));

    const ownerId = await actingAccountId(base44);
    const conn = await resolveActingConnection(base44, 'gmail', ownerId);
    if (!conn) return Response.json({ skipped: true, reason: 'Gmail not connected for this account' });
    const accessToken = conn.accessToken;
    const auth = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };

    // User's own email — used to detect outgoing (sent) emails so we never
    // triage a message the rep themselves sent.
    let userEmail = '';
    try {
      const pr = await fetch(`${GMAIL}/users/me/profile`, { headers: auth });
      if (pr.ok) userEmail = ((await pr.json()).emailAddress || '').toLowerCase();
    } catch {}

    let messageIds = (body?.data?.new_message_ids) || (body?.messageIds) || [];
    // Scan mode (on-open scan from the Hub): list recent genuinely-unread
    // INBOX messages that the rep hasn't opened yet. Excludes sent mail.
    if (body?.scan && messageIds.length === 0) {
      try {
        const q = userEmail ? `is:unread in:inbox -from:${userEmail}` : 'is:unread in:inbox';
        const lr = await fetch(`${GMAIL}/users/me/messages?q=${encodeURIComponent(q)}&maxResults=20`, { headers: auth });
        if (lr.ok) messageIds = ((await lr.json()).messages || []).map(m => m.id);
      } catch {}
    }
    if (!messageIds.length) return Response.json({ status: 'no_messages' });

    // Email rules — loaded once for all messages in this batch
    const emailRules = onlyOwned(await base44.asServiceRole.entities.EmailRule.filter({ created_by_id: ownerId }, '-created_date', 500).catch(() => []), ownerId);
    const neverShowEmails = new Set((emailRules || []).filter(r => r.rule_type === 'never_show' && r.active).map(r => (r.email_address || '').toLowerCase()));
    const alwaysShowEmails = new Set((emailRules || []).filter(r => r.rule_type === 'always_show_until_replied' && r.active).map(r => (r.email_address || '').toLowerCase()));
    // Folder rules: sender → folder mapping, and the set of ignored folders
    // (emails filed there are saved but never surface as activities/tasks or
    // trigger automations/workflows).
    const senderFolderMap = {};
    const ignoredFolders = new Set();
    for (const r of (emailRules || [])) {
      if (!r.active) continue;
      if (r.rule_type === 'folder' && r.email_address && r.folder) senderFolderMap[(r.email_address || '').toLowerCase()] = r.folder;
      if (r.rule_type === 'ignore_folder' && r.folder) ignoredFolders.add(r.folder);
    }

    // Label id cache
    const labelIdMap = {};
    let labelsListed = false;
    async function ensureLabel(name) {
      if (labelIdMap[name]) return labelIdMap[name];
      if (!labelsListed) {
        try {
          const lr = await fetch(`${GMAIL}/users/me/labels`, { headers: auth });
          if (lr.ok) {
            const lj = await lr.json();
            (lj.labels || []).forEach(l => { if (l.name) labelIdMap[l.name] = l.id; });
          }
        } catch {}
        labelsListed = true;
      }
      if (labelIdMap[name]) return labelIdMap[name];
      try {
        const cr = await fetch(`${GMAIL}/users/me/labels`, {
          method: 'POST', headers: auth,
          body: JSON.stringify({ name, labelListVisibility: 'labelShow', messageListVisibility: 'show' }),
        });
        const cj = await cr.json();
        if (cj.id) { labelIdMap[name] = cj.id; return cj.id; }
      } catch {}
      return null;
    }

    const results = [];
    for (const messageId of messageIds.slice(0, 20)) {
      try {
        const mr = await fetch(`${GMAIL}/users/me/messages/${messageId}?format=full`, { headers: auth });
        if (!mr.ok) { results.push({ id: messageId, error: 'fetch_failed' }); continue; }
        const msg = await mr.json();
        const headers = msg.payload?.headers || [];
        const from = header(headers, 'From');
        const to = header(headers, 'To');
        const subject = header(headers, 'Subject');
        const dateStr = header(headers, 'Date');
        const fromEmail = ((from.match(/<([^>]+)>/) || [, from])[1] || from).trim().toLowerCase();
        const fromName = (from.split('<')[0] || '').trim().replace(/"/g, '');
        const plainBody = getBody(msg.payload);
        const snippet = plainBody.slice(0, 400);

        // Google Voice voicemail / missed-call forwarding emails — handle before
        // the newsletter filter (they come from *noreply* addresses that would
        // otherwise be skipped). Capture caller + transcript as a contact
        // activity + notification + follow-up.
        const gv = detectGoogleVoice(fromEmail, subject, plainBody);
        if (gv) {
          let gvContact = null;
          if (gv.number) {
            const normalized = normalizePhone(gv.number);
            const digits = digitsOnly(gv.number);
            // Search across all phone fields with normalized format
            for (const field of ['phone', 'mobile', 'phone_secondary']) {
              try {
                const found = await base44.asServiceRole.entities.Contact.filter({ [field]: normalized }, '-updated_date', 1);
                if (found && found.length) { gvContact = found[0]; break; }
              } catch {}
            }
            // Also try the raw number format
            if (!gvContact && gv.number !== normalized) {
              for (const field of ['phone', 'mobile', 'phone_secondary']) {
                try {
                  const found = await base44.asServiceRole.entities.Contact.filter({ [field]: gv.number }, '-updated_date', 1);
                  if (found && found.length) { gvContact = found[0]; break; }
                } catch {}
              }
            }
            // Broad search by digits across recent contacts (catches formatting mismatches)
            if (!gvContact && digits && digits.length >= 10) {
              try {
                const recent = await base44.asServiceRole.entities.Contact.filter({ created_by_id: ownerId }, '-updated_date', 200);
                for (const c of recent) {
                  if (digitsOnly(c.phone) === digits || digitsOnly(c.mobile) === digits || digitsOnly(c.phone_secondary) === digits) { gvContact = c; break; }
                  const nums = c.phone_numbers || [];
                  if (nums.some(n => digitsOnly(n.number) === digits)) { gvContact = c; break; }
                }
              } catch {}
            }
            // Only create a new contact if truly no match — NEVER overwrite an existing contact's name
            if (!gvContact) {
              try {
                gvContact = await base44.asServiceRole.entities.Contact.create({
                  name: `${gv.isVoicemail ? 'Voicemail' : 'Missed call'} from ${gv.number}`,
                  phone: normalized,
                  phone_type: 'phone',
                  source: 'google_voice',
                  pipeline_phase: 'New',
                  call_list_status: 'pending',
                  created_method: 'manual',
                });
              } catch (e) { console.error('GV contact create error:', e.message); }
            }
          }
          const label = gv.isVoicemail ? 'Voicemail' : 'Missed Call';
          const activityDesc = `${label} from ${gv.number || 'unknown number'}${gv.transcript ? `\n\nTranscript:\n${gv.transcript}` : ''}`;
          try {
            await base44.asServiceRole.entities.Activity.create({
              type: 'call',
              subject: `📞 ${label}: ${gv.number || 'Unknown'}`,
              description: activityDesc,
              status: 'completed',
              contact_id: gvContact?.id || null,
              contact_name: gvContact?.name || `Voicemail from ${gv.number}`,
              owner: 'me',
            });
          } catch (e) { console.error('GV activity error:', e.message); }
          try {
            await base44.asServiceRole.entities.EmailTriage.create({
              message_id: messageId, thread_id: msg.threadId || '', from_email: fromEmail, from_name: fromName, to_email: to, subject,
              snippet: `Google Voice ${label} from ${gv.number}`,
              category: 'notification', is_important: true, meeting_request: false, action_needed: true, urgency: 'medium',
              detected_phones: gv.number ? [gv.number] : [],
              ai_summary: gv.transcript ? `Voicemail transcript: ${gv.transcript.slice(0, 200)}` : `${label} from ${gv.number}`,
              recommendation: gv.number ? `Call back ${gv.number}` : 'Review missed call',
              contact_id: gvContact?.id || null, contact_name: gvContact?.name || `Voicemail from ${gv.number}`,
              received_at: dateStr ? new Date(dateStr).toISOString() : new Date().toISOString(),
              label_applied: 'Commune.town/Voicemail',
            });
          } catch (e) { console.error('GV triage record error:', e.message); }
          if (gvContact) {
            try {
              await base44.asServiceRole.entities.Contact.update(gvContact.id, {
                followup_date: new Date().toISOString(),
                last_call_date: new Date().toISOString(),
                call_notes: `${label}: ${gv.transcript || ''}${gvContact.call_notes ? '\n' + gvContact.call_notes : ''}`,
              });
            } catch (e) { console.error('GV followup update error:', e.message); }
          }
          const gvLabelId = await ensureLabel('Commune.town/Voicemail');
          if (gvLabelId) {
            try { await fetch(`${GMAIL}/users/me/messages/${messageId}/modify`, { method: 'POST', headers: auth, body: JSON.stringify({ addLabelIds: [gvLabelId] }) }); } catch {}
          }
          results.push({ id: messageId, googleVoice: label, number: gv.number, contact: !!gvContact });
          continue;
        }

        const labelIds = msg.labelIds || [];
        // Only triage genuinely new, unread INCOMING emails. Skip anything the
        // rep sent themselves (SENT label or from == own address) and anything
        // already opened (no UNREAD label). This is what stops "replying to
        // myself" and re-surfacing already-handled threads.
        if (labelIds.includes('SENT') || (userEmail && fromEmail === userEmail)) {
          results.push({ id: messageId, skipped: 'sent_or_self' });
          continue;
        }
        if (!labelIds.includes('UNREAD')) {
          results.push({ id: messageId, skipped: 'already_read' });
          continue;
        }
        const isNewsletter = isNewsletterLike(fromEmail, subject, plainBody, labelIds) || isAutomatedNotification(fromEmail, subject);

        const phones = extractPhones(subject + ' ' + plainBody);

        // Match to a Contact by sender email
        let contact = null;
        if (fromEmail) {
          try {
            const found = await base44.asServiceRole.entities.Contact.filter({ email: fromEmail }, '-updated_date', 1);
            if (found && found.length) contact = found[0];
          } catch {}
        }

        let category = isNewsletter ? 'newsletter' : 'unknown';
        let isImportant = false, meetingRequest = false, actionNeeded = false, urgency = 'low', aiSummary = '', recommendation = '';

        if (!isNewsletter) {
          // AI-classify real-person vs notification vs newsletter
          try {
            const prompt = `You are an email triage assistant for a sales rep at Partner App. Analyze this incoming email and classify it.

From: ${fromName} <${fromEmail}>
To: ${to}
Subject: ${subject}
Body (first 800 chars): ${plainBody.slice(0, 800)}

Detected phone numbers in the body: ${phones.join(', ') || 'none'}

Return ONLY JSON with these fields:
- category: "real" if a real person wrote to the rep personally (even a short reply), "notification" if it's an automated/system message that's NOT marketing (account security, receipts, service alerts, calendar invites), or "newsletter" if it's marketing/bulk.
- is_important: true if the rep should see it soon (someone asking to book/call/meet, someone giving a new callback number, a time-sensitive question, a deal moving forward, a missed-call/alert about a lead).
- meeting_request: true if they're asking to schedule a call/meeting/demo or proposing a time.
- action_needed: true if a reply or action is expected from the rep.
- urgency: "high" | "medium" | "low".
- summary: one sentence summary.
- recommendation: one short sentence on what the rep should do (e.g. "Call back 555-123-4567 today to confirm the meeting").`;
            const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
              prompt,
              response_json_schema: {
                type: 'object',
                properties: {
                  category: { type: 'string' },
                  is_important: { type: 'boolean' },
                  meeting_request: { type: 'boolean' },
                  action_needed: { type: 'boolean' },
                  urgency: { type: 'string' },
                  summary: { type: 'string' },
                  recommendation: { type: 'string' },
                },
              },
            });
            const cat = (res.category || '').toLowerCase();
            category = (cat === 'real' || cat === 'notification') ? cat : 'real';
            isImportant = !!res.is_important;
            meetingRequest = !!res.meeting_request;
            actionNeeded = !!res.action_needed;
            urgency = (res.urgency || 'low').toLowerCase();
            aiSummary = res.summary || '';
            recommendation = res.recommendation || '';
          } catch (e) {
            // AI failed — be conservative, treat as real but not important
            category = 'real';
          }
        }

        // Apply Gmail labels
        const labelNames = [LABELS.triage];
        if (category === 'newsletter') labelNames.push(LABELS.newsletter);
        if (isImportant) labelNames.push(LABELS.important);
        if (meetingRequest) labelNames.push(LABELS.meeting);
        const uniq = [...new Set(labelNames)];
        const ids = [];
        for (const ln of uniq) { const id = await ensureLabel(ln); if (id) ids.push(id); }
        if (ids.length) {
          try {
            await fetch(`${GMAIL}/users/me/messages/${messageId}/modify`, {
              method: 'POST', headers: auth, body: JSON.stringify({ addLabelIds: ids }),
            });
          } catch {}
        }

        // Auto-file into a folder if this sender has a folder rule, and skip
        // surfacing when that folder is marked "ignored" (excluded from
        // automations/workflows/activities).
        const autoFolder = senderFolderMap[fromEmail] || null;
        const folderIgnored = autoFolder && ignoredFolders.has(autoFolder);

        // Dedupe by thread: one triage record per conversation. If a record
        // already exists for this thread and is handled (ignored), skip
        // entirely so ignored threads never resurface. If it exists and is
        // still open, refresh it to the latest message. Only create a new
        // record when no record exists for the thread yet.
        let triageRecId = null;
        let threadIgnored = false;
        if (msg.threadId) {
          try {
            const existing = await base44.asServiceRole.entities.EmailTriage.filter({ thread_id: msg.threadId }, '-created_date', 5).catch(() => []);
            if (existing && existing.length) {
              const latest = existing[0];
              if (latest.user_category === 'ignored') {
                threadIgnored = true;
              } else {
                // Reopen handled threads when a new unread message arrives so
                // the rep sees the follow-up. Only explicitly-ignored threads
                // (user_category === 'ignored') stay buried.
                triageRecId = latest.id;
                await base44.asServiceRole.entities.EmailTriage.update(latest.id, {
                  message_id: messageId, from_email: fromEmail, from_name: fromName, to_email: to,
                  subject, snippet, category: category === 'unknown' ? 'real' : category,
                  is_important: isImportant, meeting_request: meetingRequest, action_needed: actionNeeded,
                  urgency, detected_phones: phones, ai_summary: aiSummary, recommendation,
                  contact_id: contact?.id || latest.contact_id || null,
                  contact_name: contact?.name || latest.contact_name || fromName,
                  received_at: dateStr ? new Date(dateStr).toISOString() : new Date().toISOString(),
                  label_applied: uniq.join(', '),
                  folder: autoFolder,
                  handled: false,
                }).catch(() => {});
              }
            }
          } catch {}
        }
        if (threadIgnored) {
          results.push({ id: messageId, skipped: 'ignored_thread' });
          continue;
        }
        if (!triageRecId) {
          try {
            const created = await base44.asServiceRole.entities.EmailTriage.create({
              message_id: messageId,
              thread_id: msg.threadId || '',
              from_email: fromEmail,
              from_name: fromName,
              to_email: to,
              subject,
              snippet,
              category: category === 'unknown' ? 'real' : category,
              is_important: isImportant,
              meeting_request: meetingRequest,
              action_needed: actionNeeded,
              urgency,
              detected_phones: phones,
              ai_summary: aiSummary,
              recommendation,
              contact_id: contact?.id || null,
              contact_name: contact?.name || fromName,
              received_at: dateStr ? new Date(dateStr).toISOString() : new Date().toISOString(),
              label_applied: uniq.join(', '),
              folder: autoFolder,
            });
            triageRecId = created?.id || null;
          } catch (e) { console.error('triage record save error:', e.message); }
        }

        // Folder is ignored — file the email away but don't surface it (no
        // activity, task, or automation trigger).
        if (folderIgnored) {
          results.push({ id: messageId, skipped: 'ignored_folder', folder: autoFolder });
          continue;
        }

        // EmailRules — block or force-show based on user's per-address rules
        if (neverShowEmails.has(fromEmail)) {
          results.push({ id: messageId, category, skipped: 'email_rule_never_show' });
          continue;
        }
        if (alwaysShowEmails.has(fromEmail)) {
          isImportant = true;
          actionNeeded = true;
        }

        // Surface important emails to the Hub + Today
        if (isImportant || meetingRequest || actionNeeded) {
          // Hub notification (Activity shows in the scrolling bar within ~2 min)
          try {
            await base44.asServiceRole.entities.Activity.create({
              type: 'email',
              subject: `${meetingRequest ? '📞 Meeting request: ' : isImportant ? '⭐ Important: ' : ''}${subject.slice(0, 80)}`,
              description: `${aiSummary || snippet}${phones.length ? `\n\nDetected numbers: ${phones.join(', ')}` : ''}${recommendation ? `\n\nRecommended: ${recommendation}` : ''}\n\nFrom: ${fromName} <${fromEmail}>`,
              status: 'completed',
              contact_id: contact?.id || null,
              contact_name: contact?.name || fromName,
              owner: 'me',
            });
          } catch (e) { console.error('activity create error:', e.message); }

          // Contact follow-up (surfaces in Today "Calls to Make") for meeting/call scenarios
          if (contact && (phones.length || meetingRequest)) {
            try {
              const update = { followup_date: new Date().toISOString() };
              if (phones.length && !contact.phone) update.phone = phones[0];
              if (phones.length || recommendation) {
                const note = recommendation || ('New number from email: ' + phones.join(', '));
                update.call_notes = note + (contact.call_notes ? '\n' + contact.call_notes : '');
              }
              await base44.asServiceRole.entities.Contact.update(contact.id, update);
            } catch (e) { console.error('contact followup update error:', e.message); }
          }

          // Today task (surfaces in Today "Tasks Due") — but ONLY if there
          // isn't already an open task for this contact/email thread. This
          // prevents email chains (50+ messages/week) from spawning 50 tasks.
          let skipTask = false;
          if (contact?.id) {
            try {
              const existingTodos = await base44.asServiceRole.entities.TodoItem.filter({ contact_id: contact.id, status: 'pending' }, '-created_date', 20).catch(() => []);
              const subjBase = subject.replace(/^re:\s*/i, '').slice(0, 40).toLowerCase();
              const hasOpen = (existingTodos || []).some(t => {
                const tTitle = (t.title || '').toLowerCase();
                const tDesc = (t.description || '').toLowerCase();
                // Same subject thread OR same sender email already has an open task
                return tTitle.includes(subjBase) || tDesc.includes(fromEmail) || tTitle.includes(fromEmail);
              });
              if (hasOpen) skipTask = true;
            } catch {}
          }
          // Also check by thread_id — if we already triaged this thread, skip
          if (!skipTask && msg.threadId) {
            try {
              const existingTriage = await base44.asServiceRole.entities.EmailTriage.filter({ thread_id: msg.threadId }, '-created_date', 10).catch(() => []);
              // If there's a prior triage record for this thread that already
              // created a task, don't create another one for follow-up emails
              if (existingTriage && existingTriage.length > 1) skipTask = true;
            } catch {}
          }
          if (!skipTask) {
            try {
              await base44.asServiceRole.entities.TodoItem.create({
                title: `${meetingRequest ? 'Respond to meeting request' : actionNeeded ? 'Reply to email' : 'Review important email'}: ${subject.slice(0, 60)}`,
                description: `${recommendation || aiSummary || snippet}\n\nFrom: ${fromName} <${fromEmail}>${phones.length ? '\nNumbers: ' + phones.join(', ') : ''}`,
                status: 'pending',
                due_date: new Date().toISOString(),
                priority: urgency === 'high' ? 'high' : 'medium',
                contact_id: contact?.id || null,
                contact_name: contact?.name || fromName,
              });
            } catch (e) { console.error('todo create error:', e.message); }
          }
        }

        results.push({ id: messageId, category, isImportant, meetingRequest, contact: !!contact, phones: phones.length });
      } catch (e) {
        results.push({ id: messageId, error: e.message });
      }
    }

    return Response.json({ processed: results.length, results });
  } catch (err) {
    console.error('triageEmail error:', err);
    return Response.json({ error: err.message || 'Triage failed' }, { status: 500 });
  }
}