import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { getBusinessSettings, saveBusinessSettings } from "@/lib/businessSettings";

// Mileage tracking: the user's home address lives in business settings; driving
// miles are estimated by geocoding both addresses and applying a road factor.

export function getHomeAddress() {
  return getBusinessSettings().home_address || "";
}

export function saveHomeAddress(address) {
  const s = getBusinessSettings();
  saveBusinessSettings({ ...s, home_address: (address || "").trim() });
}

const GEO_CACHE_KEY = "addr_geocode_cache_v1";

function loadGeoCache() {
  try { return JSON.parse(localStorage.getItem(GEO_CACHE_KEY)) || {}; } catch { return {}; }
}
function saveGeoCache(cache) {
  try { localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache)); } catch {}
}

/** Geocodes an address to {lat, lng}, cached in localStorage. */
async function geocode(address) {
  const key = String(address).trim().toLowerCase();
  if (!key) return null;
  const cache = loadGeoCache();
  if (cache[key]?.lat != null) return cache[key];
  try {
    const res = await invokeAi({
      model: "gemini_3_flash",
      add_context_from_internet: true,
      prompt: `Find the exact latitude and longitude of this location: "${address}". Return decimal coordinates. If the exact place cannot be found, return your best estimate for the city/area it is in.`,
      response_json_schema: {
        type: "object",
        properties: { lat: { type: "number" }, lng: { type: "number" } },
      },
    });
    const lat = Number(res?.lat);
    const lng = Number(res?.lng);
    if (!isFinite(lat) || !isFinite(lng) || (lat === 0 && lng === 0)) return null;
    const pt = { lat, lng };
    cache[key] = pt;
    saveGeoCache(cache);
    return pt;
  } catch {
    return null;
  }
}

/** Straight-line distance between two points, in miles. */
function haversineMiles(a, b) {
  const R = 3958.8; // Earth radius (mi)
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Estimates driving miles from one address to another (straight-line
 * distance x 1.2 road factor). Returns a number or null when either
 * address can't be geocoded.
 */
export async function estimateDrivingMiles(fromAddress, toAddress) {
  if (!fromAddress?.trim() || !toAddress?.trim()) return null;
  const [a, b] = await Promise.all([geocode(fromAddress), geocode(toAddress)]);
  if (!a || !b) return null;
  return Math.round(haversineMiles(a, b) * 1.2 * 10) / 10;
}