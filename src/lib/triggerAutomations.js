import { base44 } from "@/api/base44Client";

/**
 * Event-driven automation trigger layer.
 *
 * Instead of running workflow steps in-memory (the old runAutomation path, which
 * had no persistence and ignored waits), every event now routes through the
 * backend `triggerEventAutomations` function. That function finds active +
 * approved automations whose trigger matches the event, enrolls the contact
 * (creating a persisted WorkflowEnrollment with a step snapshot), and runs the
 * engine — sending immediate emails/tags, evaluating if/then gates, and
 * pausing at "wait" steps. The scheduled Process Nurture Queue workflow then
 * advances the timed touches + reply checks. So event triggers and scheduled
 * triggers share the exact same state model, logging, and reply detection.
 */
async function fireEvent(event, contactId, extra = {}) {
  if (!contactId) return { fired: 0 };
  try {
    const res = await base44.functions.invoke("triggerEventAutomations", {
      event,
      contact_id: contactId,
      ...extra,
    });
    const data = res?.data || res;
    return { fired: data?.matched || 0, results: data?.results || [], error: data?.error };
  } catch (e) {
    console.error("triggerEventAutomations error:", e);
    return { fired: 0, error: e?.message };
  }
}

/** Fire automations when a contact's pipeline (board) stage changes. */
export async function runStageChangeAutomations(contact, stage) {
  return fireEvent("pipeline_stage_change", contact?.id, { stage });
}

/** Fire automations when a new contact is created. */
export async function runNewContactAutomations(contactId) {
  return fireEvent("new_contact", contactId);
}

/** Fire automations when a lead form / Google Form is submitted. */
export async function runFormSubmittedAutomations(contactId) {
  return fireEvent("form_submitted", contactId);
}

/** Fire automations when a prospect opens a deck. */
export async function runDeckViewedAutomations(contactId) {
  return fireEvent("deck_viewed", contactId);
}

/** Fire automations when a prospect finishes a deck. */
export async function runDeckCompletedAutomations(contactId) {
  return fireEvent("deck_completed", contactId);
}

/** Fire automations when a lead is captured from a deck/form. */
export async function runLeadCapturedAutomations(contactId) {
  return fireEvent("lead_captured", contactId);
}

/** Fire automations when a user clicks "Run Workflow" on a contact card. */
export async function runManualTriggerAutomations(contactId) {
  return fireEvent("manual", contactId);
}

/** Fire automations when a meeting is marked as completed. */
export async function runMeetingCompletedAutomations(contactId) {
  return fireEvent("meeting_completed", contactId);
}

/** Fire automations when a task / to-do is marked as completed. */
export async function runTaskCompletedAutomations(contactId) {
  return fireEvent("task_completed", contactId);
}

/** Fire automations when a call session advances without speaking to the contact. */
export async function runCallNoAnswerAutomations(contactId) {
  return fireEvent("call_no_answer", contactId);
}

/** Fire automations when a call session advances after leaving a voicemail. */
export async function runCallVoicemailAutomations(contactId) {
  return fireEvent("call_voicemail", contactId);
}

/** Fire automations right after any call is made (big Next Call in a call session). */
export async function runCallMadeAutomations(contactId) {
  return fireEvent("call_made", contactId);
}

/** Fire automations when a call session advances after speaking to the contact. */
export async function runCallSpokeToAutomations(contactId) {
  return fireEvent("call_spoke_to", contactId);
}