// Shared Telnyx helpers — used by telnyx-webhook and telnyx-api backend functions.
// Phone normalization, contact lookup by number, config retrieval, and contact
// activity logging all live here so both functions stay in sync.

export function normalizePhone(phone: string): string {
  if (!phone) return "";
  const cleaned = String(phone).replace(/[^\d+]/g, "");
  let f = cleaned;
  if (!f.startsWith("+")) {
    if (f.length === 10) f = "1" + f;
    if (f.length === 11 && f.startsWith("1")) f = f;
    f = "+" + f;
  }
  return f;
}

export function digitsOnly(phone: string): string {
  return String(phone || "").replace(/[^\d]/g, "");
}

// Find a contact matching the given phone number across all phone fields.
// Creates a new contact if none exists, so incoming comms always have a home.
export async function findOrCreateContact(base44: any, phone: string, ownerId?: string): Promise<any> {
  const normalized = normalizePhone(phone);
  const digits = digitsOnly(phone);
  if (!ownerId) return null;

  // Try each phone field in sequence — filter doesn't support $or across fields reliably.
  const tryFields = ["phone", "mobile", "phone_secondary"];
  for (const field of tryFields) {
    try {
      const results = await base44.asServiceRole.entities.Contact.filter({ [field]: normalized, created_by_id: ownerId });
      if (results && results.length > 0) return results[0];
    } catch {}
  }

  // Also check phone_numbers array entries (can't filter into array objects, so do a broad
  // filter by digits and check client-side — limited to recent contacts to avoid huge queries).
  if (digits && digits.length >= 10) {
    try {
      const recent = await base44.asServiceRole.entities.Contact.filter({ created_by_id: ownerId }, "-updated_date", 200);
      for (const c of recent) {
        const nums = c.phone_numbers || [];
        if (nums.some((n: any) => digitsOnly(n.number) === digits)) return c;
        if (digitsOnly(c.phone) === digits || digitsOnly(c.mobile) === digits || digitsOnly(c.phone_secondary) === digits) return c;
      }
    } catch {}
  }

  // No match — create a new contact so the interaction is tracked.
  try {
    const newContact = await base44.asServiceRole.entities.Contact.create({
      name: `Unknown ${normalized}`,
      phone: normalized,
      pipeline_phase: "New",
      source: "telnyx",
      shared_with_ids: [ownerId],
      created_method: "manual",
      tags: ["telnyx", "auto-created"],
      call_list_status: "pending",
      activity_log: [{
        type: "telnyx_auto_create",
        timestamp: new Date().toISOString(),
        note: `Contact auto-created from Telnyx incoming communication from ${normalized}`,
      }],
    });
    return newContact;
  } catch (e) {
    return null;
  }
}

// Each user connects their OWN Telnyx account — configs are private records.
// telnyx-api resolves the CURRENT USER's config; telnyx-webhook resolves the
// config from the ?token= secret in the URL, so the event lands with the right
// account even when many users are connected.
export async function getUserConfig(base44: any, userId: string): Promise<any> {
  if (!userId) return null;
  try {
    const configs = await base44.asServiceRole.entities.TelnyxConfig.filter({ created_by_id: userId });
    return (configs && configs.length > 0) ? configs[0] : null;
  } catch {
    return null;
  }
}

export async function getConfigByToken(base44: any, token: string | null): Promise<any> {
  try {
    if (token) {
      const configs = await base44.asServiceRole.entities.TelnyxConfig.filter({ webhook_token: token });
      return (configs && configs.length > 0) ? configs[0] : null;
    }
    // No secret in the URL: only accept a config that never set one.
    return null;
  } catch {
    return null;
  }
}

export async function logContactActivity(base44: any, contactId: string, type: string, note: string): Promise<void> {
  if (!contactId) return;
  try {
    const c = await base44.asServiceRole.entities.Contact.get(contactId);
    const al = [...(c.activity_log || []), { type, timestamp: new Date().toISOString(), note }];
    await base44.asServiceRole.entities.Contact.update(contactId, {
      activity_log: al,
      last_activity: new Date().toISOString(),
    });
  } catch {}
}

// Create a follow-up TodoItem for an incoming communication.
export async function createFollowUpTodo(base44: any, contact: any, title: string, description: string, priority: string = "high", dueHours: number = 4): Promise<void> {
  if (!contact) return;
  try {
    await base44.asServiceRole.entities.TodoItem.create({
      title,
      description,
      status: "pending",
      priority,
      contact_id: contact.id,
      contact_name: contact.name,
      due_date: new Date(Date.now() + dueHours * 3600000).toISOString(),
      team_id: contact.team_id || null,
      tags: ["telnyx", "incoming", "auto-created"],
    });
  } catch {}
}

// Fetch a Telnyx recording or transcript URL using the API key.
export async function telnyxFetch(url: string, apiKey: string): Promise<any> {
  const res = await fetch(url, {
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Telnyx API error ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

export async function telnyxPost(url: string, apiKey: string, body: any): Promise<any> {
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Telnyx API error ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}