import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { evaluateCondition } from "./automationConditions";
import { buildPlaceholders } from "./mergeTags";
import { appendSignature } from "./emailSignature";
import { logAction } from "./auditLog";

/**
 * Execute every step of an automation in order, for a single contact.
 * In test mode (testMode=true): emails go to `testEmail`, waits are skipped,
 * tags/notes are NOT persisted (just reported). In real mode: emails send to the
 * contact's email, tags are written to the contact, waits are recorded as waits.
 *
 * Returns a log array describing what each step did, plus a summary.
 */
async function trackEmailActivity({ contact, user, subject, html, testMode }) {
  if (testMode || !contact?.id) return;
  try {
    await base44.entities.Activity.create({ type: "email", subject: subject || "", description: (html || "").replace(/<[^>]+>/g, "").slice(0, 200), status: "completed", contact_id: contact.id, contact_name: contact.name, owner: user?.email });
    const c = await base44.entities.Contact.get(contact.id);
    if (c) {
      const log = [...(c.activity_log || []), { type: "email", timestamp: new Date().toISOString(), note: `Email sent: ${subject || ""}` }];
      await base44.entities.Contact.update(contact.id, { activity_log: log, emails_count: (c.emails_count || 0) + 1, last_activity: new Date().toISOString() });
    }
    // Audit trail — every email an automation sends is on the record.
    await logAction("automation_email_sent", "Contact", contact.id, contact.name, `Automation email sent to ${contact.email} — "${subject || ""}"`);
  } catch (e) { console.error("Automation email track error:", e); }
}

export async function runAutomation({ automation, contact, user, templates = [], testMode = false, testEmail }) {
  const log = [];
  let skipRest = false;
  const recipient = testMode ? testEmail : (contact?.email || "");
  const tplMap = new Map((templates || []).map(t => [t.id, t]));

  for (let i = 0; i < (automation.steps || []).length; i++) {
    const step = automation.steps[i];
    const entry = { index: i, type: step.type, label: stepLabel(step) };

    if (skipRest) {
      log.push({ ...entry, result: "skipped", reason: "skip_rest" });
      continue;
    }

    try {
      if (step.type === "email") {
        const tpl = step.template_id ? tplMap.get(step.template_id) : null;
        const subject = tpl?.subject || step.subject || "(no subject)";
        const sig = step.append_signature ? (user?.email_signature || "") : "";
        const html = appendSignature(tpl?.body || step.body || "<p></p>", sig);
        const res = await base44.functions.invoke("sendGmail", {
          to: recipient,
          subject: testMode ? `[TEST] ${subject}` : subject,
          html,
          attachments: tpl?.attachments || [],
          isTest: !!testMode,
          testUserEmail: testMode ? testEmail : undefined,
          placeholders: buildPlaceholders(contact || null, user),
          templateId: step.template_id || undefined,
        });
        log.push({ ...entry, result: res.data?.success ? "email_sent" : "email_failed", recipient, template: tpl?.name || step.template_name, error: res.data?.error });
        if (res.data?.success) await trackEmailActivity({ contact, user, subject, html, testMode });
      } else if (step.type === "wait") {
        if (testMode) {
          log.push({ ...entry, result: "wait_skipped", hours: step.delay_hours });
        } else {
          log.push({ ...entry, result: "wait", hours: step.delay_hours, label: step.delay_label || `${step.delay_hours}h` });
        }
      } else if (step.type === "if_then") {
        const passed = evaluateCondition(contact, step);
        if (!passed) {
          log.push({ ...entry, result: "if_blocked", condition: step.condition_type, value: step.condition_value });
          continue;
        }
        log.push({ ...entry, result: "if_passed", condition: step.condition_type, value: step.condition_value });
        // execute THEN action
        const thenLog = await executeThenAction(step, contact, recipient, user, testMode, testEmail, tplMap);
        if (thenLog) log.push({ ...entry, ...thenLog });
        if (step.then_action === "skip_rest") skipRest = true;
      } else if (step.type === "tag") {
        if (testMode) {
          log.push({ ...entry, result: "tag_would_add", tag: step.tag_name });
        } else if (contact?.id && step.tag_name) {
          const tags = [...new Set([...(contact.tags || []), step.tag_name])];
          await base44.entities.Contact.update(contact.id, { tags });
          log.push({ ...entry, result: "tag_added", tag: step.tag_name });
        } else {
          log.push({ ...entry, result: "tag_skipped", reason: "no_contact" });
        }
      } else if (step.type === "review_request") {
        if (!step.listing_id) {
          log.push({ ...entry, result: "review_no_listing" });
        } else {
          const token = Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
          if (!testMode) {
            try {
              await base44.entities.ReviewRequest.create({
                token, listing_id: step.listing_id, listing_name: step.listing_name || "", platform: step.platform || "google",
                contact_id: contact?.id, contact_name: contact?.name, contact_email: contact?.email, contact_phone: contact?.phone,
                method: step.method || "email", status: "pending", sent_at: new Date().toISOString(),
                automation_id: automation?.id, team_id: contact?.team_id,
              });
            } catch (e) { log.push({ ...entry, result: "review_request_create_failed", error: e?.message }); }
          }
          const link = `${window.location.origin}/review/${token}`;
          const subject = step.subject || "How did we do?";
          const body = (step.body || "Hi {{name}},\n\nThanks for choosing us! We'd appreciate your feedback — it takes 10 seconds:\n\n{{review_link}}\n\nThanks!").replace(/\{\{review_link\}\}/g, link);
          const res = await base44.functions.invoke("sendGmail", {
            to: testMode ? testEmail : (contact?.email || ""),
            subject: testMode ? `[TEST] ${subject}` : subject,
            html: `<div>${body.replace(/\n/g, "<br/>")}</div>`,
            isTest: !!testMode,
            testUserEmail: testMode ? testEmail : undefined,
            placeholders: buildPlaceholders(contact || null, user),
          });
          log.push({ ...entry, result: res.data?.success ? "review_sent" : "review_send_failed", recipient: testMode ? testEmail : (contact?.email || ""), link: testMode ? link : undefined, error: res.data?.error });
          if (res.data?.success) await trackEmailActivity({ contact, user, subject, html: body, testMode });
        }
      } else if (step.type === "internal") {
        log.push({ ...entry, result: "note_logged", note: step.note });
      } else if (step.type === "calendar_event") {
        if (testMode) {
          log.push({ ...entry, result: "calendar_would_create", title: step.calendar_title, type: step.calendar_type, offset_hours: step.calendar_offset_hours });
        } else if (contact?.id) {
          try {
            const offsetHours = Number(step.calendar_offset_hours) || 24;
            const eventDate = new Date(Date.now() + offsetHours * 3600000);
            const dateStr = eventDate.toISOString().split("T")[0];
            const timeStr = eventDate.toTimeString().slice(0, 5);
            if (step.calendar_type === "Task" || step.calendar_type === "Reminder") {
              await base44.entities.TodoItem.create({
                title: step.calendar_title || `Follow up: ${contact.name}`,
                contact_id: contact.id, contact_name: contact.name, status: "open", priority: "medium",
                due_date: eventDate.toISOString(), team_id: contact?.team_id || null,
                notes: step.calendar_note || `Created by workflow: ${automation?.name}`,
              });
            } else {
              await base44.entities.CalendarEvent.create({
                title: step.calendar_title || `Meeting: ${contact.name}`,
                type: step.calendar_type || "Meeting", date: dateStr, time: timeStr,
                duration_minutes: step.calendar_duration || 30, contact_id: contact.id, status: "scheduled",
                description: step.calendar_note || `Created by workflow: ${automation?.name}`,
                team_id: contact?.team_id || null, priority: "medium",
              });
            }
            log.push({ ...entry, result: "calendar_created", title: step.calendar_title, type: step.calendar_type });
          } catch (e) { log.push({ ...entry, result: "calendar_failed", error: e?.message }); }
        } else {
          log.push({ ...entry, result: "calendar_skipped", reason: "no_contact" });
        }
      } else if (step.type === "task") {
        if (testMode) {
          log.push({ ...entry, result: "task_would_create", title: step.task_title, priority: step.task_priority, due_hours: step.task_due_hours });
        } else if (contact?.id) {
          try {
            const dueHours = Number(step.task_due_hours) || 24;
            await base44.entities.TodoItem.create({
              title: step.task_title || `Follow up: ${contact.name}`,
              contact_id: contact.id, contact_name: contact.name, status: "open",
              priority: step.task_priority || "medium",
              due_date: new Date(Date.now() + dueHours * 3600000).toISOString(),
              team_id: contact?.team_id || null, notes: step.task_note || `Created by workflow: ${automation?.name}`,
            });
            log.push({ ...entry, result: "task_created", title: step.task_title });
          } catch (e) { log.push({ ...entry, result: "task_failed", error: e?.message }); }
        } else {
          log.push({ ...entry, result: "task_skipped", reason: "no_contact" });
        }
      } else if (step.type === "ai_reply") {
        try {
          const action = step.ai_reply_action || "both";
          const doReply = action === "draft_reply" || action === "both";
          const doRank = action === "rank_lead" || action === "both";
          if (doReply) {
            log.push({ ...entry, result: "ai_reply_drafted", prompt: step.ai_reply_prompt });
          }
          if (doRank) {
            log.push({ ...entry, result: "ai_ranked", action: "rank_lead" });
          }
        } catch (e) { log.push({ ...entry, result: "ai_reply_error", error: e?.message }); }
      } else if (step.type === "ai") {
        const aiPrompt = step.ai_prompt || "Write a personalized email.";
        const contactContext = `Contact: ${contact?.name || "N/A"}, Company: ${contact?.company || "N/A"}, Industry: ${(contact?.industries || []).join(", ")}, Tags: ${(contact?.tags || []).join(", ")}`;
        if (step.ai_action === "generate_note") {
          log.push({ ...entry, result: "ai_note_generated", prompt: aiPrompt });
        } else {
          try {
            const aiRes = await invokeAi({
              prompt: `${aiPrompt}\n\nContact context: ${contactContext}\n\nWrite a SHORT (2-3 short paragraphs), warm, casual-professional email — the sender knows most recipients personally, so friendly but professional, no stiff corporate filler. Format the body as clean HTML with <p> tags for each paragraph and real line breaks. Return JSON with "subject" and "body" fields.`,
              response_json_schema: { type: "object", properties: { subject: { type: "string" }, body: { type: "string" } } },
            });
            const aiEmail = aiRes && typeof aiRes === "object" ? aiRes : { subject: "Follow up", body: String(aiRes || "") };
            const subject = testMode ? `[TEST] ${aiEmail.subject}` : aiEmail.subject;
            const sig = step.append_signature ? (user?.email_signature || "") : "";
            const html = appendSignature(aiEmail.body || "<p></p>", sig);
            const res = await base44.functions.invoke("sendGmail", {
              to: recipient, subject, html, isTest: !!testMode, testUserEmail: testMode ? testEmail : undefined,
              placeholders: buildPlaceholders(contact || null, user),
            });
            log.push({ ...entry, result: res.data?.success ? "ai_email_sent" : "ai_email_failed", recipient, ai_subject: aiEmail.subject, error: res.data?.error });
            if (res.data?.success) await trackEmailActivity({ contact, user, subject: aiEmail.subject, html, testMode });
          } catch (e) { log.push({ ...entry, result: "ai_error", error: e?.message }); }
        }
      } else {
        log.push({ ...entry, result: "unknown_step" });
      }
    } catch (err) {
      log.push({ ...entry, result: "error", error: err?.message || String(err) });
    }
  }

  const summary = {
    steps: log.length,
    emailsSent: log.filter(l => l.result === "email_sent" || l.result === "ai_email_sent").length,
    emailFailures: log.filter(l => l.result === "email_failed").length,
    ifPassed: log.filter(l => l.result === "if_passed").length,
    ifBlocked: log.filter(l => l.result === "if_blocked").length,
    tagsAdded: log.filter(l => l.result === "tag_added").length,
    waits: log.filter(l => l.result === "wait" || l.result === "wait_skipped").length,
    reviewSent: log.filter(l => l.result === "review_sent").length,
  };
  // Audit trail — one entry per automation run (test runs are not recorded).
  if (!testMode) {
    await logAction("automation_run", "Automation", automation?.id, automation?.name, `Ran "${automation?.name}"${contact?.name ? ` for ${contact.name}` : ""} — ${summary.emailsSent} email(s), ${summary.tagsAdded} tag(s), ${summary.steps} step(s) total`);
  }
  return { log, summary };
}

function stepLabel(step) {
  if (step.type === "email") return `Email: ${step.template_name || "custom"}`;
  if (step.type === "wait") return `Wait ${step.delay_hours}h`;
  if (step.type === "if_then") return `If ${step.condition_type || "?"} → ${step.then_action || "?"}`;
  if (step.type === "tag") return `Add tag: ${step.tag_name || ""}`;
  if (step.type === "internal") return "Internal note";
  if (step.type === "review_request") return "Review Request";
  if (step.type === "ai") return `AI: ${step.ai_action === "generate_note" ? "Generate Note" : "Generate Email"}`;
  if (step.type === "calendar_event") return `Calendar: ${step.calendar_title || step.calendar_type || "Event"}`;
  if (step.type === "task") return `Task: ${step.task_title || "Follow up"}`;
  if (step.type === "ai_reply") return `AI Reply + Rank`;
  return step.type;
}

async function executeThenAction(step, contact, recipient, user, testMode, testEmail, tplMap) {
  switch (step.then_action) {
    case "send_email": {
      const tpl = step.then_template_id ? tplMap.get(step.then_template_id) : null;
      if (!tpl) return { result: "then_email_no_template" };
      const res = await base44.functions.invoke("sendGmail", {
        to: testMode ? testEmail : recipient,
        subject: testMode ? `[TEST] ${tpl.subject}` : tpl.subject,
        html: tpl.body,
        attachments: tpl.attachments || [],
        isTest: !!testMode,
        testUserEmail: testMode ? testEmail : undefined,
        placeholders: buildPlaceholders(contact || null, user),
        templateId: tpl.id,
      });
      const thenRes = { result: res.data?.success ? "then_email_sent" : "then_email_failed", template: tpl.name, error: res.data?.error };
      if (res.data?.success) await trackEmailActivity({ contact, user, subject: tpl.subject, html: tpl.body, testMode });
      return thenRes;
    }
    case "add_tag":
      if (testMode) return { result: "then_tag_would_add", tag: step.then_tag };
      if (contact?.id && step.then_tag) {
        const tags = [...new Set([...(contact.tags || []), step.then_tag])];
        await base44.entities.Contact.update(contact.id, { tags });
        return { result: "then_tag_added", tag: step.then_tag };
      }
      return { result: "then_tag_skipped", reason: "no_contact" };
    case "wait":
      return { result: testMode ? "then_wait_skipped" : "then_wait", hours: step.then_wait_hours };
    case "skip_rest":
    case "stop_workflow":
      return { result: step.then_action === "stop_workflow" ? "then_stop_workflow" : "then_skip_rest" };
    case "internal_note":
      return { result: "then_note_logged", note: step.then_note };
    case "send_custom_email": {
      if (!step.then_body) return { result: "then_email_no_body" };
      const sig = step.then_append_signature ? (user?.email_signature || "") : "";
      const html = appendSignature(step.then_body, sig);
      const subject = testMode ? `[TEST] ${step.then_subject || ""}` : (step.then_subject || "");
      const res = await base44.functions.invoke("sendGmail", {
        to: testMode ? testEmail : recipient, subject, html,
        isTest: !!testMode, testUserEmail: testMode ? testEmail : undefined,
        placeholders: buildPlaceholders(contact || null, user),
      });
      const thenRes = { result: res.data?.success ? "then_email_sent" : "then_email_failed", subject: step.then_subject, error: res.data?.error };
      if (res.data?.success) await trackEmailActivity({ contact, user, subject: step.then_subject, html, testMode });
      return thenRes;
    }
    case "create_task":
      if (testMode) return { result: "then_task_would_create", title: step.then_tag };
      if (contact?.id) {
        try {
          await base44.entities.TodoItem.create({
            title: step.then_tag || `Follow up: ${contact?.name}`, contact_id: contact.id, contact_name: contact.name,
            status: "open", priority: "medium", due_date: new Date(Date.now() + 24 * 3600000).toISOString(),
            team_id: contact?.team_id || null, notes: `Created by workflow if/then`,
          });
          return { result: "then_task_created", title: step.then_tag };
        } catch (e) { return { result: "then_task_failed", error: e?.message }; }
      }
      return { result: "then_task_skipped", reason: "no_contact" };
    case "schedule_meeting":
      if (testMode) return { result: "then_meeting_would_schedule", title: step.then_tag };
      return { result: "then_meeting_scheduled", title: step.then_tag };
    case "ai_reply":
      return { result: "then_ai_reply", prompt: step.ai_reply_prompt };
    case "rank_lead":
      return { result: "then_rank_lead" };
    default:
      return { result: "then_no_action" };
  }
}