import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { resolveConnection } from '../../shared/resolveConnection.ts';
import { b64urlDecode, getHeader, extractBody } from '../../shared/gmailBody.ts';

// Autonomy engine — progressive AI autonomy for each user.
//
//   action: "learn_from_account"  { service: "gmail" | "facebook" | "googledocs" | "googlecalendar" }
//     Pulls a sample of the user's own data from that connected account, asks
//     the LLM to synthesize what it reveals about the user (communication
//     style, business, relationships, projects), and merges it into the user's
//     private AutonomyProfile. Every learned fact is logged so the user can
//     see and delete it.
//
//   action: "daily_check_in"
//     Aggregates everything that happened today (activities, emails, meetings,
//     tasks, the pending-approval queue) plus what's coming up, pre-writes an
//     email for every task due today that's linked to a contact, and produces
//     the daily briefing: done, pending approval, needs attention, call-time
//     suggestions, and recommendations for tomorrow. Saved to the profile's
//     check-in history.
//
//   action: "daily_check_in_all"   (scheduled — invoked by the workflow, no
//     logged-in user) Runs the daily check-in for every AutonomyProfile in the
//     service role and emails each user their briefing. A 20-hour per-profile
//     guard makes re-runs idempotent (one email per user per day).
//
//   action: "learn_from_email_edit"  { original_subject, original_body, final_subject, final_body, contact_name, task_title }
//     Called after the user edits and sends an AI-drafted email: extracts
//     what the edit reveals about how the user writes and merges it into
//     their profile, so each new draft sounds more like them.

const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const FB = 'https://graph.facebook.com/v25.0';
const DOCS = 'https://docs.googleapis.com/v1';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const CAL = 'https://www.googleapis.com/calendar/v3';

const SERVICES = ['gmail', 'facebook', 'googledocs', 'googlecalendar'];

const LEARN_SCHEMA = {
  type: 'object',
  properties: {
    communication_style: { type: 'string' },
    writing_habits: { type: 'string' },
    business_summary: { type: 'string' },
    brand_voice: { type: 'string' },
    relationships: {
      type: 'array',
      items: { type: 'object', properties: { name: { type: 'string' }, context: { type: 'string' } } }
    },
    ongoing_projects: {
      type: 'array',
      items: { type: 'object', properties: { name: { type: 'string' }, summary: { type: 'string' } } }
    },
    learned: { type: 'array', items: { type: 'string' } },
    service_summary: { type: 'string' }
  }
};

const CHECKIN_SCHEMA = {
  type: 'object',
  properties: {
    one_liner: { type: 'string' },
    done_today: { type: 'array', items: { type: 'string' } },
    pending_approval: { type: 'array', items: { type: 'string' } },
    needs_attention: { type: 'array', items: { type: 'string' } },
    call_suggestions: { type: 'array', items: { type: 'string' } },
    recommendations: { type: 'array', items: { type: 'string' } }
  }
};

const DRAFT_SCHEMA = {
  type: 'object',
  properties: { subject: { type: 'string' }, body_html: { type: 'string' } }
};

// ── Check-in helpers (shared by the interactive and scheduled paths) ────────

// Scribe's ambient notes (the restricted passive listener) — merged for the
// briefing when the user hasn't opted the day out of it in Settings.
function ambientBrief(records) {
  const usable = (records || []).filter(n =>
    n.include_in_briefing !== false && ((n.phrases || []).length || n.summary || (n.key_points || []).length));
  if (!usable.length) return null;
  const merged = { summary: '', key_points: [], promises: [], action_items: [] };
  for (const n of usable) {
    if (n.summary) merged.summary = (merged.summary ? merged.summary + ' ' : '') + String(n.summary).slice(0, 500);
    merged.key_points.push(...(n.key_points || []).slice(0, 10));
    merged.promises.push(...(n.promises || []).slice(0, 10));
    merged.action_items.push(...(n.action_items || []).slice(0, 10));
  }
  return {
    summary: merged.summary.slice(0, 900),
    key_points: merged.key_points.slice(0, 12),
    promises: merged.promises.slice(0, 12),
    action_items: merged.action_items.slice(0, 12),
  };
}

function shapeCheckInData({ act, evts, todos, pending, tasks, profile, callTimes, drafts, ambient }) {
  const shaped = {
    ambient_notes: ambient || null,
    activities_last_24h: act.map(a => `${a.type || 'activity'}: ${(a.subject || a.description || '').slice(0, 120)}${a.contact_name ? ` (contact: ${a.contact_name})` : ''}`).slice(0, 40),
    meetings_today: evts.map(e => `${e.time || ''} ${e.title}${e.contact_id ? ' (has a contact)' : ''}`).slice(0, 30),
    open_todos: todos.map(t => `${t.title || 'task'}${t.due_date ? ` — due ${String(t.due_date).slice(0, 10)}` : ''}`).slice(0, 30),
    pending_approval_queue: pending.map(p => `${p.channel || 'message'}: ${(p.subject || p.body || p.content || '').slice(0, 140)}`).slice(0, 30),
    ai_tasks: tasks.map(t => `${t.title || t.name || 'AI task'} (${t.status || 'unknown status'})`).slice(0, 15),
    autonomy_level: profile?.autonomy_level || 1,
    profile_business_summary: profile?.business_summary || '',
    profile_communication_style: profile?.communication_style || '',
    profile_writing_habits: profile?.writing_habits || '',
    learned_from_accounts: (profile?.account_learnings || []).slice(-3).map(a => `${a.service}: ${(a.summary || '').slice(0, 180)}`),
    call_time_requests: (callTimes || []).map(c => `${c.name} prefers to be called in the ${c.preferred_call_time}${c.preferred_call_time_note ? ` (${c.preferred_call_time_note})` : ''}${c.phone ? `, phone ${c.phone}` : ''}${c.last_call_date ? `, last called ${String(c.last_call_date).slice(0, 10)}` : ''}`),
    emails_pre_written_today: (drafts || []).map(d => `To ${d.contact_name || d.to}: "${d.subject}" (about task: ${d.task_title})`)
  };
  return shaped;
}

function checkinPrompt(data) {
  return `You are Naomi, the user's lead AI on Commune.town. Write today's DAILY CHECK-IN briefing for the user.\n\nData (last 24h):\n${JSON.stringify(data, null, 2)}\n\nProduce JSON:\n- one_liner: ONE short warm sentence summarizing the day (this is spoken aloud).\n- done_today: 3-6 bullets of what actually got done today, in plain language (derive from activities, meetings, AI tasks).\n- pending_approval: bullets for each item waiting in their approval queue (or a friendly "nothing is waiting on you" when the queue is empty).\n- needs_attention: 0-4 things that genuinely need the user's eyes (overdue tasks, failed sends, meetings without contacts). Empty array if nothing.\n- call_suggestions: one bullet per contact in call_time_requests — WHO to call today and WHEN (their preferred window), e.g. "Call Alex in the morning (8-11 AM) — she asked for a morning call". Empty array if there are none.\n- recommendations: 2-4 concrete recommendations for tomorrow, based on their open todos, pipeline, what they have been working on, and what learned_from_accounts shows. Mention the pre-written emails (emails_pre_written_today) in a recommendation when present — the user reviews them on the Today page. Personalize using their profile when available.\n- ambient_notes: when present, yesterday's notes from Scribe (the restricted note-taking listener) — the user's overheard day: summary, key_points, PROMISES they made out loud, and action items they mentioned. Surface the promises and action items that are NOT already in open_todos: put dated or urgent ones in needs_attention, the rest in recommendations (e.g. "You mentioned you'd call the roofer — want me to add it?"). Never invent.\n\nNever invent items that aren't in the data. Keep every bullet under 15 words.`;
}

async function synthesizeCheckIn(base44, data) {
  const res = await base44.integrations.Core.InvokeLLM({
    prompt: checkinPrompt(data),
    response_json_schema: CHECKIN_SCHEMA
  });
  return typeof res === 'object' ? res : {};
}

// ── Pre-written emails for today's tasks ───────────────────────────────────
// For every task due today (or overdue) that's linked to a contact, draft an
// email about exactly what the task is — written in the user's learned style —
// and park it in the Today review queue (source 'ai_task'). The user edits
// and sends; every edit teaches the AI their voice (learn_from_email_edit).
// Idempotent: tasks that already have a pending draft are skipped.

async function draftTaskEmails(client, { userId, profile } = {}) {
  const endToday = new Date();
  endToday.setUTCHours(23, 59, 59, 999);
  const taskQuery = {
    status: { $in: ['open', 'pending', 'in_progress'] },
    contact_id: { $exists: true },
    due_date: { $exists: true, $lte: endToday.toISOString() }
  };
  if (userId) taskQuery.created_by_id = userId;
  const todoRes = await client.entities.TodoItem.filter(taskQuery, 'due_date', 30).catch(() => []);
  const tasks = (Array.isArray(todoRes) ? todoRes : (todoRes?.items || []))
    .filter(t => t.contact_id && t.title && t.due_date);
  if (!tasks.length) return [];

  // Skip tasks that already have a draft (waiting, sent or skipped) — one
  // draft per task. Looking up these exact tasks, instead of the newest 100
  // drafts, stops older tasks from being re-drafted (and re-billed) daily.
  const pmQuery = { source: 'ai_task', task_id: { $in: tasks.map(t => t.id) } };
  if (userId) pmQuery.created_by_id = userId;
  const pmRes = await client.entities.PendingMessage.filter(pmQuery, '-created_date', 500).catch(() => []);
  const alreadyDrafted = new Set((Array.isArray(pmRes) ? pmRes : (pmRes?.items || [])).map(p => p.task_id).filter(Boolean));

  const drafts = [];
  for (const task of tasks) {
    if (alreadyDrafted.has(task.id)) continue;
    if (drafts.length >= 10) break;
    const contact = await client.entities.Contact.get(task.contact_id).catch(() => null);
    if (!contact?.email) continue;
    try {
      const res = await client.integrations.Core.InvokeLLM({
        prompt: `Draft a follow-up email for this task. It will be reviewed and possibly edited by the sender before it goes out.\n\nTASK: ${task.title}${task.description ? ` — ${String(task.description).slice(0, 500)}` : ''}\nCONTACT: ${contact.name || 'there'}${contact.company ? ` at ${contact.company}` : ''}\n\nStyle it like the SENDER wrote it:\n- Communication style: ${profile?.communication_style || 'friendly, direct, professional'}\n- Writing habits: ${profile?.writing_habits || 'plain text, short paragraphs, a greeting and a short sign-off'}\n- Their business: ${profile?.business_summary || ''}\n\nRules: the email must be ABOUT the task (reference what the task says needs doing or following up on). SHORT — 2-3 short paragraphs max, a couple sentences each; the sender knows most recipients personally, so warm and casual-professional, never stiff corporate filler. Greeting on its own line, a short sign-off at the end. Produce JSON with subject (under 60 chars) and body_html (simple HTML — <p> tags, real line breaks).`,
        response_json_schema: DRAFT_SCHEMA
      });
      const d = typeof res === 'object' ? res : null;
      if (!d?.subject || !d?.body_html) continue;
      const created = await client.entities.PendingMessage.create({
        channel: 'email', status: 'pending',
        to: contact.email, subject: String(d.subject).slice(0, 200), body: String(d.body_html),
        contact_id: contact.id, contact_name: contact.name || '',
        source: 'ai_task', task_id: task.id, task_title: String(task.title || '').slice(0, 200),
        owner_user_id: userId || null,
      });
      drafts.push(created);
    } catch (e) {
      console.error('draft email failed for task', task.id, e?.message || e);
    }
  }
  return drafts.filter(Boolean);
}

// Scheduled path: gather one OWNER's check-in data in the service role,
// explicitly scoped to their own records (no user token / RLS available).
async function gatherOwnerCheckIn(svc, userId, profile, drafts) {
  const since = new Date(Date.now() - 24 * 3600000).toISOString();
  const todayStr = new Date().toISOString().split('T')[0];
  const [activities, eventsToday, openTodos, pendingByOwner, pendingByCreator, aiTasks, callTimes] = await Promise.all([
    svc.entities.Activity.filter({ created_by_id: userId, created_date: { $gte: since } }, '-created_date', 100).catch(() => []),
    svc.entities.CalendarEvent.filter({ created_by_id: userId, date: todayStr }, 'time', 50).catch(() => []),
    svc.entities.TodoItem.filter({ created_by_id: userId, status: 'open' }, 'due_date', 50).catch(() => []),
    svc.entities.PendingMessage.filter({ status: 'pending', owner_user_id: userId }, '-created_date', 50).catch(() => []),
    svc.entities.PendingMessage.filter({ status: 'pending', created_by_id: userId }, '-created_date', 50).catch(() => []),
    svc.entities.AITask.filter({ created_by_id: userId }, '-updated_date', 20).catch(() => []),
    svc.entities.Contact.filter({ created_by_id: userId, preferred_call_time: { $ne: '' } }, '-updated_date', 15).catch(() => []),
  ]);
  const asArr = (x) => Array.isArray(x) ? x : (x?.items || []);
  const pendingSeen = new Set();
  const pendingMsgs = [...asArr(pendingByOwner), ...asArr(pendingByCreator)].filter((p) => {
    if (!p?.id || pendingSeen.has(p.id)) return false;
    pendingSeen.add(p.id);
    if (p.owner_user_id) return p.owner_user_id === userId;
    return p.created_by_id === userId;
  });
  const ambientRes = await svc.entities.AmbientNote.filter({ created_by_id: userId, updated_date: { $gte: since } }, '-updated_date', 5).catch(() => []);
  return shapeCheckInData({
    act: asArr(activities), evts: asArr(eventsToday), todos: asArr(openTodos),
    pending: asArr(pendingMsgs), tasks: asArr(aiTasks), profile,
    callTimes: asArr(callTimes).filter(c => c.preferred_call_time), drafts,
    ambient: ambientBrief(asArr(ambientRes)),
  });
}

function checkinEmailHtml(briefing) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const list = (items) => (items && items.length)
    ? `<ul style="margin:6px 0 16px;padding-left:20px;">${items.map(i => `<li style="margin:3px 0;">${esc(i)}</li>`).join('')}</ul>`
    : '';
  const section = (title, items) => items && items.length
    ? `<h3 style="margin:20px 0 2px;font-size:15px;color:#1f2937;">${title}</h3>${list(items)}`
    : '';
  return `<div style="font-family:Arial,Helvetica,sans-serif;max-width:600px;margin:0 auto;color:#1f2937;">
  <p style="font-size:16px;line-height:1.5;">${esc(briefing.one_liner)}</p>
  ${section('Done today', briefing.done_today)}
  ${section('Waiting on your approval', briefing.pending_approval)}
  ${section('Needs your attention', briefing.needs_attention)}
  ${section('Best times to call today', briefing.call_suggestions)}
  ${section('For tomorrow', briefing.recommendations)}
  <p style="margin-top:28px;font-size:13px;color:#8a8f98;border-top:1px solid #e5e7eb;padding-top:12px;">
    Your daily check-in from Naomi. Pre-written emails for today's tasks are waiting on your Today page. Review your autonomy settings any time in Commune.town under AI Tools &rarr; Autonomy.
  </p>
</div>`;
}

function err(msg, status) { return Response.json({ error: msg }, { status: status || 400 }); }

async function getProfile(base44) {
  const list = await base44.entities.AutonomyProfile.filter({}, '-updated_date', 5).catch(() => []);
  const arr = Array.isArray(list) ? list : (list?.items || []);
  if (arr.length) return arr[0];
  return await base44.entities.AutonomyProfile.create({
    autonomy_level: 1,
    task_autonomy: {},
    learning_log: [],
    account_learnings: [],
    checkin_history: [],
  });
}

// ── Data samplers ──────────────────────────────────────────────────────────

async function sampleGmail(accessToken) {
  const auth = { Authorization: `Bearer ${accessToken}` };
  const digest = [];
  // Their own sent mail reveals writing style; inbox reveals who/business.
  for (const q of ['in:sent', 'in:inbox']) {
    const r = await fetch(`${GMAIL}/messages?maxResults=10&q=${encodeURIComponent(q)}`, { headers: auth });
    if (!r.ok) continue;
    const j = await r.json();
    for (const m of (j.messages || []).slice(0, 10)) {
      const mr = await fetch(`${GMAIL}/messages/${m.id}?format=full`, { headers: auth });
      if (!mr.ok) continue;
      const msg = await mr.json();
      const body = extractBody(msg.payload);
      const text = (body.text || body.html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      digest.push({
        from: q === 'in:sent' ? '(the user)' : getHeader(msg.payload, 'From'),
        to: getHeader(msg.payload, 'To'),
        subject: getHeader(msg.payload, 'Subject'),
        body: text.slice(0, 1200)
      });
    }
  }
  return `Gmail sample — sent + inbox messages:\n${digest.map(d => `FROM: ${d.from} | TO: ${d.to} | SUBJECT: ${d.subject}\n${d.body}`).join('\n---\n').slice(0, 24000)}`;
}

async function sampleFacebook(accessToken) {
  const digest = [];
  const ar = await fetch(`${FB}/me/accounts?fields=id,name&limit=5`, { headers: { Authorization: `Bearer ${accessToken}` } });
  if (!ar.ok) throw new Error('Could not list your Facebook Pages');
  const pages = (await ar.json()).data || [];
  for (const page of pages.slice(0, 2)) {
    const pr = await fetch(`${FB}/${page.id}/posts?fields=id,message,created_time&limit=15`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (pr.ok) {
      const posts = (await pr.json()).data || [];
      digest.push(`PAGE: ${page.name}\n` + posts.filter(p => p.message).map(p => `POST (${p.created_time}): ${p.message.slice(0, 600)}`).join('\n'));
    }
    const cr = await fetch(`${FB}/${page.id}/conversations?fields=snippet,updated_time,participants{name}&limit=20`, { headers: { Authorization: `Bearer ${accessToken}` } });
    if (cr.ok) {
      const convs = (await cr.json()).data || [];
      digest.push(`PAGE DMs (${page.name}):\n` + convs.map(c => `WITH ${(c.participants || []).map(p => p.name).filter(Boolean).join(', ')}: ${c.snippet || ''}`).join('\n'));
    }
  }
  return `Facebook Pages sample — the user's posts and page DMs:\n${digest.join('\n\n').slice(0, 20000)}`;
}

function docText(doc) {
  // Walk a Google Docs document and pull the plain text out of its structure.
  const parts = [];
  for (const el of (doc.body?.content || [])) {
    for (const p of (el.paragraph?.elements || [])) {
      if (p.textRun?.content) parts.push(p.textRun.content);
    }
  }
  return parts.join('').trim();
}

async function sampleDocs(accessToken) {
  const auth = { Authorization: `Bearer ${accessToken}` };
  const q = encodeURIComponent("mimeType='application/vnd.google-apps.document' and trashed=false");
  const r = await fetch(`${DRIVE}/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc&pageSize=15`, { headers: auth });
  if (!r.ok) throw new Error('Could not list your Google Docs');
  const files = (await r.json()).files || [];
  const digest = [];
  for (const f of files.slice(0, 5)) {
    const dr = await fetch(`${DOCS}/documents/${f.id}`, { headers: auth });
    if (!dr.ok) continue;
    const text = docText(await dr.json());
    if (text) digest.push(`DOC "${f.name}":\n${text.slice(0, 2500)}`);
  }
  return `Google Docs sample — the user's recent documents:\n${digest.join('\n---\n').slice(0, 20000)}`;
}

async function sampleCalendar(accessToken) {
  const auth = { Authorization: `Bearer ${accessToken}` };
  const timeMin = new Date(Date.now() - 30 * 24 * 3600000).toISOString();
  const timeMax = new Date(Date.now() + 30 * 24 * 3600000).toISOString();
  const params = new URLSearchParams({ timeMin, timeMax, singleEvents: 'true', orderBy: 'startTime', maxResults: '60' });
  const r = await fetch(`${CAL}/calendars/primary/events?${params}`, { headers: auth });
  if (!r.ok) throw new Error('Could not read your Google Calendar');
  const events = (await r.json()).items || [];
  const digest = events.map(e => `EVENT: ${e.summary || '(no title)'} | ${e.start?.date || e.start?.dateTime || ''}${e.description ? ` | ${e.description.slice(0, 300)}` : ''}`);
  return `Google Calendar sample — last month and the next month:\n${digest.join('\n').slice(0, 16000)}`;
}

async function sampleService(service, base44) {
  const type = service === 'facebook' ? 'facebook_pages' : service;
  const conn = await resolveConnection(base44, type);
  if (!conn) throw new Error('NOT_CONNECTED');
  if (service === 'gmail') return await sampleGmail(conn.accessToken);
  if (service === 'facebook') return await sampleFacebook(conn.accessToken);
  if (service === 'googledocs') return await sampleDocs(conn.accessToken);
  if (service === 'googlecalendar') return await sampleCalendar(conn.accessToken);
  throw new Error('Unknown service');
}

// ── Merge learned data into the profile ─────────────────────────────────────

const SERVICE_LABELS = { gmail: 'Gmail', facebook: 'Facebook', googledocs: 'Google Docs', googlecalendar: 'Google Calendar' };

async function mergeLearning(base44, service, learned) {
  const profile = await getProfile(base44);
  const now = new Date().toISOString();
  const updates = {};

  for (const key of ['communication_style', 'writing_habits', 'business_summary', 'brand_voice']) {
    if (learned[key] && learned[key].trim()) updates[key] = learned[key].trim();
  }
  for (const key of ['relationships', 'ongoing_projects']) {
    const incoming = (learned[key] || []).filter(x => x && x.name);
    if (incoming.length) {
      const existing = profile[key] || [];
      const byName = new Map(existing.map(x => [String(x.name).toLowerCase(), x]));
      for (const item of incoming) byName.set(String(item.name).toLowerCase(), item);
      updates[key] = Array.from(byName.values()).slice(0, 30);
    }
  }

  const newLog = [...(profile.learning_log || [])];
  for (const fact of (learned.learned || [])) {
    if (!fact || !fact.trim()) continue;
    newLog.push({ id: `${service}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, source: service, text: fact.trim().slice(0, 500), timestamp: now });
  }
  updates.learning_log = newLog.slice(-200);

  const accountLearnings = (profile.account_learnings || []).filter(a => a.service !== service);
  accountLearnings.push({ service, summary: (learned.service_summary || '').slice(0, 1000), learned_at: now, status: 'learned' });
  updates.account_learnings = accountLearnings;

  const updated = await base44.entities.AutonomyProfile.update(profile.id, updates);
  return updated;
}

// ── The function ────────────────────────────────────────────────────────────

export default async function autonomyEngine(req) {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // ── Scheduled batch: email every user their daily check-in ──────────
    // Invoked by the "Daily Autonomy Check-In" workflow with no logged-in
    // user, so it runs entirely in the service role. The 20-hour per-profile
    // guard makes re-runs idempotent — at most one email per user per day,
    // no matter how often the endpoint is hit.
    if (action === 'daily_check_in_all') {
      const svc = base44.asServiceRole;
      const profRes = await svc.entities.AutonomyProfile.filter({}, '-updated_date', 200).catch(() => []);
      const profiles = Array.isArray(profRes) ? profRes : (profRes?.items || []);
      const results = [];
      for (const profile of profiles.slice(0, 20)) {
        try {
          if (profile.last_check_in && (Date.now() - new Date(profile.last_check_in).getTime()) < 20 * 3600000) {
            results.push({ profile: profile.id, status: 'skipped', reason: 'already_checked_in' });
            continue;
          }
          const ownerId = profile.created_by_id;
          if (!ownerId) { results.push({ profile: profile.id, status: 'skipped', reason: 'no_owner' }); continue; }
          const owner = await svc.entities.User.get(ownerId).catch(() => null);
          if (!owner?.email) { results.push({ profile: profile.id, status: 'skipped', reason: 'no_email' }); continue; }

          // Pre-write emails for today's tasks first so the briefing (and the
          // pending queue) includes them.
          const drafts = await draftTaskEmails(svc, { userId: ownerId, profile }).catch(e => {
            console.error('draftTaskEmails error:', e?.message || e);
            return [];
          });
          const data = await gatherOwnerCheckIn(svc, ownerId, profile, drafts);
          const briefing = await synthesizeCheckIn(svc, data);
          if (!briefing?.one_liner) { results.push({ profile: profile.id, status: 'failed', reason: 'no_briefing', drafts_created: drafts.length }); continue; }

          const now = new Date().toISOString();
          const summaryText = [briefing.one_liner, ...(briefing.done_today || [])].filter(Boolean).join(' | ');
          const history = [...((profile.checkin_history) || []), { date: now, summary: summaryText.slice(0, 1500) }].slice(-30);
          await svc.entities.AutonomyProfile.update(profile.id, { last_check_in: now, checkin_history: history });

          await svc.integrations.Core.SendEmail({
            to: owner.email,
            subject: `Naomi's daily check-in — ${new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}`,
            html: checkinEmailHtml(briefing),
            from_name: 'Naomi — Commune.town',
          });
          results.push({ profile: profile.id, status: 'emailed', to: owner.email, drafts_created: drafts.length });
        } catch (e) {
          console.error('daily_check_in_all profile error:', e?.message || e);
          results.push({ profile: profile.id, status: 'error', error: e?.message || String(e) });
        }
      }
      return Response.json({ success: true, processed: results.length, results });
    }

    const user = await base44.auth.me();
    if (!user) return err('Unauthorized', 401);

    // ── Learn from one of the user's connected accounts ──────────────────
    if (action === 'learn_from_account') {
      const service = SERVICES.find(s => s === body.service);
      if (!service) return err(`service must be one of: ${SERVICES.join(', ')}`);
      let sample;
      try {
        sample = await sampleService(service, base44);
      } catch (e) {
        const msg = e.message === 'NOT_CONNECTED'
          ? `${SERVICE_LABELS[service]} is not connected yet — connect it in Settings → Connected Accounts, then run learning again.`
          : `Could not read your ${SERVICE_LABELS[service]}: ${e.message}`;
        return Response.json({ error: msg }, { status: 400 });
      }

      const label = SERVICE_LABELS[service];
      let learned;
      try {
        const res = await base44.integrations.Core.InvokeLLM({
          prompt: `You are building a private profile of one person: ${user.email || 'the user'} of Commune.town, a sales-enablement platform. Study the ${label} data below — their OWN data — and extract what it reveals about WHO they are and HOW they work.\n\nProduce:\n- communication_style: how they write and talk to people (tone, formality, warmth, directness) — this is used to draft emails that sound like they wrote them.\n- writing_habits: greetings, sign-offs, vocabulary, phrases, emoji, formatting they actually use.\n- business_summary: what their business actually is and does, who their customers are.\n- brand_voice: how they present themselves/their brand publicly.\n- relationships: the 5-10 people they communicate with most and the context (name + context each).\n- ongoing_projects: 3-8 active projects/deals/threads (name + one-line summary each).\n- learned: 5-10 short one-line facts worth remembering about this person from this data (each a standalone sentence).\n- service_summary: one short paragraph summarizing what the ${label} data showed.\n\nOnly state what the data supports — never invent. If the data is thin, return short honest descriptions, not filler.\n\nDATA:\n${sample}`,
          response_json_schema: LEARN_SCHEMA
        });
        learned = typeof res === 'object' ? res : {};
      } catch (e) {
        return Response.json({ error: `Learning failed: ${e.message}` }, { status: 500 });
      }

      const profile = await mergeLearning(base44, service, learned);
      return Response.json({
        success: true,
        service,
        summary: learned.service_summary || '',
        learned_count: (learned.learned || []).length,
        profile
      });
    }

    // ── Daily check-in briefing ──────────────────────────────────────────
    if (action === 'daily_check_in') {
      const since = new Date(Date.now() - 24 * 3600000).toISOString();
      const todayStr = new Date().toISOString().split('T')[0];
      const profile = await getProfile(base44).catch(() => null);
      // Pre-write emails for today's linked tasks — they land in the Today
      // review queue and appear in the briefing's pending list below.
      const drafts = await draftTaskEmails(base44, { userId: user.id, profile }).catch(e => {
        console.error('draftTaskEmails error:', e?.message || e);
        return [];
      });
      const [activities, eventsToday, openTodos, pendingMsgs, aiTasks, callTimes] = await Promise.all([
        base44.entities.Activity.filter({ created_date: { $gte: since } }, '-created_date', 100).catch(() => []),
        base44.entities.CalendarEvent.filter({ date: todayStr }, 'time', 50).catch(() => []),
        base44.entities.TodoItem.filter({ status: 'open' }, 'due_date', 50).catch(() => []),
        base44.entities.PendingMessage.filter({ status: 'pending' }, '-created_date', 50).catch(() => []),
        base44.entities.AITask.list('-updated_date', 20).catch(() => []),
        base44.entities.Contact.filter({ preferred_call_time: { $ne: '' } }, '-updated_date', 15).catch(() => []),
      ]);
      const asArr = (x) => Array.isArray(x) ? x : (x?.items || []);
      const act = asArr(activities);
      const evts = asArr(eventsToday);
      const todos = asArr(openTodos);
      const pending = asArr(pendingMsgs).filter((p) => p.owner_user_id ? p.owner_user_id === user.id : p.created_by_id === user.id);
      const tasks = asArr(aiTasks);

      const ambientRecs = await base44.entities.AmbientNote.filter({ updated_date: { $gte: since } }, '-updated_date', 5).catch(() => []);
      const data = shapeCheckInData({
        act, evts, todos, pending, tasks, profile,
        callTimes: asArr(callTimes).filter(c => c.preferred_call_time), drafts,
        ambient: ambientBrief(asArr(ambientRecs)),
      });

      let briefing;
      try {
        briefing = await synthesizeCheckIn(base44, data);
      } catch (e) {
        return Response.json({ error: `Check-in failed: ${e.message}` }, { status: 500 });
      }

      // Save to the profile's check-in history.
      try {
        const now = new Date().toISOString();
        const summaryText = [briefing.one_liner, ...(briefing.done_today || [])].filter(Boolean).join(' | ');
        const history = [...((profile?.checkin_history) || []), { date: now, summary: summaryText.slice(0, 1500) }].slice(-30);
        await base44.entities.AutonomyProfile.update(profile.id, { last_check_in: now, checkin_history: history });
      } catch (e) { console.error('check-in history save failed:', e); }

      return Response.json({ success: true, briefing, profile, drafts_created: drafts.length, drafts });
    }

    // ── Learn from the user's edits to an AI-drafted email ───────────────
    if (action === 'learn_from_email_edit') {
      const strip = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
      const orig = strip(body.original_body);
      const final = strip(body.final_body);
      if (!orig || !final) return err('original_body and final_body are required');
      if (orig === final && strip(body.original_subject) === strip(body.final_subject)) {
        return Response.json({ success: true, learned: 0, reason: 'unchanged' });
      }
      const profile = await getProfile(base44);
      let lessons;
      try {
        const res = await base44.integrations.Core.InvokeLLM({
          prompt: `The user just edited an AI-drafted email before sending it. Compare the AI's draft to what the user actually sent and extract what this reveals about how the user writes, so future drafts sound like them.\n\nContact: ${body.contact_name || 'unknown'}\nTask context: ${body.task_title || ''}\n\nAI DRAFT SUBJECT: ${body.original_subject || ''}\nAI DRAFT BODY:\n${orig.slice(0, 3000)}\n\nUSER'S FINAL SUBJECT: ${body.final_subject || ''}\nUSER'S FINAL BODY:\n${final.slice(0, 3000)}\n\nProduce JSON:\n- learned: 1-4 short one-line writing lessons (greeting changes, tone shifts, length preferences, sign-offs, phrases the user added or removed). Empty array if the edit was trivial (typos or small facts only).\n- writing_habits_update: one short paragraph describing the user's email-writing habits overall, refined by this edit. Base it on their known profile context below plus this diff.\n\nKnown profile — communication style: ${profile.communication_style || '(none yet)'}\nKnown writing habits: ${profile.writing_habits || '(none yet)'}`,
          response_json_schema: {
            type: 'object',
            properties: {
              learned: { type: 'array', items: { type: 'string' } },
              writing_habits_update: { type: 'string' }
            }
          }
        });
        lessons = typeof res === 'object' ? res : {};
      } catch (e) {
        return Response.json({ error: `Learning failed: ${e.message}` }, { status: 500 });
      }
      const now = new Date().toISOString();
      const updates = {};
      const newLog = [...(profile.learning_log || [])];
      for (const fact of (lessons.learned || [])) {
        if (!fact || !fact.trim()) continue;
        newLog.push({ id: `email_edit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`, source: 'email_edits', text: fact.trim().slice(0, 300), timestamp: now });
      }
      updates.learning_log = newLog.slice(-200);
      if (lessons.writing_habits_update && lessons.writing_habits_update.trim()) {
        updates.writing_habits = lessons.writing_habits_update.trim().slice(0, 1000);
      }
      await base44.entities.AutonomyProfile.update(profile.id, updates);
      return Response.json({ success: true, learned: (lessons.learned || []).length });
    }

    return err('action must be "learn_from_account", "daily_check_in", or "learn_from_email_edit"');
  } catch (error) {
    console.error('autonomyEngine error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}