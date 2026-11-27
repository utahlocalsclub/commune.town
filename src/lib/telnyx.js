import { base44 } from "@/api/base44Client";

// Frontend helper for calling the telnyx-api backend function.
// Each method maps to an `action` in the backend function.

export async function testTelnyxConnection() {
  const res = await base44.functions.invoke("telnyx-api", { action: "test_connection" });
  return res.data;
}

export async function listTelnyxNumbers() {
  const res = await base44.functions.invoke("telnyx-api", { action: "list_numbers" });
  return res.data;
}

export async function sendTelnyxSMS(to, text, from) {
  const res = await base44.functions.invoke("telnyx-api", { action: "send_sms", to, text, from });
  return res.data;
}

export async function makeTelnyxCall(to, from) {
  const res = await base44.functions.invoke("telnyx-api", { action: "make_call", to, from });
  return res.data;
}

export async function getTelnyxRecording(recordingId) {
  const res = await base44.functions.invoke("telnyx-api", { action: "get_recording", recordingId });
  return res.data;
}

// Construct the webhook URL for the user to paste into their Telnyx dashboard.
// Must point at the PUBLISHED app — window.location.origin is the builder/preview
// host here, which would have you paste a sandbox URL into Telnyx.
const PUBLISHED_APP_URL = "https://app.example.com";

export function getTelnyxWebhookUrl(token) {
  return token ? `${PUBLISHED_APP_URL}/functions/telnyx-webhook?token=${token}` : `${PUBLISHED_APP_URL}/functions/telnyx-webhook`;
}

// Generate a random webhook token for verification
export function generateWebhookToken() {
  return Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
}