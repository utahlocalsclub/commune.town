// Site-wide "do not contact" rules — one source of truth for every surface
// that decides whether a contact may be called or messaged again: call lists,
// call sessions, calls-to-make panels, and workflow/automation enrollment.
//
// A contact is do-not-contact when ANY of these is true:
//   • the Do Not Call flag is set
//   • they sit in the Lost phase on the main pipeline or ANY Kanban board
//     (deals / projects / events)
//   • they're tagged "Not Interested" or "Not a Good Fit" (set by the call
//     outcome buttons, the contact card actions, or by hand)
//   • their call list status is "not_fit" or "said_no"
//
// Exclusions are PERMANENT by design: they persist across sessions and future
// lists and are only cleared by a deliberate action on the contact card —
// no import, sync, or automation may reset them.

export const DNC_TAGS = ["Not Interested", "Not a Good Fit"];

export function isDoNotContact(c, lostDealIds) {
  if (!c) return false;
  if (c.do_not_call) return true;
  // Lost on a BOARD counts too. Dragging a deal card to Lost leaves the
  // contact's own phase at New/Interested, so reading contact fields alone
  // let "Lost" businesses straight back onto a new call list.
  if (lostDealIds && lostDealIds.has(c.id)) return true;
  const phases = [c.pipeline_phase, c.deals_phase, c.projects_phase, c.events_phase]
    .map(p => (p || "").toString().toLowerCase());
  if (phases.includes("lost")) return true;
  if (c.call_list_status === "not_fit" || c.call_list_status === "said_no") return true;
  const tags = c.tags || [];
  return DNC_TAGS.some(t => tags.includes(t));
}

// A contact explicitly created as a PERSON (not a company). People you add
// yourself are usually someone you know — an associated contact on a business
// card — so they're kept off cold-call lists by default.
export function isPerson(c) {
  return c?.is_company === false;
}

// Anything that is not explicitly a person is treated as a business/company.
export function isCompanyLike(c) {
  return !!c && !isPerson(c);
}

// Company-level exclusion: when a BUSINESS is do-not-contact, its associated
// people (related_contact_ids links) are blocked from call lists too.
// Build this set from the surrounding contacts INCLUDING their related ones.
export function buildBlockedCompanyIds(contacts) {
  const ids = new Set();
  (contacts || []).forEach(c => {
    if (isCompanyLike(c) && isDoNotContact(c)) ids.add(c.id);
  });
  return ids;
}

export function isBlockedByCompany(c, blockedCompanyIds) {
  if (!c || !blockedCompanyIds || !blockedCompanyIds.size) return false;
  return (c.related_contact_ids || []).some(id => blockedCompanyIds.has(id));
}

// Default call-list membership rule: excludes do-not-contact contacts,
// people whose parent business is excluded, individual people, and contacts
// with a communication error on file.
export function isCallListExcluded(c, blockedCompanyIds, lostDealIds) {
  if (!c) return true;
  if (isDoNotContact(c, lostDealIds)) return true;
  if (isBlockedByCompany(c, blockedCompanyIds)) return true;
  if (isPerson(c)) return true;
  if ((c.comm_errors_count || 0) > 0) return true;
  return false;
}

// Normalized phone for duplicate matching — last 10 digits so formatting,
// country codes, and +1 prefixes all compare equal.
export function normalizePhone(p) {
  return (p || "").replace(/\D/g, "").slice(-10);
}