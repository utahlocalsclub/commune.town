// Contact info a comm error can point at, and the fields that mark it bad so
// it lands on the Today → Bad Contact Info list.
const digits = (p) => String(p || "").replace(/\D/g, "").slice(-10);

export function contactInfoOptions(c) {
  const phones = [
    ["Phone", c.phone], ["Secondary phone", c.phone_secondary], ["Mobile", c.mobile],
    ...(c.phone_numbers || []).map((p, i) => [p.label || `Phone ${i + 2}`, p.number]),
  ];
  const emails = [["Email", c.email], ["Secondary email", c.email_secondary], ...(c.additional_emails || []).map((e, i) => [`Email ${i + 3}`, e])];
  const seen = new Set();
  const out = [];
  phones.forEach(([label, v]) => { const k = digits(v); if (k && !seen.has(k)) { seen.add(k); out.push({ kind: "phone", label, value: v }); } });
  emails.forEach(([label, v]) => { const k = String(v || "").trim().toLowerCase(); if (k && !seen.has(k)) { seen.add(k); out.push({ kind: "email", label, value: k }); } });
  return out;
}

export function badInfoPatch(c, badInfo = []) {
  const patch = {};
  const phones = badInfo.filter(b => b.kind === "phone").map(b => b.value);
  const emails = badInfo.filter(b => b.kind === "email").map(b => b.value.toLowerCase());
  if (phones.length) {
    patch.bad_phones = [...new Set([...(c.bad_phones || []), ...phones])];
    patch.phone_fix_status = "needs_fix";
  }
  if (emails.length) {
    patch.bounced_emails = [...new Set([...(c.bounced_emails || []), ...emails])];
    if (emails.includes(String(c.email || "").toLowerCase())) {
      patch.email_bounced = true;
      patch.email_fix_status = "needs_fix";
      patch.email_bounced_at = new Date().toISOString();
    }
  }
  return patch;
}