// Centralized phone-number normalization and URI generation.
// One source of truth for tel:, Google Voice, and WhatsApp links.
// PHONE !== GOOGLE_VOICE !== WHATSAPP — each is a distinct channel.

import { getDefaultCallAction } from "@/lib/businessSettings";

export function normalizePhone(phone) {
  if (!phone) return "";
  let p = String(phone).trim();
  const hasPlus = p.startsWith("+");
  const digits = p.replace(/[^\d]/g, "");
  if (!digits) return "";
  if (hasPlus) return `+${digits}`;
  // No explicit country code: assume US for 10/11-digit numbers.
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return `+${digits}`;
}

export function isValidPhone(phone) {
  const n = normalizePhone(phone);
  if (!n) return false;
  const digits = n.replace(/[^\d]/g, "");
  return digits.length >= 7 && digits.length <= 15;
}

// Standard Phone — tel: URI. The OS decides which app handles it (Phone Link,
// Skype, FaceTime, etc.). Commune.town never assumes tel: == Google Voice.
export function telUrl(phone) {
  const n = normalizePhone(phone);
  return n ? `tel:${n}` : null;
}

// WhatsApp — wa.me expects digits only (no plus), with country code.
export function whatsappNumber(phone) {
  const n = normalizePhone(phone);
  return n ? n.replace(/[^\d]/g, "") : "";
}
export function whatsappUrl(phone) {
  const num = whatsappNumber(phone);
  return num ? `https://wa.me/${num}` : null;
}

// Google Voice — opens the GV web app with the number preloaded. A distinct
// calling provider, NOT a tel: link.
export function googleVoiceUrl(phone) {
  const n = normalizePhone(phone);
  return n ? `https://voice.google.com/u/0/calls?a=nc,${encodeURIComponent(n)}` : null;
}

export function formatDisplay(phone) {
  const n = normalizePhone(phone);
  if (!n) return phone || "";
  const digits = n.replace(/[^\d]/g, "");
  if (digits.length === 11 && digits.startsWith("1")) {
    return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7, 11)}`;
  }
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 10)}`;
  }
  return n;
}

// Launch helpers — centralize the gesture so every surface behaves identically.
// Standard Phone opens in a NEW tab so Commune.town never navigates away; the OS
// hands tel: to whatever calling app the user has configured.
export function launchTel(phone) {
  const url = telUrl(phone);
  if (!url) return false;
  // window.open launches the dialer in a separate browsing context so the
  // current page (call session) stays alive on Tesla/mobile browsers. If the
  // popup is blocked, copy the number to clipboard as a fallback.
  const w = window.open(url, "_blank", "noopener,noreferrer");
  if (!w) {
    const cleaned = (phone || "").replace(/[^\d+]/g, "");
    try { navigator.clipboard?.writeText(cleaned); } catch (e) {}
  }
  return true;
}

// Dispatch a "call" using the user's default action from Settings. Used by
// surfaces that show a bare phone number (e.g. associated-contact rows) where
// there's no split button — the number itself should honor the preference.
export function launchPreferredCall(phone) {
  const action = getDefaultCallAction();
  if (action === "whatsapp") return launchWhatsApp(phone);
  if (action === "google_voice") return launchGoogleVoice(phone);
  return launchTel(phone);
}

// Google Voice reuses a NAMED window so the GV tab stays signed in across
// clicks — the first click opens GV (sign in once), later clicks reuse that
// same logged-in tab instead of spawning a fresh login window each time.
export function launchGoogleVoice(phone) {
  const url = googleVoiceUrl(phone);
  if (!url) return false;
  window.open(url, "saleshq_googlevoice");
  return true;
}

export function launchWhatsApp(phone) {
  const url = whatsappUrl(phone);
  if (!url) return false;
  window.open(url, "_blank", "noopener,noreferrer");
  return true;
}