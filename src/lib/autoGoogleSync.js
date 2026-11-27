import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { getBusinessSettings } from "@/lib/businessSettings";

const SIX_MONTHS_MS = 6 * 30 * 24 * 60 * 60 * 1000;

/**
 * Checks if a contact should be auto-synced:
 * - No Google data at all → sync
 * - Has Google data but last_google_sync older than 6 months → sync
 * - Has Google data and synced within 6 months → skip
 */
export function shouldAutoSync(contact) {
  if (!contact) return false;
  const hasGoogleData = !!(contact.star_rating || contact.google_business_url || contact.google_category || contact.google_rating_count);
  if (!hasGoogleData) return true;
  const lastSync = contact.last_google_sync ? new Date(contact.last_google_sync).getTime() : 0;
  if (!lastSync) return true; // Has some data but never explicitly synced — re-sync
  return (Date.now() - lastSync) > SIX_MONTHS_MS;
}

/**
 * Runs a Google sync for a contact, filling in only empty fields.
 * Returns the updated fields or null if sync failed.
 */
export async function autoSyncContact(contactId, contact) {
  if (!contact?.name?.trim()) return null;
  try {
    const settings = getBusinessSettings();
    const cityName = contact.city || settings.default_search_city;
    const stateName = contact.state || settings.default_search_state;

    const runSearch = () => invokeAi({
      // Web search requires a web-capable model; the default 'automatic'
      // model rejects add_context_from_internet and the sync silently fails.
      model: "gemini_3_flash",
      prompt: `Search Google for the business "${contact.name}" located in ${cityName}, ${stateName}. I need to find ANY email address associated with this business — check their website, Google Business Profile, social media pages (Facebook, Instagram, LinkedIn, X.com), Yelp, Yellow Pages, and any other directory or listing site. Also find:
- Google Business Profile URL (the maps.google.com/maps?cid=... or business.google.com URL)
- Star rating (0-5, number only)
- Number of Google ratings/reviews (integer)
- Google Business category
- Phone number
- Website URL
- Street address, City, State, ZIP, Country
- Social media links (LinkedIn, Facebook, Instagram, X.com)
- Business hours
- Business description

IMPORTANT: Finding an email address is the TOP priority. Check contact pages, about pages, footer of their website, social media bios, and directory listings. Return any email you find even if it's a generic info@ or contact@ address.

Return ONLY the data you find. Leave fields empty if not found.`,
      add_context_from_internet: true,
      response_json_schema: {
        type: "object",
        properties: {
          star_rating: { type: "number" },
          ratings_count: { type: "number" },
          google_category: { type: "string" },
          email: { type: "string" },
          google_business_url: { type: "string" },
          twitter: { type: "string" },
          facebook: { type: "string" },
          instagram: { type: "string" },
          linkedin: { type: "string" },
          business_hours: {
            type: "object",
            properties: {
              monday: { type: "string" }, tuesday: { type: "string" },
              wednesday: { type: "string" }, thursday: { type: "string" },
              friday: { type: "string" }, saturday: { type: "string" },
              sunday: { type: "string" }
            }
          },
          street: { type: "string" }, city: { type: "string" },
          state: { type: "string" }, zip: { type: "string" }, country: { type: "string" },
          phone: { type: "string" }, website: { type: "string" },
          business_description: { type: "string" }, google_maps_url: { type: "string" }
        }
      }
    });
    // Web-search calls can fail transiently (rate limits) — retry once so a
    // single blip doesn't silently skip the sync for the next 6 months.
    let result;
    try {
      result = await runSearch();
    } catch (firstErr) {
      console.error("Auto-sync error (retrying once):", firstErr);
      try { result = await runSearch(); } catch (err) { console.error("Auto-sync error:", err); return null; }
    }

    // Only fill in fields that are currently empty
    const updates = { last_google_sync: new Date().toISOString() };
    const r = result;
    if (!contact.email && r.email) updates.email = r.email;
    if (!contact.google_business_url && r.google_business_url) updates.google_business_url = r.google_business_url;
    if (!contact.star_rating && r.star_rating) updates.star_rating = r.star_rating;
    if (!contact.google_rating_count && r.ratings_count) updates.google_rating_count = r.ratings_count;
    if (!contact.google_category && r.google_category) { updates.google_category = r.google_category; updates.category = r.google_category; }
    if (!contact.phone && r.phone) updates.phone = r.phone;
    if (!contact.website && r.website) updates.website = r.website;
    if (!contact.street && r.street) updates.street = r.street;
    if (!contact.city && r.city) updates.city = r.city;
    if (!contact.state && r.state) updates.state = r.state;
    if (!contact.zip && r.zip) updates.zip = r.zip;
    if (!contact.country && r.country) updates.country = r.country;
    if (!contact.linkedin && r.linkedin) updates.linkedin = r.linkedin;
    if (!contact.twitter && r.twitter) updates.twitter = r.twitter;
    if (!contact.facebook && r.facebook) updates.facebook = r.facebook;
    if (!contact.instagram && r.instagram) updates.instagram = r.instagram;
    if (!contact.business_description && r.business_description) updates.business_description = r.business_description;
    if (!contact.google_maps_url && r.google_maps_url) updates.google_maps_url = r.google_maps_url;
    if (r.business_hours && (!contact.business_hours || !Object.values(contact.business_hours).some(v => v))) {
      updates.business_hours = {
        monday: r.business_hours.monday || "", tuesday: r.business_hours.tuesday || "",
        wednesday: r.business_hours.wednesday || "", thursday: r.business_hours.thursday || "",
        friday: r.business_hours.friday || "", saturday: r.business_hours.saturday || "",
        sunday: r.business_hours.sunday || "",
      };
    }

    await base44.entities.Contact.update(contactId, updates);
    return updates;
  } catch (err) {
    console.error("Auto-sync error:", err);
    return null;
  }
}