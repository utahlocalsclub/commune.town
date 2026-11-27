import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { waitUntil } from 'base44:runtime';
import { getConfigByToken, findOrCreateContact, logContactActivity, createFollowUpTodo } from "../../shared/telnyxHelpers.ts";

// Telnyx webhook handler — receives incoming SMS, calls, voicemails, and
// recording events from Telnyx. For each event, finds/creates the contact by
// phone number, creates an Activity, creates a follow-up TodoItem, and updates
// the contact's activity log + last_comm_method.
//
// The webhook URL includes a ?token= shared secret for verification:
//   https://[app-url]/api/functions/telnyx-webhook?token=[webhook_token]
// Configure this URL in Telnyx Dashboard → Webhooks.

export default async function(req: Request): Promise<Response> {
  try {
    const body = await req.json().catch(() => ({}));
    const eventType = body?.data?.event_type;
    const payload = body?.data?.payload;

    if (!eventType) {
      return Response.json({ error: 'Invalid webhook payload' }, { status: 400 });
    }

    const base44 = createClientFromRequest(req);

    // Resolve WHOSE Telnyx account this event belongs to from the ?token=
    // secret in the webhook URL — every user's webhook URL carries their own.
    const url = new URL(req.url);
    const token = url.searchParams.get('token');
    const config = await getConfigByToken(base44, token);

    if (!config) {
      return Response.json({ error: 'Telnyx not configured' }, { status: 404 });
    }

    // Update last_event_at (non-critical, fire-and-forget)
    waitUntil(base44.asServiceRole.entities.TelnyxConfig.update(config.id, { last_event_at: new Date().toISOString() }).catch(() => {}));

    switch (eventType) {
      case 'message.received':
        await handleSMSReceived(base44, payload, config);
        break;
      case 'call.hangup':
        await handleCallHangup(base44, payload, config);
        break;
      case 'call.recording.saved':
      case 'call.recording.completed':
        await handleRecordingSaved(base44, payload, config);
        break;
      case 'call.transcription.completed':
        await handleTranscription(base44, payload, config);
        break;
      case 'message.delivered':
      case 'message.sent':
        // Outgoing message confirmations — no action needed
        break;
      default:
        // Acknowledge unhandled event types
        break;
    }

    return Response.json({ received: true, event: eventType });
  } catch (error) {
    console.error('telnyx-webhook error:', error?.message || error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}

// Incoming SMS — create activity + high-priority follow-up todo
async function handleSMSReceived(base44: any, payload: any, config: any) {
  if (!config.sms_enabled) return;

  const from = payload?.from?.phone_number || payload?.from || "";
  const text = payload?.text || "";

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

// Call hangup — create activity; create todo if the call was missed
async function handleCallHangup(base44: any, payload: any, config: any) {
  const from = payload?.from || "";
  const duration = payload?.duration || 0;
  const hangupCause = payload?.hangup_cause || "";
  const direction = payload?.direction || "incoming";

  // Only log incoming calls (outgoing calls are initiated by the user)
  if (direction !== "incoming") return;

  const contact = await findOrCreateContact(base44, from, config?.created_by_id);
  const isMissed = duration === 0 || hangupCause === "timeout" || hangupCause === "cancel" || hangupCause === "no_answer";
  const callType = isMissed ? "Missed call" : "Incoming call";

  if (config.auto_create_activities) {
    try {
      await base44.asServiceRole.entities.Activity.create({
        type: "call",
        subject: `${callType} from ${contact?.name || from}`,
        description: isMissed
          ? `Missed call from ${from}.`
          : `Incoming call from ${from}. Duration: ${duration}s. Cause: ${hangupCause}.`,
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

  // Only create a follow-up todo for missed calls
  if (config.auto_create_todos && contact && isMissed) {
    await createFollowUpTodo(
      base44, contact,
      `Return missed call to ${contact.name}`,
      `Missed call from ${from} at ${new Date().toLocaleString()}. Call back or leave a voicemail.`,
      "high", 2
    );
  }

  if (contact) {
    await logContactActivity(base44, contact.id, "call_received", `${callType} from ${from}. Duration: ${duration}s.`);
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

// Recording saved — fetch recording, auto-transcribe, store as activity + media
async function handleRecordingSaved(base44: any, payload: any, config: any) {
  if (!config.recording_enabled) return;

  const recordingUrl = payload?.recording?.download_url || payload?.download_url || "";
  const from = payload?.from || "";

  if (!recordingUrl) return;

  const contact = await findOrCreateContact(base44, from, config?.created_by_id);
  let transcript = "";

  // Auto-transcribe using Whisper if enabled
  if (config.transcription_enabled) {
    try {
      const aiRes = await base44.asServiceRole.integrations.Core.TranscribeAudio({ audio_url: recordingUrl });
      transcript = aiRes || "";
    } catch (e) {}
  }

  if (config.auto_create_activities) {
    try {
      await base44.asServiceRole.entities.Activity.create({
        type: "call",
        subject: `Call recording — ${contact?.name || from}`,
        description: transcript ? `Auto-transcribed via Telnyx:\n\n${transcript.slice(0, 3000)}` : `Recording URL: ${recordingUrl}`,
        status: "completed",
        channel: "telnyx",
        comm_action: "completed",
        contact_id: contact?.id,
        contact_name: contact?.name,
        team_id: contact?.team_id || null,
      });
    } catch (e) {}
  }

  // Add recording to contact's media files
  if (contact) {
    try {
      const c = await base44.asServiceRole.entities.Contact.get(contact.id);
      const media = [...(c.media_files || []), {
        url: recordingUrl,
        name: `Telnyx recording ${new Date().toLocaleString()}`,
        type: "audio",
        uploaded_at: new Date().toISOString(),
        tags: ["telnyx", "call recording"],
        comments: [],
      }];
      await base44.asServiceRole.entities.Contact.update(contact.id, { media_files: media });

      if (transcript) {
        await logContactActivity(base44, contact.id, "call_recording", `Call recording transcribed: ${transcript.slice(0, 200)}`);
      }
    } catch (e) {}
  }

  // Create a follow-up todo for reviewing the recording
  if (config.auto_create_todos && contact) {
    await createFollowUpTodo(
      base44, contact,
      `Review call recording — ${contact.name}`,
      `Call recording available${transcript ? " (auto-transcribed)" : ""}. Review and follow up.${transcript ? `\n\nTranscript excerpt: ${transcript.slice(0, 300)}` : ""}`,
      "medium", 8
    );
  }
}

// Transcription completed (if Telnyx provides its own transcription)
async function handleTranscription(base44: any, payload: any, config: any) {
  const from = payload?.from || "";
  const text = payload?.transcription?.text || payload?.text || "";
  const transcriptUrl = payload?.transcription?.url || payload?.url || "";

  if (!text && !transcriptUrl) return;

  const contact = await findOrCreateContact(base44, from, config?.created_by_id);

  if (contact) {
    await logContactActivity(base44, contact.id, "call_transcription", `Call transcription: ${text.slice(0, 500) || transcriptUrl}`);
  }
}