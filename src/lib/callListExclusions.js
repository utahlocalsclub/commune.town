// Call-list exclusion enforcement. Excluded contacts (Not Interested / Not a
// Good Fit / Do Not Call / Lost) are removed from list MEMBERSHIP — not just
// hidden — the moment a list is opened for a session, so they can never
// reappear in a running or future list. Their records stay on the master
// contact list with status and history intact; reactivation is only possible
// by deliberately clearing the exclusion on the contact card.
import { fetchContactsByIds } from "@/lib/fetchContactsByIds";
import { isDoNotContact, buildBlockedCompanyIds } from "@/lib/doNotContact";

// The contacts related to these members (their parent companies / linked
// people) so company-level exclusion can be evaluated.
export async function fetchRelatedContacts(ws, contacts) {
  const ids = [...new Set((contacts || []).flatMap(c => c.related_contact_ids || []))];
  return ids.length ? await fetchContactsByIds(ws, ids) : [];
}

// Contacts whose DEAL or KANBAN CARD sits in the Lost column. The contact
// record itself still says New/Interested in that case, so this set has to be
// part of every "may I call this business again?" decision.
// Cached for a minute: the call-list page asks for this set several times in a
// row (opening a list, building one, pulling new contacts). Reading the whole
// Opportunity and KanbanCard tables each time was what pushed the page over
// the platform's entity-read rate limit.
let lostCache = { at: 0, ids: null };
export async function fetchLostDealContactIds(ws, { maxAgeMs = 60000 } = {}) {
  if (lostCache.ids && Date.now() - lostCache.at < maxAgeMs) return lostCache.ids;
  const lost = new Set();
  // Only Lost rows come back — the server filters, so this is two small reads
  // instead of two full-table scans.
  const [opps, cards] = await Promise.all([
    ws.filter("Opportunity", { pipeline_stage: "Lost" }, "-updated_date", 2000).catch(() => []),
    ws.filter("KanbanCard", { column: "Lost" }, "-updated_date", 2000).catch(() => []),
  ]);
  (opps || []).forEach(o => { if (o.contact_id) lost.add(o.contact_id); });
  (cards || []).forEach(k => { if (k.contact_id) lost.add(k.contact_id); });
  lostCache = { at: Date.now(), ids: lost };
  return lost;
}

// Prune a list's persisted membership: drop members that are do-not-contact
// (permanent exclusion) and return the survivors plus the set of blocked
// company ids for session-level filtering.
export async function pruneCallList(ws, list, members) {
  const contacts = members || (list?.contact_ids?.length ? await fetchContactsByIds(ws, list.contact_ids) : []);
  if (!contacts.length) return { contacts: [], blockedCompanyIds: new Set(), removed: 0 };
  const related = await fetchRelatedContacts(ws, contacts);
  const blockedCompanyIds = buildBlockedCompanyIds([...contacts, ...related]);
  const lostDealIds = await fetchLostDealContactIds(ws);
  const kept = contacts.filter(c => !isDoNotContact(c, lostDealIds));
  const removed = contacts.length - kept.length;
  if (removed > 0 && list?.id) {
    // Remove ONLY the excluded people, keeping the saved order. Rebuilding the
    // list from whatever loaded dropped (and reshuffled) members whenever a
    // load came back short.
    const excluded = new Set(contacts.filter(c => isDoNotContact(c, lostDealIds)).map(c => c.id));
    const ids = (list.contact_ids || []).filter(id => !excluded.has(id));
    await ws.update("CallListGroup", list.id, { contact_ids: ids, total_contacts: ids.length })
      .catch(e => console.error("Pruning call list failed:", e));
  }
  return { contacts: kept, blockedCompanyIds, removed };
}

// Remove one contact from every active call list they belong to — called as
// soon as a contact becomes excluded (e.g. a call outcome marks them Not
// Interested) so they don't linger on other lists until the next session.
export async function removeContactFromCallLists(ws, contactId) {
  if (!contactId) return 0;
  try {
    const lists = await ws.filter("CallListGroup", {}, "-updated_date", 200);
    const touching = (lists || []).filter(l => !l.is_trashed && (l.contact_ids || []).includes(contactId));
    for (const l of touching) {
      const ids = (l.contact_ids || []).filter(x => x !== contactId);
      await ws.update("CallListGroup", l.id, { contact_ids: ids, total_contacts: ids.length }).catch(() => {});
    }
    return touching.length;
  } catch (e) {
    console.error("Removing contact from call lists failed:", e);
    return 0;
  }
}