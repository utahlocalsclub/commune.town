import { isDoNotContact, dncReason } from './doNotContact.ts';
import { resolveActingConnection } from './resolveConnection.ts';

// Shared nurture execution engine — used by enrollContact (immediate first touch)
// and processNurtureQueue (scheduled subsequent touches). Runs entirely in the
// service role so it works in scheduled/workflow contexts with no app user.
//
// Flow per enrollment run: walk steps from current_step_index. Send the next
// email (after checking Gmail for a reply since the last send — stop + notify if
// replied), then hit the following "wait" and schedule the next run. When the
// last step is done, mark completed and notify. All sends reuse the sendGmail
// function so attachments + MIME handling stay in one place.

function buildPlaceholders(contact, user) {
  const split = (full) => {
    if (!full) return { first: "", last: "" };
    const p = String(full).trim().split(/\s+/);
    return { first: p[0] || "", last: p.length > 1 ? p.slice(1).join(" ") : "" };
  };
  const c = split(contact?.name || contact?.full_name);
  const s = split(user?.full_name || user?.name);
  return {
    first_name: c.first, last_name: c.last,
    name: contact?.name || contact?.full_name || c.first || "",
    email: contact?.email || "", phone: contact?.phone || contact?.mobile || "",
    company: contact?.company || (contact?.is_company ? contact?.name : "") || "",
    job_position: contact?.job_position || contact?.role || "",
    city: contact?.city || "", state: contact?.state || "", website: contact?.website || "",
    sender_name: user?.full_name || user?.name || s.first || "",
    sender_email: user?.email || "", sender_phone: user?.phone || user?.mobile || "",
    sender_company: user?.company || "",
    date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    time: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
    sender: user?.full_name || user?.name || s.first || "",
  };
}

function renderPlaceholders(str, p) {
  if (!str) return "";
  return String(str).replace(/\{\{(\w+)\}\}/g, (m, k) => (p && p[k] != null ? String(p[k]) : m));
}

function evaluateCondition(contact, step) {
  const t = step.condition_type;
  const v = (step.condition_value ?? "").toString().trim().toLowerCase();
  if (!t || t === "always") return true;
  const val = contact ? contact[{
    pipeline_phase_equals: "pipeline_phase", pipeline_phase_not_equals: "pipeline_phase",
    pipeline_stage_is: "deals_phase", has_tag: "tags", not_has_tag: "tags",
    priority_equals: "priority", source_equals: "source", city_equals: "city",
    state_equals: "state", company_equals: "company", industry_equals: "category",
    has_email: "email", has_phone: "phone", is_company: "is_company",
    expected_value_gte: "expected_value", no_activity_days: "last_activity",
  }[t] || ""] : undefined;
  switch (t) {
    case "pipeline_phase_equals": return (val ?? "").toString().trim().toLowerCase() === v;
    case "pipeline_phase_not_equals": return (val ?? "").toString().trim().toLowerCase() !== v;
    case "pipeline_stage_is": return (val ?? "").toString().trim().toLowerCase() === v;
    case "has_tag": return Array.isArray(val) ? val.some(x => String(x).trim().toLowerCase() === v) : false;
    case "not_has_tag": return Array.isArray(val) ? !val.some(x => String(x).trim().toLowerCase() === v) : true;
    case "priority_equals": return (val ?? "").toString().trim().toLowerCase() === v;
    case "source_equals": case "city_equals": case "state_equals":
    case "company_equals": case "industry_equals": return (val ?? "").toString().trim().toLowerCase() === v;
    case "has_email": return !!(val && String(val).trim());
    case "has_phone": return !!(val && String(val).trim());
    case "is_company": return !!val;
    case "expected_value_gte": return Number(val || 0) >= Number(step.condition_value || 0);
    case "no_activity_days": { if (!val) return true; return (Date.now() - new Date(val).getTime()) >= Number(step.condition_value || 0) * 86400000; }
    default: return true;
  }
}

// Check global stop conditions on the automation — halts the workflow before
// each step if the contact has been moved to Lost, tagged Not Interested, etc.
function checkStopConditions(contact, automation) {
  // Site-wide do-not-contact: these halt EVERY workflow regardless of the
  // automation's own stop-condition settings — a Lost phase on any pipeline,
  // Not Interested / Not a Good Fit, or the Do Not Call flag.
  if (isDoNotContact(contact)) return { stop: true, reason: dncReason(contact) };
  // Bounced address — hold until a working email is found (findCorrectEmails
  // re-queues the enrollment once it is).
  if (contact?.email_bounced) return { stop: true, reason: "email_bounced" };
  return { stop: false };
}

async function getGmailToken(base44, userId) {
  const conn = await resolveActingConnection(base44, 'gmail', userId);
  return conn?.accessToken || null;
}

// Has the contact replied since the last automated send? Used to decide whether
// to continue the sequence or stop it.
export async function checkReply(base44, enrollment, contact) {
  if (!contact?.email || !enrollment.last_sent_at) return false;
  const token = await getGmailToken(base44, enrollment.user_id);
  if (!token) return false;
  const since = Math.floor(new Date(enrollment.last_sent_at).getTime() / 1000);
  const q = `from:${contact.email} newer:${since}`;
  try {
    const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=3&q=${encodeURIComponent(q)}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!r.ok) return false;
    const j = await r.json();
    return (j.messages || []).length > 0;
  } catch (e) { return false; }
}

// A company's Point of Contact receives every workflow email sent to that
// company (the POC toggle on the contact card promises this). Falls back to
// the company's own email when no POC with an address is set.
async function withRecipientEmail(base44, contact) {
  if (!contact) return contact;
  const ids = contact.related_contact_ids || [];
  if (!ids.length) return contact;
  try {
    const related = await base44.asServiceRole.entities.Contact.filter({ id: { $in: ids }, is_poc: true }, "-updated_date", 5);
    const poc = (related || []).find(r => r.email);
    if (poc) return { ...contact, email: poc.email, poc_name: poc.name };
  } catch (e) { console.error("POC lookup failed:", e?.message); }
  return contact;
}

async function sendEmail(base44, step, contact, placeholders, userId, trackingId) {
  const to = contact?.email;
  if (!to) return { success: false, error: "no_email" };
  let html = step.body || "";
  // Append the sender's email signature if the step has it enabled
  if (step.append_signature && userId) {
    try {
      const user = await base44.asServiceRole.entities.User.get(userId);
      if (user?.email_signature) {
        const sig = user.email_signature.trim();
        const divider = '<div style="margin-top:20px;border-top:1px solid #e0e0e0;padding-top:12px;font-size:13px;color:#555;">';
        html = `${html}${divider}${sig}</div>`;
      }
    } catch (e) { /* non-critical */ }
  }
  const payload = {
    to,
    subject: step.subject || "",
    html,
    placeholders,
    templateId: step.template_id || undefined,
    attachments: step.attachments || [],
    isTest: false,
    // Attribute the send to the workflow owner so their daily email cap applies.
    user_id: userId || undefined,
    // Carries the open-tracking pixel for this enrollment.
    trackingId: trackingId || undefined,
  };
  try {
    const res = await base44.functions.invoke('sendGmail', payload);
    const data = res?.data || res;
    return { success: !!data?.success, messageId: data?.messageId, threadId: data?.threadId, error: data?.error };
  } catch (e) { return { success: false, error: e.message }; }
}

async function logContact(base44, contactId, type, note) {
  try {
    const c = await base44.asServiceRole.entities.Contact.get(contactId);
    const al = [...(c.activity_log || []), { type, timestamp: new Date().toISOString(), note }];
    await base44.asServiceRole.entities.Contact.update(contactId, { activity_log: al, last_activity: new Date().toISOString() });
  } catch (e) {}
}

async function notifyTerminal(base44, enrollment, contact, kind) {
  const subj = kind === "replied"
    ? `Reply received — "${enrollment.automation_name}" stopped`
    : `Nurture complete — "${enrollment.automation_name}"`;
  const desc = kind === "replied"
    ? `${contact?.name || "Contact"} replied to your nurture sequence. The workflow has been stopped automatically.`
    : `${contact?.name || "Contact"} completed the "${enrollment.automation_name}" sequence with no reply.`;
  try {
    await base44.asServiceRole.entities.Activity.create({
      type: "note",
      subject: kind === "replied" ? `Reply received — ${enrollment.automation_name} stopped` : `Nurture complete — ${enrollment.automation_name}`,
      contact_id: contact?.id,
      contact_name: contact?.name,
      status: "completed",
      owner: enrollment.user_id,
      team_id: contact?.team_id || null,
      description: desc,
    });
  } catch (e) {}
  await logContact(base44, contact?.id, kind === "replied" ? "nurture_reply" : "nurture_complete", subj);
}

async function finalize(base44, enrollment, patch) {
  try {
    await base44.asServiceRole.entities.WorkflowEnrollment.update(enrollment.id, patch);
  } catch (e) {}
  if (["completed", "stopped", "failed"].includes(patch.status) && enrollment.automation_id) {
    try {
      const a = await base44.asServiceRole.entities.Automation.get(enrollment.automation_id);
      if (a) await base44.asServiceRole.entities.Automation.update(enrollment.automation_id, { completed_count: (a.completed_count || 0) + 1 });
    } catch (e) {}
  }
  return { status: patch.status, nextStepAt: patch.next_step_at };
}

// A reply was found: stamp it on the enrollment (so the workflow shows
// "Replied") and apply the workflow's reply behavior. Shared by the send path
// and the queue's reply sweep, so a reply is recorded the same way however it
// is noticed. Returns a finalized result when the sequence stops.
export async function applyReplyOutcome(base44, enrollment, contact, automation, log = null, stepIndex = null) {
  const nowIso = new Date().toISOString();
  const patch = {
    last_reply_at: nowIso,
    last_reply_check_at: nowIso,
    reply_count: (enrollment.reply_count || 0) + 1,
    last_sent_at: enrollment.last_sent_at,
    last_message_id: enrollment.last_message_id,
    last_thread_id: enrollment.last_thread_id,
  };
  const behavior = automation?.reply_behavior || "stop_and_review";
  const shouldStop = behavior === "stop_and_review" || behavior === "stop_silently";

  if (!shouldStop) {
    if (behavior === "notify_only") await notifyTerminal(base44, enrollment, contact, "replied");
    try { await base44.asServiceRole.entities.WorkflowEnrollment.update(enrollment.id, patch); } catch (e) {}
    return { status: "active" };
  }

  if (behavior === "stop_and_review") await notifyTerminal(base44, enrollment, contact, "replied");
  return await finalize(base44, enrollment, {
    ...patch,
    status: "stopped",
    stop_reason: "replied",
    current_step_index: stepIndex == null ? enrollment.current_step_index : stepIndex,
    last_step_at: nowIso,
    completed_at: nowIso,
    next_step_at: null,
    ...(log ? { log } : {}),
  });
}

async function handleAIReplyAndRank(base44, contact, enrollment, step, placeholders, log, idx, autoSend) {
  try {
    // Fetch the contact's latest reply from Gmail
    const token = await getGmailToken(base44, enrollment.user_id);
    let replyText = "";
    if (token && contact?.email) {
      try {
        const q = `from:${contact.email} newer:${Math.floor((Date.now() - 7 * 86400000) / 1000)}`;
        const r = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=1&q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${token}` } });
        if (r.ok) {
          const j = await r.json();
          if (j.messages?.length) {
            const msg = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${j.messages[0].id}?format=full`, { headers: { Authorization: `Bearer ${token}` } });
            const msgJson = await msg.json();
            replyText = (msgJson.snippet || "").slice(0, 2000);
          }
        }
      } catch (e) {}
    }

    const action = step.then_action || step.ai_reply_action || "both";
    const doReply = action === "draft_reply" || action === "both" || step.then_action === "ai_reply";
    const doRank = action === "rank_lead" || action === "both" || step.then_action === "rank_lead";

    if (doReply && replyText) {
      const prompt = step.ai_reply_prompt || "Read the contact's reply and draft a professional response. Address their concerns and offer a next step.";
      const aiRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
        prompt: `${prompt}\n\nContact: ${contact.name}\nCompany: ${contact.company || "N/A"}\nPipeline phase: ${contact.pipeline_phase}\n\nContact's reply:\n${replyText}\n\nDraft a reply email. Return JSON with "subject" and "body" (HTML with <p> tags).`,
        response_json_schema: { type: "object", properties: { subject: { type: "string" }, body: { type: "string" }, summary: { type: "string" } } },
      });
      const aiEmail = aiRes && typeof aiRes === "object" ? aiRes : { subject: "Re: Your inquiry", body: String(aiRes || "") };

      // Create a task for manual approval in the Today/Calendar section
      try {
        await base44.asServiceRole.entities.TodoItem.create({
          title: `Review AI reply for ${contact.name}`, contact_id: contact.id, contact_name: contact.name,
          status: "open", priority: "high",
          due_date: new Date(Date.now() + 24 * 3600000).toISOString(),
          team_id: contact.team_id || null,
          notes: `AI-drafted reply for "${enrollment.automation_name}".\n\nSubject: ${aiEmail.subject}\n\nDraft:\n${(aiEmail.body || "").replace(/<[^>]+>/g, "").slice(0, 500)}\n\nReply to: ${contact.email}`,
        });
        log.push({ step: idx, type: "ai_reply", result: "reply_drafted", timestamp: new Date().toISOString() });
      } catch (e) {}
    }

    if (doRank) {
      try {
        const rankRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
          prompt: `Rank this sales lead's importance based on their reply and profile.\n\nContact: ${contact.name}\nCompany: ${contact.company || "N/A"}\nPipeline: ${contact.pipeline_phase}\nTags: ${(contact.tags || []).join(", ")}\nReply: ${replyText || "(no reply yet)"}\n\nReturn JSON with "rank" (one of: high, medium, low) and "reason" (1 sentence).`,
          response_json_schema: { type: "object", properties: { rank: { type: "string", enum: ["high", "medium", "low"] }, reason: { type: "string" } } },
        });
        const rank = rankRes?.rank || "medium";
        const reason = rankRes?.reason || "";
        // Update the contact's priority based on AI ranking
        const priorityMap = { high: "high", medium: "medium", low: "low" };
        await base44.asServiceRole.entities.Contact.update(contact.id, { priority: priorityMap[rank] || contact.priority });
        // Add a tag for the AI rank
        const c = await base44.asServiceRole.entities.Contact.get(contact.id);
        const tags = [...new Set([...(c.tags || []).filter(t => !t.startsWith("ai_rank:")), `ai_rank:${rank}`])];
        await base44.asServiceRole.entities.Contact.update(contact.id, { tags });
        await logContact(base44, contact.id, "ai_rank", `AI ranked lead as ${rank}. ${reason}`);
        log.push({ step: idx, type: "ai_rank", result: rank, timestamp: new Date().toISOString() });
      } catch (e) {}
    }
  } catch (e) {
    log.push({ step: idx, type: "ai_reply", result: "error", error: e.message, timestamp: new Date().toISOString() });
  }
}

export async function processEnrollment(base44, enrollment) {
  // The LIVE workflow always wins. steps_snapshot was captured the moment the
  // contact was enrolled, so every edit made afterwards (reworded copy, a new
  // link, a new step) was silently ignored and the queue kept mailing the old
  // version — while the test send, which reads the workflow, looked correct.
  // The snapshot is now only a fallback for a workflow that was deleted.
  const liveAutomation = enrollment.automation_id
    ? await base44.asServiceRole.entities.Automation.get(enrollment.automation_id).catch(() => null)
    : null;
  const liveSteps = Array.isArray(liveAutomation?.steps) ? liveAutomation.steps : [];
  const steps = liveSteps.length > 0
    ? liveSteps
    : (Array.isArray(enrollment.steps_snapshot) ? enrollment.steps_snapshot : []);
  let idx = Number(enrollment.current_step_index || 0);
  const now = new Date();
  const log = Array.isArray(enrollment.log) ? [...enrollment.log] : [];
  const contact = await withRecipientEmail(
    base44,
    await base44.asServiceRole.entities.Contact.get(enrollment.contact_id).catch(() => null),
  );

  if (!contact) {
    return await finalize(base44, enrollment, {
      status: "failed", stop_reason: "contact_not_found", current_step_index: idx,
      last_step_at: now.toISOString(), completed_at: now.toISOString(), next_step_at: null, log,
    });
  }

  let enroller = null;
  if (enrollment.user_id) enroller = await base44.asServiceRole.entities.User.get(enrollment.user_id).catch(() => null);
  const placeholders = buildPlaceholders(contact, enroller);
  const automation = liveAutomation || (enrollment.automation_id ? await base44.asServiceRole.entities.Automation.get(enrollment.automation_id).catch(() => null) : null);
  const autoSend = !!automation?.auto_send;
  // The workflow's OWN "Auto-send" switch is the user's explicit decision for
  // this sequence, so it governs sending: on = emails go out, off = held in the
  // Today review queue. (A separate global autonomy default used to veto this,
  // so sequences set to auto-send silently piled up as drafts forever.)
  const emailsAuto = autoSend;

  while (idx < steps.length) {
    const step = steps[idx] || {};

    // Global stop conditions — halt before this step if the contact was moved
    // to Lost, tagged Not Interested, etc. since the workflow started.
    const stopCheck = checkStopConditions(contact, automation);
    if (stopCheck.stop) {
      log.push({ step: idx, type: "stop_condition", result: "stopped", reason: stopCheck.reason, timestamp: now.toISOString() });
      // Also skip any held-for-review emails for this contact so they never send.
      try {
        await base44.asServiceRole.entities.PendingMessage.updateMany(
          { contact_id: contact.id, status: "pending" },
          { $set: { status: "skipped" } }
        );
      } catch (e) {}
      await notifyTerminal(base44, enrollment, contact, "replied");
      return await finalize(base44, enrollment, {
        status: "stopped", stop_reason: stopCheck.reason, current_step_index: idx,
        last_step_at: now.toISOString(), completed_at: now.toISOString(), next_step_at: null,
        last_sent_at: enrollment.last_sent_at, last_message_id: enrollment.last_message_id, last_thread_id: enrollment.last_thread_id, log,
      });
    }

    if (step.type === "wait") {
      const hours = Number(step.delay_hours) || 24;
      return await finalize(base44, enrollment, {
        status: "active", current_step_index: idx + 1,
        next_step_at: new Date(now.getTime() + hours * 3600000).toISOString(),
        last_step_at: now.toISOString(),
        last_sent_at: enrollment.last_sent_at,
        last_message_id: enrollment.last_message_id,
        last_thread_id: enrollment.last_thread_id,
        log,
      });
    }

      if (step.type === "email") {
      // Review-by-default: unless BOTH the automation auto-sends AND the
      // owner's autonomy settings allow emails to run without review, hold
      // the rendered message in the Today review queue instead of sending it.
      // The user edits + sends (or skips) from there. The sequence keeps
      // advancing.
      if (!emailsAuto) {
        try {
          // Append the sender's signature to the held message body
          let heldBody = renderPlaceholders(step.body || "", placeholders);
          if (step.append_signature && enroller?.email_signature) {
            const sig = enroller.email_signature.trim();
            const divider = '<div style="margin-top:20px;border-top:1px solid #e0e0e0;padding-top:12px;font-size:13px;color:#555;">';
            heldBody = `${heldBody}${divider}${sig}</div>`;
          }
          await base44.asServiceRole.entities.PendingMessage.create({
            channel: "email",
            status: "pending",
            to: contact?.email || "",
            subject: renderPlaceholders(step.subject || "", placeholders),
            body: heldBody,
            contact_id: contact.id,
            contact_name: contact.name,
            automation_id: enrollment.automation_id || null,
            automation_name: enrollment.automation_name || null,
            enrollment_id: enrollment.id,
            step_index: idx,
            template_id: step.template_id || null,
            template_name: step.template_name || null,
            attachments: step.attachments || [],
            team_id: contact.team_id || null,
            owner_user_id: enrollment.user_id || null,
          });
          log.push({ step: idx, type: "email", result: "held_for_review", timestamp: now.toISOString() });
        } catch (e) { log.push({ step: idx, type: "email", result: "draft_create_failed", error: e.message, timestamp: now.toISOString() }); }
        idx++;
        continue;
      }
      const gmail = await getGmailToken(base44, enrollment.user_id);
      if (!gmail) {
        log.push({ step: idx, type: "email", result: "skipped_no_connection", timestamp: now.toISOString() });
        return { status: "skipped", reason: "no_gmail_connection", enrollment_id: enrollment.id };
      }
      if (enrollment.last_sent_at) {
        const replied = await checkReply(base44, enrollment, contact);
        log.push({ step: idx, type: "reply_check", result: replied ? "replied" : "no_reply", timestamp: now.toISOString() });
        if (replied) {
          // Records the reply on the enrollment and applies the workflow's
          // reply behavior (stop + notify by default).
          const outcome = await applyReplyOutcome(base44, enrollment, contact, automation, log, idx);
          if (outcome.status === "stopped") return outcome;
        } else {
          // Note when we last looked, so the queue's reply sweep doesn't
          // re-check Gmail for this contact every few minutes.
          try {
            await base44.asServiceRole.entities.WorkflowEnrollment.update(enrollment.id, { last_reply_check_at: new Date().toISOString() });
          } catch (e) {}
        }
      }
      const sendRes = await sendEmail(base44, step, contact, placeholders, enrollment.user_id, enrollment.id);
      log.push({ step: idx, type: "email", result: sendRes.success ? "sent" : "failed", timestamp: now.toISOString(), error: sendRes.error });
      if (!sendRes.success) {
        // No address on file isn't a send failure — stop cleanly with a clear
        // reason so real delivery errors stand out in the workflow stats.
        const noEmail = sendRes.error === "no_email";
        return await finalize(base44, enrollment, {
          status: noEmail ? "stopped" : "failed", stop_reason: noEmail ? "no_email_on_file" : "email_failed", current_step_index: idx,
          last_step_at: now.toISOString(), completed_at: now.toISOString(), next_step_at: null, log,
        });
      }
      await logContact(base44, contact.id, "automation", `Nurture email sent: ${step.template_name || step.subject || "touch"}`);
      idx++;
      enrollment = {
        ...enrollment,
        last_sent_at: now.toISOString(),
        last_message_id: sendRes.messageId || "",
        last_thread_id: sendRes.threadId || "",
      };
      continue;
    }

    if (step.type === "tag") {
      if (contact.id && step.tag_name) {
        try {
          const c = await base44.asServiceRole.entities.Contact.get(contact.id);
          const tags = [...new Set([...(c.tags || []), step.tag_name])];
          await base44.asServiceRole.entities.Contact.update(contact.id, { tags });
          log.push({ step: idx, type: "tag", result: "added", tag: step.tag_name, timestamp: now.toISOString() });
        } catch (e) { log.push({ step: idx, type: "tag", result: "error", timestamp: now.toISOString() }); }
      } else log.push({ step: idx, type: "tag", result: "skipped", timestamp: now.toISOString() });
      idx++; continue;
    }

    if (step.type === "internal") {
      log.push({ step: idx, type: "note", result: "logged", note: step.note, timestamp: now.toISOString() });
      idx++; continue;
    }

    if (step.type === "if_then") {
      const passed = evaluateCondition(contact, step);
      log.push({ step: idx, type: "if_then", result: passed ? "passed" : "blocked", timestamp: now.toISOString() });
      if (!passed) { idx++; continue; }
      if (step.then_action === "skip_rest" || step.then_action === "stop_workflow") {
        if (step.then_action === "stop_workflow") {
          // Create an activity so the lead shows up in Today and Calendar
          try {
            await base44.asServiceRole.entities.Activity.create({
              type: "note", subject: `Workflow stopped: ${enrollment.automation_name}`,
              description: `${contact?.name || "Contact"} triggered a stop condition in "${enrollment.automation_name}". Review and follow up manually.`,
              contact_id: contact.id, contact_name: contact.name, status: "completed",
              owner: enrollment.user_id, team_id: contact.team_id || null,
            });
            await base44.asServiceRole.entities.TodoItem.create({
              title: `Review ${contact.name} — workflow stopped`, contact_id: contact.id, contact_name: contact.name,
              status: "open", priority: "high", due_date: new Date(now.getTime() + 24 * 3600000).toISOString(),
              team_id: contact.team_id || null, notes: `Workflow "${enrollment.automation_name}" stopped. Review and follow up.`,
            });
            await logContact(base44, contact.id, "workflow_stop", `Workflow stopped: ${enrollment.automation_name}`);
          } catch (e) {}
        }
        await notifyTerminal(base44, enrollment, contact, "complete");
        return await finalize(base44, enrollment, {
          status: step.then_action === "stop_workflow" ? "stopped" : "completed",
          stop_reason: step.then_action === "stop_workflow" ? "stop_workflow_action" : undefined,
          current_step_index: steps.length,
          last_step_at: now.toISOString(), completed_at: now.toISOString(), next_step_at: null,
          last_sent_at: enrollment.last_sent_at, last_message_id: enrollment.last_message_id, last_thread_id: enrollment.last_thread_id, log,
        });
      }
      if (step.then_action === "send_custom_email" && step.then_body) {
        if (!emailsAuto) {
          // Autonomy: emails are set to review — hold it in the Today queue.
          try {
            let heldBody = renderPlaceholders(step.then_body, placeholders);
            if (step.then_append_signature && enroller?.email_signature) {
              const sig = enroller.email_signature.trim();
              const divider = '<div style="margin-top:20px;border-top:1px solid #e0e0e0;padding-top:12px;font-size:13px;color:#555;">';
              heldBody = `${heldBody}${divider}${sig}</div>`;
            }
            await base44.asServiceRole.entities.PendingMessage.create({
              channel: "email", status: "pending",
              to: contact?.email || "",
              subject: renderPlaceholders(step.then_subject || "", placeholders),
              body: heldBody,
              contact_id: contact.id, contact_name: contact.name,
              automation_id: enrollment.automation_id || null,
              automation_name: enrollment.automation_name || null,
              enrollment_id: enrollment.id, step_index: idx,
              team_id: contact.team_id || null,
              owner_user_id: enrollment.user_id || null,
            });
            log.push({ step: idx, type: "if_then", result: "then_email_held_for_review", timestamp: now.toISOString() });
          } catch (e) { log.push({ step: idx, type: "if_then", result: "draft_create_failed", error: e.message, timestamp: now.toISOString() }); }
          idx++; continue;
        }
        const sendRes = await sendEmail(base44, { subject: step.then_subject || "", body: step.then_body, append_signature: step.then_append_signature, attachments: [] }, contact, placeholders, enrollment.user_id, enrollment.id);
        log.push({ step: idx, type: "if_then", result: sendRes.success ? "then_email_sent" : "then_email_failed", timestamp: now.toISOString(), error: sendRes.error });
        if (sendRes.success) {
          enrollment = { ...enrollment, last_sent_at: now.toISOString(), last_message_id: sendRes.messageId || "", last_thread_id: sendRes.threadId || "" };
          await logContact(base44, contact.id, "automation", `If/Then email sent: ${step.then_subject || ""}`);
        }
        idx++; continue;
      }
      if (step.then_action === "add_tag" && contact.id && step.then_tag) {
        try {
          const c = await base44.asServiceRole.entities.Contact.get(contact.id);
          const tags = [...new Set([...(c.tags || []), step.then_tag])];
          await base44.asServiceRole.entities.Contact.update(contact.id, { tags });
        } catch (e) {}
      }
      if (step.then_action === "create_task" && contact.id) {
        try {
          await base44.asServiceRole.entities.TodoItem.create({
            title: step.then_tag || `Follow up: ${contact.name}`, contact_id: contact.id, contact_name: contact.name,
            status: "open", priority: "medium", due_date: new Date(now.getTime() + 24 * 3600000).toISOString(),
            team_id: contact.team_id || null, notes: `Created by workflow: ${enrollment.automation_name}`,
          });
          log.push({ step: idx, type: "if_then", result: "task_created", timestamp: now.toISOString() });
        } catch (e) {}
      }
      if (step.then_action === "ai_reply" || step.then_action === "rank_lead") {
        await handleAIReplyAndRank(base44, contact, enrollment, step, placeholders, log, idx, autoSend);
      }
      idx++; continue;
    }

    if (step.type === "review_request") {
      if (step.listing_id) {
        try {
          const token = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
          await base44.asServiceRole.entities.ReviewRequest.create({
            token, listing_id: step.listing_id, listing_name: step.listing_name || "", platform: step.platform || "google",
            contact_id: contact.id, contact_name: contact.name, contact_email: contact.email, contact_phone: contact.phone,
            method: step.method || "email", status: "pending", sent_at: now.toISOString(), automation_id: enrollment.automation_id, team_id: contact.team_id,
          });
          log.push({ step: idx, type: "review_request", result: "created", timestamp: now.toISOString() });
        } catch (e) { log.push({ step: idx, type: "review_request", result: "error", error: e.message, timestamp: now.toISOString() }); }
      } else log.push({ step: idx, type: "review_request", result: "no_listing", timestamp: now.toISOString() });
      idx++; continue;
    }

    if (step.type === "ai") {
      try {
        const aiPrompt = step.ai_prompt || "Write a personalized email for this contact.";
        const contactContext = `Contact: ${contact.name || "N/A"}, Company: ${contact.company || (contact.is_company ? contact.name : "") || "N/A"}, Industry: ${(contact.industries || []).join(", ") || "N/A"}, Tags: ${(contact.tags || []).join(", ") || "none"}, Pipeline Phase: ${contact.pipeline_phase || "N/A"}, City: ${contact.city || "N/A"}, State: ${contact.state || "N/A"}, Website: ${contact.website || "N/A"}. Last activity: ${(contact.activity_log || []).slice(-1)[0]?.note || "none"}.`;

        if (step.ai_action === "generate_note") {
          const aiRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
            prompt: `${aiPrompt}\n\nContact context: ${contactContext}\n\nWrite a concise internal note (2-3 sentences) about this contact and what the next best action would be.`,
          });
          const noteText = typeof aiRes === "string" ? aiRes : (aiRes?.response || JSON.stringify(aiRes));
          await logContact(base44, contact.id, "ai_note", `AI generated note: ${noteText}`);
          log.push({ step: idx, type: "ai", result: "note_generated", timestamp: now.toISOString() });
        } else {
          // generate_email — AI writes the subject + body, then send or hold for review
          const aiRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
            prompt: `${aiPrompt}\n\nContact context: ${contactContext}\n\nWrite a professional email. Format the body as clean HTML with <p> tags for each paragraph. Use {{first_name}}, {{company}} as merge tags where helpful. Return JSON with "subject" and "body" fields.`,
            response_json_schema: {
              type: "object",
              properties: {
                subject: { type: "string" },
                body: { type: "string" },
              },
            },
          });
          const aiEmail = aiRes && typeof aiRes === "object" ? aiRes : { subject: "Follow up", body: String(aiRes || "") };
          const aiSubject = renderPlaceholders(aiEmail.subject || "Follow up", placeholders);
          const aiBody = renderPlaceholders(aiEmail.body || "", placeholders);

          if (!emailsAuto) {
            try {
              await base44.asServiceRole.entities.PendingMessage.create({
                channel: "email",
                status: "pending",
                to: contact?.email || "",
                subject: aiSubject,
                body: aiBody,
                contact_id: contact.id,
                contact_name: contact.name,
                automation_id: enrollment.automation_id || null,
                automation_name: enrollment.automation_name || null,
                enrollment_id: enrollment.id,
                step_index: idx,
                team_id: contact.team_id || null,
                owner_user_id: enrollment.user_id || null,
              });
              log.push({ step: idx, type: "ai", result: "email_held_for_review", timestamp: now.toISOString() });
            } catch (e) { log.push({ step: idx, type: "ai", result: "draft_create_failed", error: e.message, timestamp: now.toISOString() }); }
          } else {
            const sendRes = await sendEmail(base44, { subject: aiSubject, body: aiBody, attachments: [] }, contact, placeholders, enrollment.user_id, enrollment.id);
            log.push({ step: idx, type: "ai", result: sendRes.success ? "email_sent" : "email_failed", timestamp: now.toISOString(), error: sendRes.error });
            if (!sendRes.success) {
              return await finalize(base44, enrollment, {
                status: "failed", stop_reason: "ai_email_failed", current_step_index: idx,
                last_step_at: now.toISOString(), completed_at: now.toISOString(), next_step_at: null, log,
              });
            }
            await logContact(base44, contact.id, "automation", `AI-generated email sent: ${aiSubject}`);
            enrollment = {
              ...enrollment,
              last_sent_at: now.toISOString(),
              last_message_id: sendRes.messageId || "",
              last_thread_id: sendRes.threadId || "",
            };
          }
        }
      } catch (e) {
        log.push({ step: idx, type: "ai", result: "error", error: e.message, timestamp: now.toISOString() });
      }
      idx++; continue;
    }

    if (step.type === "calendar_event") {
      try {
        const offsetHours = Number(step.calendar_offset_hours) || 24;
        const eventDate = new Date(now.getTime() + offsetHours * 3600000);
        const dateStr = eventDate.toISOString().split("T")[0];
        const timeStr = eventDate.toTimeString().slice(0, 5);
        if (step.calendar_type === "Task" || step.calendar_type === "Reminder") {
          await base44.asServiceRole.entities.TodoItem.create({
            title: step.calendar_title || `Follow up: ${contact.name}`,
            contact_id: contact.id, contact_name: contact.name,
            status: "open", priority: "medium", due_date: eventDate.toISOString(),
            team_id: contact.team_id || null, notes: step.calendar_note || `Created by workflow: ${enrollment.automation_name}`,
          });
        } else {
          await base44.asServiceRole.entities.CalendarEvent.create({
            title: step.calendar_title || `Meeting: ${contact.name}`,
            type: step.calendar_type || "Meeting", date: dateStr, time: timeStr,
            duration_minutes: step.calendar_duration || 30,
            contact_id: contact.id, status: "scheduled",
            description: step.calendar_note || `Created by workflow: ${enrollment.automation_name}`,
            team_id: contact.team_id || null, priority: "medium",
          });
        }
        await logContact(base44, contact.id, "calendar", `Workflow created ${step.calendar_type || "event"}: ${step.calendar_title || contact.name}`);
        log.push({ step: idx, type: "calendar_event", result: "created", timestamp: now.toISOString() });
      } catch (e) { log.push({ step: idx, type: "calendar_event", result: "error", error: e.message, timestamp: now.toISOString() }); }
      idx++; continue;
    }

    if (step.type === "task") {
      try {
        const dueHours = Number(step.task_due_hours) || 24;
        await base44.asServiceRole.entities.TodoItem.create({
          title: step.task_title || `Follow up: ${contact.name}`,
          contact_id: contact.id, contact_name: contact.name,
          status: "open", priority: step.task_priority || "medium",
          due_date: new Date(now.getTime() + dueHours * 3600000).toISOString(),
          team_id: contact.team_id || null, notes: step.task_note || `Created by workflow: ${enrollment.automation_name}`,
        });
        await logContact(base44, contact.id, "task", `Workflow created task: ${step.task_title || contact.name}`);
        log.push({ step: idx, type: "task", result: "created", timestamp: now.toISOString() });
      } catch (e) { log.push({ step: idx, type: "task", result: "error", error: e.message, timestamp: now.toISOString() }); }
      idx++; continue;
    }

    if (step.type === "ai_reply") {
      await handleAIReplyAndRank(base44, contact, enrollment, step, placeholders, log, idx, autoSend);
      idx++; continue;
    }

    idx++;
  }

  await notifyTerminal(base44, enrollment, contact, "complete");
  return await finalize(base44, enrollment, {
    status: "completed", current_step_index: idx,
    last_step_at: now.toISOString(), completed_at: now.toISOString(), next_step_at: null,
    last_sent_at: enrollment.last_sent_at, last_message_id: enrollment.last_message_id, last_thread_id: enrollment.last_thread_id, log,
  });
}