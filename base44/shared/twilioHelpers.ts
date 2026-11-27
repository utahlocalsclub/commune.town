// Shared Twilio helpers — used by twilio-webhook and twilio-api backend functions.
// Mirrors telnyxHelpers but authenticates with Twilio HTTP Basic auth (Account SID:Auth Token)
// instead of a Bearer API key. Contact lookup + activity logging live here so both
// functions stay in sync.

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

  const tryFields = ["phone", "mobile", "phone_secondary"];
  for (const field of tryFields) {
    try {
      const results = await base44.asServiceRole.entities.Contact.filter({ [field]: normalized, created_by_id: ownerId });
      if (results && results.length > 0) return results[0];
    } catch {}
  }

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

  try {
    const newContact = await base44.asServiceRole.entities.Contact.create({
      name: `Unknown ${normalized}`,
      phone: normalized,
      shared_with_ids: [ownerId],
      pipeline_phase: "New",
      source: "twilio",
      created_method: "manual",
      tags: ["twilio", "auto-created"],
      call_list_status: "pending",
      activity_log: [{
        type: "twilio_auto_create",
        timestamp: new Date().toISOString(),
        note: `Contact auto-created from Twilio incoming communication from ${normalized}`,
      }],
    });
    return newContact;
  } catch (e) {
    return null;
  }
}

// Each user connects their OWN Twilio account — configs are private records.
// twilio-api resolves the CURRENT USER's config; twilio-webhook resolves the
// config from the ?token= secret in the URL, so the event lands with the right
// account even when many users are connected.
export async function getUserConfig(base44: any, userId: string): Promise<any> {
  if (!userId) return null;
  try {
    const configs = await base44.asServiceRole.entities.TwilioConfig.filter({ created_by_id: userId });
    return (configs && configs.length > 0) ? configs[0] : null;
  } catch {
    return null;
  }
}

export async function getConfigByToken(base44: any, token: string | null): Promise<any> {
  try {
    if (token) {
      const configs = await base44.asServiceRole.entities.TwilioConfig.filter({ webhook_token: token });
      return (configs && configs.length > 0) ? configs[0] : null;
    }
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
      tags: ["twilio", "incoming", "auto-created"],
    });
  } catch {}
}

// Twilio authenticates with HTTP Basic auth using Account SID:Auth Token.
function authHeader(sid: string, token: string): string {
  return "Basic " + btoa(`${sid}:${token}`);
}

const BASE = (sid: string) => `https://api.twilio.com/2010-04-01/Accounts/${sid}`;

// Twilio API GET (returns parsed JSON).
export async function twilioFetch(path: string, sid: string, token: string): Promise<any> {
  const res = await fetch(`${BASE(sid)}${path}`, {
    headers: {
      "Authorization": authHeader(sid, token),
    },
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Twilio API error ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json();
}

// Twilio API POST with form-encoded body (Twilio expects application/x-www-form-urlencoded).
export async function twilioPost(path: string, sid: string, token: string, form: Record<string, string>): Promise<any> {
  const body = new URLSearchParams(form).toString();
  const res = await fetch(`${BASE(sid)}${path}`, {
    method: "POST",
    headers: {
      "Authorization": authHeader(sid, token),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Twilio API error ${res.status}: ${text.slice(0, 300)}`);
  }
  return res.json();
}