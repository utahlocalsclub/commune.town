import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { secrets } from 'base44:runtime';

const ULC_BASE = 'https://base44.app/api/apps';

// Fields copied from a Partner App record into a Commune.town Contact.
const MAP_FIELDS = [
  'name', 'email', 'phone', 'mobile', 'company', 'job_position',
  'street', 'street2', 'city', 'state', 'zip', 'country',
  'website', 'linkedin', 'notes', 'priority', 'pipeline_phase'
];

const normalizeEmail = (e) => (e ? String(e).trim().toLowerCase() : '');
const normalizePhone = (p) => (p ? String(p).replace(/\D/g, '').slice(-10) : '');

export default async function syncContacts(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden — admin only' }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const entityName = body.entityName || 'Contact';
    const dryRun = body.dryRun === true || body.dryRun === 'true';
    const action = body.action || null;
    const fieldMap = (body.fieldMap && typeof body.fieldMap === 'object' && !Array.isArray(body.fieldMap)) ? body.fieldMap : null;

    const apiKey = secrets.get('PARTNER_API_KEY');
    const appId = secrets.get('PARTNER_APP_ID');
    if (!apiKey || !appId) {
      return Response.json({ error: 'Sync not configured — set PARTNER_API_KEY and PARTNER_APP_ID secrets.' }, { status: 500 });
    }

    // 1. Pull records from Partner App
    const url = `${ULC_BASE}/${appId}/entities/${entityName}?limit=5000`;
    const partnerRes = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }
    });
    if (!partnerRes.ok) {
      const txt = await partnerRes.text().catch(() => '');
      console.error('Partner App API error', partnerRes.status, url, txt.slice(0, 500));
      return Response.json({
        error: `Partner App API error (${partnerRes.status})`,
        details: txt.slice(0, 500),
        url, hint: '404 usually means PARTNER_APP_ID is wrong, or the entity name in Partner App is different (try "Lead", "Business", "Member", etc.).'
      }, { status: 502 });
    }
    const partnerJson = await partnerRes.json();
    const records = Array.isArray(partnerJson) ? partnerJson : (partnerJson.data || partnerJson.items || partnerJson.records || []);

    // Return the list of field names found in Partner App records, so the
    // admin UI can build a field map. Skips built-in platform fields.
    if (action === 'fields') {
      const fieldSet = new Set();
      for (const r of records) {
        if (r && typeof r === 'object') Object.keys(r).forEach(k => fieldSet.add(k));
      }
      ['id', 'created_date', 'updated_date', 'created_by_id', 'team_id'].forEach(k => fieldSet.delete(k));
      return Response.json({ fields: [...fieldSet].sort(), count: records.length, sample: records[0] || null });
    }

    if (dryRun) {
      return Response.json({ dryRun: true, entityName, pulled: records.length, sample: records[0] || null });
    }

    // 2. Build a dedupe index of existing Commune.town contacts (by email, then phone)
    const existing = await base44.asServiceRole.entities.Contact.filter({ created_by_id: user.id }, '-created_date', 2000);
    const byEmail = new Map();
    const byPhone = new Map();
    for (const c of existing) {
      const em = normalizeEmail(c.email);
      const ph = normalizePhone(c.phone);
      if (em) byEmail.set(em, c);
      if (ph) byPhone.set(ph, c);
    }

    let created = 0, updated = 0, skipped = 0;
    for (const r of records) {
      const name = r.name ? String(r.name).trim() : '';
      if (!name) { skipped++; continue; }

      const em = normalizeEmail(r.email);
      const ph = normalizePhone(r.phone);
      const match = (em && byEmail.get(em)) || (ph && byPhone.get(ph));

      const payload = {};
      if (fieldMap) {
        for (const [salesField, partnerField] of Object.entries(fieldMap)) {
          if (!partnerField || partnerField === '__ignore__') continue;
          if (r[partnerField] != null && r[partnerField] !== '') payload[salesField] = r[partnerField];
        }
      } else {
        for (const f of MAP_FIELDS) {
          if (r[f] != null && r[f] !== '') payload[f] = r[f];
        }
      }
      payload.source = 'Partner App';
      payload.created_source_name = 'Partner App';
      payload.created_method = 'crm_selection';
      payload.last_activity = new Date().toISOString();
      const srcTags = Array.isArray(r.tags) ? r.tags : [];
      payload.tags = [...new Set([...srcTags, 'from:Partner App'])];

      if (match) {
        // Only fill empty fields — never overwrite local data.
        const patch = { last_activity: payload.last_activity };
        for (const k of Object.keys(payload)) {
          if (k === 'tags' || k === 'last_activity') continue;
          if (match[k] == null || match[k] === '') patch[k] = payload[k];
        }
        patch.tags = [...new Set([...(match.tags || []), ...(payload.tags || [])])];
        await base44.asServiceRole.entities.Contact.update(match.id, patch);
        updated++;
      } else {
        try {
          const rec = await base44.asServiceRole.entities.Contact.create(payload);
          if (em) byEmail.set(em, rec);
          if (ph) byPhone.set(ph, rec);
          created++;
        } catch (e) {
          console.error('create failed for', name, e.message);
          skipped++;
        }
      }
    }

    return Response.json({ success: true, entityName, pulled: records.length, created, updated, skipped });
  } catch (error) {
    console.error('syncContacts error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}