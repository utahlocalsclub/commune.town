import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { waitUntil } from 'base44:runtime';
import { getConfigByToken, findOrCreateContact, logContactActivity, createFollowUpTodo } from "../../shared/twilioHelpers.ts";

// Twilio webhook handler — receives incoming SMS and call-status events from
// Twilio. Twilio sends form-encoded POSTs (application/x-www-form-urlencoded),
// NOT JSON. For each event, finds/creates the contact by phone number, creates
// an Activity, creates a follow-up TodoItem, and updates the contact's
// activity log + last_comm_method.
//
// The webhook URL includes a ?token= shared secret for verification:
//   https://[app-url]/api/functions/twilio-webhook?token=[webhook_token]
// Configure this URL in Twilio Console → Phone Numbers → Manage → Active numbers → Messaging webhook.

export default async function(req: Request): Promise<Response> {
  try {
    // Twilio posts form-encoded data
    const form = await req.formData().catch(() => new FormData());
    const body: Record<string, string> = {};
    form.forEach((value: any, key: string) => { body[key] = String(value); });

    const base44 = createClientFromRequest(req);

    // Resolve WHOSE Twilio account this event belongs to from the ?token=
    // secret in the webhook URL — every user's webhook URL carries their own.
    const url = new URL(req.url);
    const token = url.searchParams.get('token');
    const config = await getConfigByToken(base44, token);

    if (!config) {
      return Response.json({ error: 'Twilio not configured' }, { status: 404 });
    }

    // Update last_event_at (non-critical, fire-and-forget)
    waitUntil(base44.asServiceRole.entities.TwilioConfig.update(config.id, { last_event_at: new Date().toISOString() }).catch(() => {}));

    const from = body.From || "";
    const to = body.To || "";
    const messageSid = body.MessageSid || body.CallSid || "";

    // Incoming SMS (MessageSid present + no CallSid)
    if (body.MessageSid && !body.CallSid) {
      await handleSMSReceived(base44, body, config);
    }
    // Call status event (CallSid present)
    else if (body.CallSid) {
      await handleCallStatus(base44, body, config);
    }

    // Twilio expects a 200 OK with any content (empty XML is fine)
    return new Response("<Response></Response>", { status: 200, headers: { "Content-Type": "text/xml" } });
  } catch (error) {
    console.error('twilio-webhook error:', error?.message || error);
    return new Response("<Response></Response>", { status: 500, headers: { "Content-Type": "text/xml" } });
  }
}

// Incoming SMS — create activity + high-priority follow-up todo
async function handleSMSReceived(base44: any, body: any, config: any) {
  if (!config.sms_enabled) return;

  const from = body.From || "";
  const text = body.Body || "";

  const contact = await findOrCreateContact(base44, from, config?.created_by_id);

  if (config.auto_create_activities) {
    try {
      await base44.asServiceRole.entities.Activity.create({
        type: "sms",
        subject: `SMS from ${contact?.name || from}`,
        description: text,
        status: "completed",
        channel: "telnyx",
        comm_action: "received",
        delivery_status: "sent",
        contact_id: contact?.id,
        contact_name: contact?.name,
        team_id: contact?.team_id || null,
      });
    } catch (e) {}
  }

  if (config.auto_create_todos && contact) {
    await createFollowUpTodo(
      base44, contact,
      `Reply to SMS from ${contact.name}`,
      `Incoming SMS: "${text.slice(0, 300)}"`,
      "high", 4
    );
  }

  if (contact) {
    await logContactActivity(base44, contact.id, "sms_received", `SMS received: ${text.slice(0, 200)}`);
    try {
      await base44.asServiceRole.entities.Contact.update(contact.id, {
        last_comm_method: "telnyx",
        last_activity: new Date().toISOString(),
      });
    } catch (e) {}
  }
}

// Call status — create activity; create todo if the call was missed
async function handleCallStatus(base44: any, body: any, config: any) {
  const from = body.From || "";
  const duration = Number(body.CallDuration || 0);
  const status = body.CallStatus || "";
  const direction = body.Direction || "inbound";

  // Only log inbound calls (outbound calls are initiated by the user)
  if (!direction.startsWith("inbound")) return;

  const contact = await findOrCreateContact(base44, from, config?.created_by_id);
  const isMissed = status === "no-answer" || status === "failed" || status === "busy" || (duration === 0 && status === "completed" === false);
  const callType = isMissed ? "Missed call" : "Incoming call";

  if (config.auto_create_activities) {
    try {
      await base44.asServiceRole.entities.Activity.create({
        type: "call",
        subject: `${callType} from ${contact?.name || from}`,
        description: isMissed
          ? `Missed call from ${from}.`
          : `Incoming call from ${from}. Duration: ${duration}s. Status: ${status}.`,
        status: "completed",
        channel: "telnyx",
        comm_action: "received",
        duration_minutes: Math.round(duration / 60) || 0,
        contact_id: contact?.id,
        contact_name: contact?.name,
        team_id: contact?.team_id || null,
      });
    } catch (e) {}
  }

  if (config.auto_create_todos && contact && isMissed) {
    await createFollowUpTodo(
      base44, contact,
      `Return missed call to ${contact.name}`,
      `Missed call from ${from} at ${new Date().toLocaleString()}. Call back or leave a voicemail.`,
      "high", 2
    );
  }

  if (contact) {
    await logContactActivity(base44, contact.id, "call_received", `${callType} from ${from}. Duration: ${duration}s. Status: ${status}.`);
    try {
      await base44.asServiceRole.entities.Contact.update(contact.id, {
        last_call_date: new Date().toISOString(),
        last_comm_method: "telnyx",
        last_activity: new Date().toISOString(),
        call_count: (contact.call_count || 0) + 1,
      });
    } catch (e) {}
  }
}