import { base44 } from "@/api/base44Client";
import { retryOn429 } from "@/lib/entityRetry";

// Every contact, page by page. A single list() call silently stops at 2,000
// records, so duplicate checks against it missed older contacts entirely.
export async function fetchAllContacts() {
  const out = [];
  let cursor;
  do {
    const page = await retryOn429(() => base44.entities.Contact.list({ sort: "created_date", limit: 1000, ...(cursor ? { cursor } : {}) }));
    out.push(...(page.items || []));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  return out;
}

export const normPhone = (p) => {
  const d = String(p || "").replace(/\D/g, "");
  return d.length === 11 && d.startsWith("1") ? d.slice(1) : d;
};
export const normEmail = (e) => String(e || "").trim().toLowerCase();
export const normName = (n) => String(n || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export const contactPhones = (c) =>
  [c.phone, c.mobile, c.phone_secondary, ...(c.phone_numbers || []).map(p => p?.number)].map(normPhone).filter(p => p.length >= 7);
export const contactEmails = (c) =>
  [c.email, c.email_secondary, ...(c.additional_emails || [])].map(normEmail).filter(Boolean);

// Find the existing contacts that look like the same person/business as `c`
// (same phone, same email, or same name in the same city).
export function findMatches(c, existing) {
  const phones = new Set(contactPhones(c));
  const emails = new Set(contactEmails(c));
  const name = normName(c.name);
  const city = normName(c.city);
  return existing.filter(o => o.id !== c.id && (
    contactPhones(o).some(p => phones.has(p)) ||
    contactEmails(o).some(e => emails.has(e)) ||
    (name.length >= 4 && normName(o.name) === name && (!city || !o.city || normName(o.city) === city))
  ));
}

const normUrl = (u) => String(u || "").toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");

// Same business as `c` by phone, email, name+city, website or Google listing.
export async function findBusinessDuplicates(c) {
  const all = await fetchAllContacts();
  const urls = [c.website, c.google_maps_url, c.google_business_url].map(normUrl).filter(u => u.length > 4);
  return all.filter(o => o.id !== c.id && !!o.is_company === !!c.is_company && (
    findMatches(c, [o]).length > 0 ||
    [o.website, o.google_maps_url, o.google_business_url].map(normUrl).some(u => u.length > 4 && urls.includes(u))
  ) && !(c.related_contact_ids || []).includes(o.id) && !(o.related_contact_ids || []).includes(c.id));
}

// Fast lookup index for checking many incoming rows against all contacts.
export function buildContactIndex(existing) {
  const phone = new Map(), email = new Map();
  existing.forEach(c => {
    contactPhones(c).forEach(p => { if (!phone.has(p)) phone.set(p, c); });
    contactEmails(c).forEach(e => { if (!email.has(e)) email.set(e, c); });
  });
  return {
    match: (c) => contactPhones(c).map(p => phone.get(p)).find(Boolean) || contactEmails(c).map(e => email.get(e)).find(Boolean) || null,
  };
}