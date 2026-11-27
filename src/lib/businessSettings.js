export const DEFAULT_BUSINESS_SETTINGS = {
  business_name: "",
  business_type: "Sales",
  industry: "",
  default_search_city: "Springfield",
  default_search_state: "",
  // Home base for meeting mileage tracking (home → meeting location).
  home_address: "",
  // What happens when a user clicks a phone number anywhere in Commune.town:
  // "standard" (tel:), "google_voice" (GV web), or "whatsapp" (wa.me).
  default_call_action: "standard",
};

const STORAGE_KEY = "business_settings";

export function getBusinessSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    return { ...DEFAULT_BUSINESS_SETTINGS, ...stored };
  } catch {
    return DEFAULT_BUSINESS_SETTINGS;
  }
}

export function saveBusinessSettings(settings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}

export function getGoogleSearchUrl(contact) {
  const settings = getBusinessSettings();
  const searchLocation = contact.city || settings.default_search_city;
  const companyName = contact.company || contact.name;
  const googleQuery = encodeURIComponent(`${companyName} ${searchLocation}`);
  return `https://www.google.com/search?q=${googleQuery}`;
}

/**
 * Opens a Google search in a single dedicated, reusable browser window so
 * repeated searches reuse the same window (overwriting the previous search)
 * instead of stacking new tabs or replacing the call-list tab.
 */
export function openGoogleSearch(contact) {
  const url = getGoogleSearchUrl(contact);
  window.open(url, "saleshq_google_search");
}

/**
 * Builds a Google Voice WEB url to initiate a call in the Google Voice web app.
 * Google Voice is a DISTINCT calling provider from Standard Phone (tel:).
 * Opens in a new tab so the GV web app stays signed in and receives the number.
 */
export function getGoogleVoiceCallUrl(phone) {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, "");
  let formatted = cleaned;
  if (!formatted.startsWith("+")) {
    if (formatted.length === 10) formatted = `1${formatted}`;
    formatted = `+${formatted}`;
  }
  return `https://voice.google.com/u/0/calls?a=nc,${encodeURIComponent(formatted)}`;
}

/** User's preferred calling method: "standard" (tel:) or "google_voice" (GV web). */
export function getPreferredCallingMethod() {
  return localStorage.getItem("saleshq_preferred_calling") || "standard";
}
export function setPreferredCallingMethod(method) {
  localStorage.setItem("saleshq_preferred_calling", method);
}

/** Default action when clicking a phone number: standard | google_voice | whatsapp. */
export function getDefaultCallAction() {
  return getBusinessSettings().default_call_action || "standard";
}
export function setDefaultCallAction(action) {
  const s = getBusinessSettings();
  saveBusinessSettings({ ...s, default_call_action: action });
}