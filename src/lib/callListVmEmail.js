import { base44 } from "@/api/base44Client";
import { buildPlaceholders } from "@/lib/mergeTags";
import { runCallVoicemailAutomations } from "@/lib/triggerAutomations";
import { explainAction } from "@/lib/tutorialMode";

// Left VM pressed (contact card or call session outcome): enroll the contact in
// every active workflow triggered by "Left Voicemail". Only when no such
// workflow exists does the single "Call List: VM" email go out instead, so the
// contact never gets both.
export async function handleVoicemailFollowUp(contact) {
  if (!contact?.id) return { enrolled: 0 };
  const r = await runCallVoicemailAutomations(contact.id);
  if ((r.fired || 0) > 0) {
    const enrolled = (r.results || []).filter(x => x.status !== "skipped").map(x => x.name).filter(Boolean);
    explainVoicemail(contact, `${contact.name} was enrolled in: ${enrolled.join(", ") || "your voicemail workflow"}.`, "You have a workflow that starts whenever a voicemail is left.");
    return { enrolled: r.fired, names: enrolled };
  }
  const email = await sendVMEmail(contact);
  explainVoicemail(contact,
    email.sent ? `The "${VM_TEMPLATE_NAME}" email was sent to ${contact.name}.` : `The voicemail was logged on ${contact.name}'s card. No email went out${email.reason === "no_email" ? " (no email address on file)" : ""}.`,
    "No voicemail workflow is turned on, so the app falls back to the single VM email template.");
  return { enrolled: 0, emailSent: email.sent, templateName: email.templateName };
}

function explainVoicemail(contact, what, why) {
  explainAction({
    id: "left_vm", title: "Left VM — here's what happened", what, why,
    trigger: "call_voicemail", createName: "Left Voicemail Follow-Up", createLabel: "Create a voicemail email workflow",
    where: "Workflows → trigger 'Left Voicemail'", wherePath: "/automations",
  });
}

// Auto-send the "Call List: VM" email template whenever a voicemail is left
// during a call session. Skips when the contact has no email or the same
// email was already sent recently (prevents duplicate sends on re-dials).

export const VM_TEMPLATE_NAME = "Call List: VM";
const DEDUP_MS = 10 * 60 * 1000;

export async function sendVMEmail(contact) {
  if (!contact?.id) return { sent: false, reason: "no_contact" };
  if (!contact?.email) return { sent: false, reason: "no_email" };

  // Dedupe: don't re-send within 10 minutes (dialer re-dials / double presses)
  const recent = (contact.activity_log || []).some(e => {
    if (e.removed || !e.timestamp || e.type !== "email") return false;
    if (!(e.note || "").includes(VM_TEMPLATE_NAME)) return false;
    return (Date.now() - new Date(e.timestamp).getTime()) < DEDUP_MS;
  });
  if (recent) return { sent: false, reason: "already_sent" };

  try {
    const tpls = await base44.entities.EmailTemplate.filter({ name: VM_TEMPLATE_NAME });
    const tpl = (tpls || [])[0];
    if (!tpl) return { sent: false, reason: "no_template" };

    const me = await base44.auth.me().catch(() => null);
    const res = await base44.functions.invoke("sendGmail", {
      to: contact.email,
      subject: tpl.subject || VM_TEMPLATE_NAME,
      html: tpl.body || "<p></p>",
      attachments: tpl.attachments || [],
      placeholders: buildPlaceholders(contact, me),
      templateId: tpl.id,
    });
    if (!res.data?.success) return { sent: false, reason: res.data?.error || "send_failed" };

    // Track on the contact record so the activity feed + email count stay accurate
    const fresh = await base44.entities.Contact.get(contact.id).catch(() => null);
    if (fresh) {
      const now = new Date().toISOString();
      const log = [...(fresh.activity_log || []), { type: "email", timestamp: now, note: `Email sent: ${VM_TEMPLATE_NAME}` }];
      await base44.entities.Contact.update(contact.id, { activity_log: log, emails_count: (fresh.emails_count || 0) + 1, last_activity: now });
    }
    return { sent: true, templateName: tpl.name };
  } catch (e) {
    console.error("VM auto-email error:", e);
    return { sent: false, reason: e?.message || "error" };
  }
}