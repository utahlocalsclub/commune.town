import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { waitUntil } from 'base44:runtime';
import { getUserConfig, twilioFetch, twilioPost, normalizePhone } from "../../shared/twilioHelpers.ts";
import { checkDailyLimit, incrementDailyUsage } from "../../shared/usageLimits.ts";

// Twilio API caller — handles outbound actions (send SMS, make calls, list
// numbers, test connection). Called from the frontend via:
//   base44.functions.invoke('twilio-api', { action: 'send_sms', to, text })

export default async function(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    // Each user has their OWN Twilio account — resolve theirs, never anyone else's.
    const config = await getUserConfig(base44, user.id);
    if (!config || !config.account_sid || !config.auth_token) {
      return Response.json({ error: 'Twilio not configured. Add your Account SID and Auth Token in Settings → Twilio.' }, { status: 400 });
    }

    const sid = config.account_sid;
    const token = config.auth_token;

    switch (action) {
      case 'test_connection': {
        try {
          const res = await twilioFetch('/IncomingPhoneNumbers.json?PageSize=50', sid, token);
          const numbers = (res?.incoming_phone_numbers || []).map((n: any) => ({
            number: n.phone_number,
            status: n.capabilities?.sms ? "active" : "inactive",
            label: n.friendly_name || n.phone_number,
          }));
          waitUntil(base44.asServiceRole.entities.TwilioConfig.update(config.id, {
            connection_status: "connected",
            last_tested_at: new Date().toISOString(),
            phone_numbers: numbers,
          }).catch(() => {}));
          return Response.json({ success: true, connected: true, numbers });
        } catch (e: any) {
          waitUntil(base44.asServiceRole.entities.TwilioConfig.update(config.id, { connection_status: "disconnected" }).catch(() => {}));
          return Response.json({ success: false, error: e.message }, { status: 400 });
        }
      }

      case 'list_numbers': {
        const res = await twilioFetch('/IncomingPhoneNumbers.json?PageSize=50', sid, token);
        const numbers = (res?.incoming_phone_numbers || []).map((n: any) => ({
          number: n.phone_number,
          status: n.capabilities?.sms ? "active" : "inactive",
          label: n.friendly_name || n.phone_number,
        }));
        return Response.json({ numbers });
      }

      case 'send_sms': {
        const { to, text, from } = body;
        if (!to || !text) return Response.json({ error: 'Missing "to" or "text"' }, { status: 400 });
        const fromNumber = from || (config.phone_numbers || [])[0]?.number;
        if (!fromNumber) return Response.json({ error: 'No from number configured. Buy a number in your Twilio console first.' }, { status: 400 });

        // Daily SMS cap — 100 texts per user per day (calls are unlimited).
        const chk = await checkDailyLimit(base44.asServiceRole, user.id, 'texts');
        if (!chk.ok) {
          return Response.json({
            error: `Daily text limit reached — ${chk.limit} texts per day, resets at midnight. Try again tomorrow.`,
            limit: chk.limit, used: chk.used,
          }, { status: 429 });
        }

        const res = await twilioPost('/Messages.json', sid, token, {
          From: normalizePhone(fromNumber),
          To: normalizePhone(to),
          Body: text,
        });

        // Log the outgoing SMS as an activity on the contact
        try {
          const contacts = await base44.asServiceRole.entities.Contact.filter({ phone: normalizePhone(to), created_by_id: user.id });
          const contact = contacts?.[0];
          if (contact) {
            await base44.asServiceRole.entities.Activity.create({
              type: "sms",
              subject: `SMS to ${contact.name}`,
              description: text,
              status: "completed",
              channel: "telnyx",
              comm_action: "initiated",
              delivery_status: "sent",
              contact_id: contact.id,
              contact_name: contact.name,
              team_id: contact.team_id || null,
            });
            await base44.asServiceRole.entities.Contact.update(contact.id, {
              texts_sent_count: (contact.texts_sent_count || 0) + 1,
              last_comm_method: "telnyx",
              last_activity: new Date().toISOString(),
            });
          }
        } catch (e) {}

        await incrementDailyUsage(base44.asServiceRole, user.id, 'texts');
        return Response.json({ success: true, messageId: res?.sid });
      }

      case 'make_call': {
        const { to, from, url } = body;
        if (!to) return Response.json({ error: 'Missing "to"' }, { status: 400 });
        const fromNumber = from || (config.phone_numbers || [])[0]?.number;
        if (!fromNumber) return Response.json({ error: 'No from number configured' }, { status: 400 });
        const voiceUrl = url || config.voice_url;
        if (!voiceUrl) return Response.json({ error: 'A Voice URL is required to place calls. Set one in Settings → Twilio.' }, { status: 400 });

        const res = await twilioPost('/Calls.json', sid, token, {
          From: normalizePhone(fromNumber),
          To: normalizePhone(to),
          Url: voiceUrl,
        });

        return Response.json({ success: true, callId: res?.sid });
      }

      default:
        return Response.json({ error: 'Unknown action: ' + action }, { status: 400 });
    }
  } catch (error) {
    console.error('twilio-api error:', error?.message || error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}