// Deduplicate contacts by phone number for a call list.
// No two contacts on the list share a phone number; when a person and a company
// share a number, the person is always kept (the company is dropped from the list).
// Original order is preserved.
export function dedupeByPhone(contacts) {
  const norm = (p) => (p || "").replace(/\D/g, "");

  // Collect every phone number that belongs to a person.
  const personPhones = new Set();
  contacts.forEach(c => {
    if (c.is_company) return;
    [c.phone, c.mobile, c.phone_secondary].map(norm).filter(p => p.length >= 7).forEach(p => personPhones.add(p));
  });

  const claimed = new Set();
  const result = [];
  for (const c of contacts) {
    const phones = [c.phone, c.mobile, c.phone_secondary].map(norm).filter(p => p.length >= 7);
    if (phones.length === 0) { result.push(c); continue; }
    // A company that shares a number with any person is dropped in favor of the person.
    if (c.is_company && phones.some(p => personPhones.has(p))) continue;
    // Skip if another kept contact already claimed this number.
    if (phones.some(p => claimed.has(p))) continue;
    phones.forEach(p => claimed.add(p));
    result.push(c);
  }
  return result;
}