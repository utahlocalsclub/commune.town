// Communication-event logging for the CRM Activity system.
// Records what Commune.town can actually verify — never fabricates completion.
// channel: "phone" | "google_voice" | "whatsapp"
// action:  "clicked" | "opened" | "initiated"
import { base44 } from "@/api/base44Client";
import { isValidPhone } from "@/lib/phone";
import { buildCallMetadata, buildCallRecordUpdates } from "@/lib/callMetrics";
import { completeScheduledCalls } from "@/lib/scheduledCalls";

const CHANNEL_LABEL = {
  phone: "Standard Phone",
  google_voice: "Google Voice",
  whatsapp: "WhatsApp",
};

const CHANNEL_ACTIVITY_TYPE = {
  phone: "call",
  google_voice: "google_voice",
  whatsapp: "whatsapp",
};

// Log a communication event directly to the contact's activity_log (completed),
// increment call_count (deduped within REDIAL_DEDUP_MS), and update
// last_comm_method. No separate "planned" Activity entity is created — the
// user doesn't need to "complete" a call afterward. Re-dials within 3 minutes
// for the same contact count as ONE call (no count/history inflation); the
// activity_log still records the event so the timeline shows the re-dial.
export async function logCommunicationEvent({
  contact,
  channel,
  action,
  sourcePage,
  sourceEntity,
  sourceEntityId,
  note,
  timeOnCard,
}) {
  if (!contact) return null;
  const label = CHANNEL_LABEL[channel] || channel;
  const type = CHANNEL_ACTIVITY_TYPE[channel] || "call";
  const name = contact.name || "";
  const now = new Date();

  try {
    // Fetch the latest contact from DB so we have the real activity_log
    // (the passed-in contact may be stale React state).
    const latest = await base44.entities.Contact.get(contact.id).catch(() => null);
    if (!latest) return null;
    const activityLog = latest.activity_log || [];

    // Build a descriptive note that includes the communication channel and
    // how long the user was on the contact card before initiating the call.
    const timeStr = now.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
    const cardTimeStr = (typeof timeOnCard === "number" && timeOnCard > 0)
      ? ` · ${Math.floor(timeOnCard / 60)}m${timeOnCard % 60 > 0 ? " " + (timeOnCard % 60) + "s" : ""} on card`
      : "";
    const finalNote = note || `${label} call at ${timeStr}${cardTimeStr}`;

    const entry = {
      type,
      timestamp: now.toISOString(),
      note: finalNote,
      details: channel,
      source_page: sourcePage,
      time_on_card_seconds: (typeof timeOnCard === "number" && timeOnCard > 0) ? Math.round(timeOnCard) : undefined,
    };

    // Deduped call_count + call_history (3-min re-dial window).
    const meta = buildCallMetadata(latest, now);
    const callRecord = buildCallRecordUpdates(latest, {
      note: finalNote,
      outcome: channel === "phone" ? "standard_call" : channel,
      meta,
    });

    const update = {
      activity_log: [...activityLog, entry],
      last_comm_method: channel,
      last_activity: now.toISOString(),
      ...(callRecord.updates || {}),
    };

    await base44.entities.Contact.update(contact.id, update);

    // A real call was placed — anything scheduled as "call this person" is
    // done, without the user ticking a box. Count is returned so the caller
    // can offer the next-steps prompt (call back later / close it out).
    let scheduledCompleted = 0;
    if (channel !== "whatsapp") {
      scheduledCompleted = await completeScheduledCalls(latest.id).catch(() => 0);
    }

    return { ...entry, contact_id: contact.id, isRedial: callRecord.isRedial, scheduledCompleted };
  } catch (e) {
    console.error("logCommunicationEvent failed:", e);
    return null;
  }
}

export function canCall(contact) {
  return !!contact && !contact.do_not_call && isValidPhone(contact.phone);
}
export function canWhatsApp(contact) {
  return !!contact && !contact.do_not_whatsapp && isValidPhone(contact.phone);
}