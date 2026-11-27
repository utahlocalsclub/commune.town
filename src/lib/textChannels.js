// Helpers for per-user texting. Real SMS from a personal carrier number isn't
// possible through a web app (no API), so sending opens a pre-filled deep link
// in the user's chosen app — their own number does the actual sending. Each
// send is logged as an Activity (type: "text") linked to the contact.

export const CHANNEL_LABELS = {
  carrier: "Carrier SMS",
  whatsapp: "WhatsApp",
  google_voice: "Google Voice",
};

export const CHANNEL_HINTS = {
  carrier: "Opens your phone's messages app with the number + message pre-filled.",
  whatsapp: "Opens WhatsApp with the number + message pre-filled.",
  google_voice: "Opens Google Voice with the contact's number ready to text.",
};

export function digitsOnly(phone) {
  return String(phone || "").replace(/[^\d]/g, "");
}

export function normalizePhone(phone) {
  const cleaned = String(phone || "").replace(/[^\d+]/g, "");
  let f = cleaned;
  if (!f.startsWith("+")) {
    if (f.length === 10) f = "1" + f;
    f = "+" + f;
  }
  return f;
}

export function getCarrierSmsUrl(phone, body) {
  const d = digitsOnly(phone);
  if (!d) return null;
  const base = `sms:+${d}`;
  return body ? `${base}?body=${encodeURIComponent(body)}` : base;
}

export function getWhatsappUrl(phone, body) {
  const d = digitsOnly(phone);
  if (!d) return null;
  return body
    ? `https://wa.me/${d}?text=${encodeURIComponent(body)}`
    : `https://wa.me/${d}`;
}

export function getGoogleVoiceSmsUrl(phone) {
  const n = normalizePhone(phone);
  if (!n) return null;
  return `https://voice.google.com/u/0/messages?pn=${encodeURIComponent(n)}`;
}

export function getTextSendUrl(channel, phone, body) {
  if (!channel || !phone) return null;
  if (channel.provider === "whatsapp") return getWhatsappUrl(phone, body);
  if (channel.provider === "google_voice") return getGoogleVoiceSmsUrl(phone);
  return getCarrierSmsUrl(phone, body);
}