import { base44 } from "@/api/base44Client";
import { getGoogleSearchUrl } from "@/lib/businessSettings";

// Cross-device sync — same login on two devices (tablet + desktop/phone).
// When you start a call on one device, the OTHER synced device pops the
// business's Google search, so the info is in front of you wherever you're
// looking. Devices identify themselves with a per-browser id so the device
// that performed the action doesn't react to its own command.

export function getDeviceId() {
  try {
    let id = localStorage.getItem("commune_device_id");
    if (!id) {
      id = "dev_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("commune_device_id", id);
    }
    return id;
  } catch {
    return "dev_unknown";
  }
}

/**
 * Announce that a call was just placed to this contact. Creates a DeviceCommand
 * record; every other synced device (same login) receives it live and opens
 * the Google search for the business. Fire-and-forget — never blocks the call.
 */
export async function notifyCallStarted(contact) {
  if (!contact?.id) return;
  const search_url = getGoogleSearchUrl(contact);
  if (!search_url) return;
  try {
    await base44.entities.DeviceCommand.create({
      command: "call_started",
      contact_id: contact.id,
      contact_name: contact.name || "",
      search_url,
      origin_device_id: getDeviceId(),
    });
  } catch { /* never block a call on sync */ }
}