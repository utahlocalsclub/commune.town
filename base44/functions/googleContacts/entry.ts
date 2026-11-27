import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Google Contacts — People API. Supports listing, creating, updating, deleting,
// and batch creation (for importing CRM contacts into Google).
const PEOPLE = 'https://people.googleapis.com/v1';

function bad(msg, status) { return Response.json({ error: msg }, { status: status || 400 }); }

function badResp(j, status) {
  return bad(j?.error?.message || `Google Contacts error (${status})`, status || 400);
}

const PERSON_FIELDS = 'names,emailAddresses,phoneNumbers,organizations,photos,addresses,biographies,urls';

export default async function googleContacts(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return bad('Unauthorized', 401);

    const conn = await resolveConnection(base44, 'google_contacts');
    if (!conn) return bad('Google Contacts not connected — connect your account in Settings → Connected Accounts', 400);

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const auth = { Authorization: `Bearer ${conn.accessToken}`, 'Content-Type': 'application/json' };

    // List saved contacts
    if (action === 'list') {
      const pageSize = Math.min(body.pageSize || 100, 1000);
      let url = `${PEOPLE}/people?pageSize=${pageSize}&personFields=${PERSON_FIELDS}`;
      if (body.pageToken) url += `&pageToken=${body.pageToken}`;
      const r = await fetch(url, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ contacts: j.connections || [], nextPageToken: j.nextPageToken || null });
    }

    // List "other contacts" (people emailed but not saved)
    if (action === 'listOther') {
      const pageSize = Math.min(body.pageSize || 100, 1000);
      let url = `${PEOPLE}/otherContacts?pageSize=${pageSize}&readMask=names,emailAddresses,phoneNumbers`;
      if (body.pageToken) url += `&pageToken=${body.pageToken}`;
      const r = await fetch(url, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ contacts: j.otherContacts || [], nextPageToken: j.nextPageToken || null });
    }

    // Get a single contact
    if (action === 'get') {
      if (!body.resourceName) return bad('resourceName required');
      const r = await fetch(`${PEOPLE}/${body.resourceName}?personFields=${PERSON_FIELDS}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ contact: j });
    }

    // Create a contact
    if (action === 'create') {
      const contact = body.contact || {};
      const r = await fetch(`${PEOPLE}/people:createContact`, { method: 'POST', headers: auth, body: JSON.stringify(contact) });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ contact: j });
    }

    // Update a contact
    if (action === 'update') {
      if (!body.resourceName) return bad('resourceName required');
      const contact = body.contact || {};
      const fields = Object.keys(contact).join(',');
      const r = await fetch(`${PEOPLE}/${body.resourceName}:updateContact?updatePersonFields=${fields}`, { method: 'PATCH', headers: auth, body: JSON.stringify(contact) });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ contact: j });
    }

    // Delete a contact
    if (action === 'delete') {
      if (!body.resourceName) return bad('resourceName required');
      const r = await fetch(`${PEOPLE}/${body.resourceName}:deleteContact`, { method: 'DELETE', headers: auth });
      if (!r.ok) { const j = await r.json().catch(() => ({})); return badResp(j, r.status); }
      return Response.json({ success: true });
    }

    // Batch create contacts (for import flows)
    if (action === 'batchCreate') {
      const contacts = body.contacts || [];
      if (!contacts.length) return bad('contacts array required');
      const payload = { contacts: contacts.map(c => ({ contactPerson: c })), readMask: PERSON_FIELDS };
      const r = await fetch(`${PEOPLE}/people:batchCreateContacts`, { method: 'POST', headers: auth, body: JSON.stringify(payload) });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ createdCount: (j.createdPeople || []).length, contacts: j.createdPeople || [] });
    }

    // Search contacts
    if (action === 'search') {
      if (!body.query) return bad('query required');
      const r = await fetch(`${PEOPLE}/people:searchContacts?query=${encodeURIComponent(body.query)}&readMask=${PERSON_FIELDS}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ contacts: (j.results || []).map(r => r.person).filter(Boolean) });
    }

    return bad('Unknown action');
  } catch (err) {
    console.error('googleContacts error:', err);
    return bad(err.message || 'Google Contacts request failed', 500);
  }
}