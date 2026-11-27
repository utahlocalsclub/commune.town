import { base44 } from "@/api/base44Client";

// Frontend helper for calling the twilio-api backend function.
// Each method maps to an `action` in the backend function.

export async function testTwilioConnection() {
  const res = await base44.functions.invoke("twilio-api", { action: "test_connection" });
  return res.data;
}

export async function listTwilioNumbers() {
  const res = await base44.functions.invoke("twilio-api", { action: "list_numbers" });
  return res.data;
}

export async function sendTwilioSMS(to, text, from) {
  const res = await base44.functions.invoke("twilio-api", { action: "send_sms", to, text, from });
  return res.data;
}

export async function makeTwilioCall(to, from, url) {
  const res = await base44.functions.invoke("twilio-api", { action: "make_call", to, from, url });
  return res.data;
}

// Construct the webhook URL for the user to paste into their Twilio console.
// Must point at the PUBLISHED app — window.location.origin is the builder/preview
// host here, which would have you paste a sandbox URL into Twilio.
const PUBLISHED_APP_URL = "https://app.example.com";

export function getTwilioWebhookUrl(token) {
  return token ? `${PUBLISHED_APP_URL}/functions/twilio-webhook?token=${token}` : `${PUBLISHED_APP_URL}/functions/twilio-webhook`;
}

// Generate a random webhook token for verification
export function generateWebhookToken() {
  return Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
}