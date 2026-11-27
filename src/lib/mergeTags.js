// Canonical merge tags available in email templates and automation emails.
// Usage in body/subject: {{tag_key}} — replaced at send time with the value below.
// `buildPlaceholders` derives every tag from a contact + the current (sender) user,
// so the same set works for template tests, manual sends, and automation runs.

export const MERGE_TAGS = [
  { key: "first_name", label: "Recipient First Name", example: "Jane", group: "Recipient" },
  { key: "last_name", label: "Recipient Last Name", example: "Doe", group: "Recipient" },
  { key: "name", label: "Recipient Full Name", example: "Jane Doe", group: "Recipient" },
  { key: "email", label: "Recipient Email", example: "jane@company.com", group: "Recipient" },
  { key: "phone", label: "Recipient Phone", example: "(555) 123-4567", group: "Recipient" },
  { key: "company", label: "Recipient Company", example: "Acme Inc.", group: "Recipient" },
  { key: "job_position", label: "Recipient Job Title", example: "VP of Sales", group: "Recipient" },
  { key: "city", label: "Recipient City", example: "Denver", group: "Recipient" },
  { key: "state", label: "Recipient State", example: "CO", group: "Recipient" },
  { key: "website", label: "Recipient Website", example: "acme.com", group: "Recipient" },
  { key: "sender_name", label: "Your Name", example: "John Smith", group: "Sender" },
  { key: "sender_email", label: "Your Email", example: "john@mycompany.com", group: "Sender" },
  { key: "sender_phone", label: "Your Phone", example: "(555) 987-6543", group: "Sender" },
  { key: "sender_company", label: "Your Company", example: "My Company", group: "Sender" },
  { key: "date", label: "Today's Date", example: "Aug 2, 2026", group: "System" },
  { key: "time", label: "Current Time", example: "1:52 PM", group: "System" },
];

const TAG_KEYS = new Set(MERGE_TAGS.map(t => t.key));

// Split a name into first/last, tolerant of one-word names.
function splitName(full) {
  if (!full) return { first: "", last: "" };
  const parts = String(full).trim().split(/\s+/);
  return { first: parts[0] || "", last: parts.length > 1 ? parts.slice(1).join(" ") : "" };
}

function today() {
  return new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function nowTime() {
  return new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

// Build a complete placeholders object from a contact record + the logged-in user.
// `contact` may be null (e.g. test sends) — recipient fields simply stay empty/unreplaced.
export function buildPlaceholders(contact, user) {
  const cName = splitName(contact?.name || contact?.full_name);
  const sName = splitName(user?.full_name || user?.name);
  const data = {
    first_name: cName.first,
    last_name: cName.last,
    name: contact?.name || contact?.full_name || cName.first || "",
    email: contact?.email || "",
    phone: contact?.phone || contact?.mobile || "",
    company: contact?.company || (contact?.is_company ? contact?.name : "") || "",
    job_position: contact?.job_position || contact?.role || "",
    city: contact?.city || "",
    state: contact?.state || "",
    website: contact?.website || "",
    sender_name: user?.full_name || user?.name || sName.first || "",
    sender_email: user?.email || "",
    sender_phone: user?.phone || user?.mobile || "",
    sender_company: user?.company || "",
    date: today(),
    time: nowTime(),
  };
  // Also expose legacy aliases so existing {{sender}} / {{name}} templates still work
  data.sender = data.sender_name;
  return data;
}

// Replace {{tag}} in a string using a placeholders object.
// Unknown tags are left intact (so they're visible if something's wrong).
export function fillTemplate(text, placeholders = {}) {
  if (!text) return text;
  return text.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    if (TAG_KEYS.has(key) && placeholders[key] !== undefined && placeholders[key] !== null && placeholders[key] !== "") {
      return String(placeholders[key]);
    }
    return match;
  });
}