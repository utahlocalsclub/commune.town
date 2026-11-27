// Lets any component open the Communication Hub to a specific tab, optionally
// filtered to a contact (email/text icons on contact cards).
export function openHubTab(tab, contactId = null, extra = {}) {
  window.dispatchEvent(
    new CustomEvent("open-hub", { detail: { tab, contactId, ...extra } })
  );
}