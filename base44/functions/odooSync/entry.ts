import { createClientFromRequest } from 'npm:@base44/sdk@0.8.25';

function xmlEsc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Authenticate via XML-RPC — works with passwords AND API keys
async function odooAuth(url, db, username, password) {
  const res = await fetch(`${url}/xmlrpc/2/common`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml' },
    body: `<?xml version="1.0"?><methodCall><methodName>authenticate</methodName><params>
      <param><value><string>${xmlEsc(db)}</string></value></param>
      <param><value><string>${xmlEsc(username)}</string></value></param>
      <param><value><string>${xmlEsc(password)}</string></value></param>
      <param><value><struct></struct></value></param>
    </params></methodCall>`
  });
  const text = await res.text();
  const match = text.match(/<value>\s*<int>(\d+)<\/int>\s*<\/value>/);
  if (!match || match[1] === '0') {
    throw new Error('Odoo authentication failed. Check your database name, username, and password/API key.');
  }
  return parseInt(match[1]);
}

// Serialize JS value to XML-RPC
function toXml(val) {
  if (val === null || val === undefined) return '<value><boolean>0</boolean></value>';
  if (typeof val === 'boolean') return `<value><boolean>${val ? 1 : 0}</boolean></value>`;
  if (typeof val === 'number') return Number.isInteger(val) ? `<value><int>${val}</int></value>` : `<value><double>${val}</double></value>`;
  if (typeof val === 'string') return `<value><string>${xmlEsc(val)}</string></value>`;
  if (Array.isArray(val)) return `<value><array><data>${val.map(toXml).join('')}</data></array></value>`;
  if (typeof val === 'object') {
    const members = Object.entries(val).map(([k, v]) => `<member><name>${xmlEsc(k)}</name>${toXml(v)}</member>`).join('');
    return `<value><struct>${members}</struct></value>`;
  }
  return `<value><string>${xmlEsc(String(val))}</string></value>`;
}

// Parse XML-RPC response using a proper depth-aware tokenizer
function parseXmlRpcResponse(text) {
  // Remove XML declaration and normalize
  const cleaned = text.replace(/<\?xml[^?]*\?>/g, '').trim();

  if (cleaned.includes('<fault>')) {
    const match = cleaned.match(/<name>faultString<\/name>\s*<value><string>([\s\S]*?)<\/string>/);
    const msg = match ? htmlUnescape(match[1]) : 'Odoo XML-RPC fault';
    throw new Error(msg.slice(0, 400));
  }

  // Find the response value
  const m = cleaned.match(/<params>\s*<param>\s*<value>([\s\S]+)<\/value>\s*<\/param>\s*<\/params>/);
  if (!m) throw new Error('No result in XML-RPC response');
  return parseValue(m[1].trim());
}

function htmlUnescape(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

// Recursive XML-RPC value parser
function parseValue(xml) {
  xml = xml.trim();

  // Typed value tags
  if (/^<int>/.test(xml)) return parseInt(xml.replace(/<\/?int>/g, '').trim());
  if (/^<i4>/.test(xml)) return parseInt(xml.replace(/<\/?i4>/g, '').trim());
  if (/^<i8>/.test(xml)) return parseInt(xml.replace(/<\/?i8>/g, '').trim());
  if (/^<double>/.test(xml)) return parseFloat(xml.replace(/<\/?double>/g, '').trim());
  if (/^<boolean>/.test(xml)) return xml.includes('>1<') || xml.includes('>true<');
  if (/^<nil\s*\/>$|^<nil><\/nil>$/.test(xml)) return null;
  if (/^<string>/.test(xml)) {
    const m = xml.match(/^<string>([\s\S]*)<\/string>$/s);
    return m ? htmlUnescape(m[1]) : '';
  }
  if (xml === '<string/>' || xml === '') return '';

  if (/^<array>/.test(xml)) {
    const dataM = xml.match(/^<array>\s*<data>([\s\S]*)<\/data>\s*<\/array>$/s);
    if (!dataM) return [];
    return extractValueChildren(dataM[1]).map(parseValue);
  }

  if (/^<struct>/.test(xml)) {
    return parseStruct(xml);
  }

  // Bare string (no type wrapper)
  return htmlUnescape(xml);
}

// Extract all top-level <value>...</value> children from an array <data> block
function extractValueChildren(data) {
  const results = [];
  let i = 0;
  while (i < data.length) {
    const start = data.indexOf('<value>', i);
    if (start === -1) break;
    // Find the matching </value> using depth counting
    let depth = 0;
    let j = start;
    while (j < data.length) {
      const nextOpen = data.indexOf('<value>', j);
      const nextClose = data.indexOf('</value>', j);
      if (nextClose === -1) break;
      if (nextOpen !== -1 && nextOpen < nextClose) {
        depth++;
        j = nextOpen + 7; // len('<value>') = 7
      } else {
        depth--;
        if (depth === 0) {
          // Extract inner content between <value> and </value>
          results.push(data.slice(start + 7, nextClose));
          i = nextClose + 8; // len('</value>') = 8
          break;
        }
        j = nextClose + 8;
      }
    }
    if (depth > 0) break; // malformed
  }
  return results;
}

// Parse a <struct> block into a JS object
function parseStruct(xml) {
  const obj = {};
  // Extract members depth-aware
  let i = xml.indexOf('<member>');
  while (i !== -1) {
    const memberEnd = findClosingTag(xml, i, 'member');
    if (memberEnd === -1) break;
    const memberXml = xml.slice(i + '<member>'.length, memberEnd);

    const nameM = memberXml.match(/<name>([\s\S]*?)<\/name>/);
    if (!nameM) { i = xml.indexOf('<member>', memberEnd); continue; }
    const key = htmlUnescape(nameM[1].trim());

    const valStart = memberXml.indexOf('<value>');
    if (valStart !== -1) {
      const valEnd = findClosingTag(memberXml, valStart, 'value');
      if (valEnd !== -1) {
        const inner = memberXml.slice(valStart + '<value>'.length, valEnd);
        obj[key] = parseValue(inner.trim());
      }
    }
    i = xml.indexOf('<member>', memberEnd + '</member>'.length);
  }
  return obj;
}

// Find the position of the closing tag that matches the opening tag at `start`
function findClosingTag(xml, start, tag) {
  const open = `<${tag}>`;
  const close = `</${tag}>`;
  let depth = 0;
  let i = start;
  while (i < xml.length) {
    const nextOpen = xml.indexOf(open, i);
    const nextClose = xml.indexOf(close, i);
    if (nextClose === -1) return -1;
    if (nextOpen !== -1 && nextOpen < nextClose) {
      depth++;
      i = nextOpen + open.length;
    } else {
      depth--;
      if (depth === 0) return nextClose;
      i = nextClose + close.length;
    }
  }
  return -1;
}

// Execute an XML-RPC call on Odoo's object endpoint
async function xmlRpcCall(url, db, uid, password, model, method, args, kwargs = {}) {
  const body = `<?xml version="1.0"?><methodCall><methodName>execute_kw</methodName><params>
    <param>${toXml(db)}</param>
    <param>${toXml(uid)}</param>
    <param>${toXml(password)}</param>
    <param>${toXml(model)}</param>
    <param>${toXml(method)}</param>
    <param>${toXml(args)}</param>
    <param>${toXml(kwargs)}</param>
  </params></methodCall>`;

  const res = await fetch(`${url}/xmlrpc/2/object`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml' },
    body
  });

  const text = await res.text();
  return parseXmlRpcResponse(text);
}

async function searchRead(url, db, uid, password, model, domain, fields, limit = 500) {
  const result = await xmlRpcCall(url, db, uid, password, model, 'search_read', [domain], { fields, limit });
  return Array.isArray(result) ? result : [];
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action, odoo_url, odoo_db, odoo_username, odoo_password } = body;

    if (!odoo_url || !odoo_db || !odoo_username || !odoo_password) {
      return Response.json({ error: 'Missing required Odoo connection fields.' }, { status: 400 });
    }

    const url = odoo_url.replace(/\/$/, '');
    const uid = await odooAuth(url, odoo_db, odoo_username, odoo_password);

    const PARTNER_FIELDS = ['id', 'name', 'email', 'phone', 'company_name', 'street', 'street2', 'city', 'state_id', 'zip', 'country_id', 'website', 'comment', 'is_company', 'function', 'vat', 'ref'];

    if (action === 'pull_contacts') {
      const [companies, contacts] = await Promise.all([
        searchRead(url, odoo_db, uid, odoo_password, 'res.partner', [['is_company', '=', true], ['active', '=', true]], PARTNER_FIELDS, 500),
        searchRead(url, odoo_db, uid, odoo_password, 'res.partner', [['is_company', '=', false], ['active', '=', true]], PARTNER_FIELDS, 1000),
      ]);

      let leads = [];
      try {
        leads = await searchRead(url, odoo_db, uid, odoo_password, 'crm.lead', [['active', '=', true]], [
          'id', 'name', 'email_from', 'phone', 'partner_name', 'street', 'city',
          'state_id', 'zip', 'country_id', 'stage_id', 'expected_revenue', 'probability',
          'user_id', 'description', 'date_deadline', 'source_id', 'medium_id', 'campaign_id'
        ], 500);
      } catch (e) {
        leads = [];
      }

      const [existingAccounts, existingContacts, existingLeads] = await Promise.all([
        base44.entities.Account.list('-created_date', 2000),
        base44.entities.Contact.list('-created_date', 10000),
        base44.entities.CRMLead.list('-created_date', 2000),
      ]);

      const accountsByOdooId = new Map(existingAccounts.filter(a => a.odoo_id).map(a => [a.odoo_id, a]));
      const contactsByOdooId = new Map(existingContacts.filter(c => c.odoo_id).map(c => [c.odoo_id, c]));
      const leadsByOdooId = new Map(existingLeads.filter(l => l.odoo_id).map(l => [l.odoo_id, l]));

      // Separate into new vs existing for bulk operations
      const newCompanies = [], newContacts = [], newLeads = [];
      const updateCompanies = [], updateContacts = [], updateLeads = [];

      for (const c of companies) {
        const payload = {
          name: c.name || '', phone: c.phone || '', email: c.email || '',
          website: c.website || '', company_type: 'company',
          street: c.street || '', street2: c.street2 || '', city: c.city || '',
          state: Array.isArray(c.state_id) ? (c.state_id[1] || '') : '',
          zip: c.zip || '',
          country: Array.isArray(c.country_id) ? (c.country_id[1] || '') : '',
          vat: c.vat || '', ref: c.ref || '', notes: c.comment || '', odoo_id: c.id
        };
        const existing = accountsByOdooId.get(c.id);
        if (existing) updateCompanies.push({ id: existing.id, ...payload });
        else newCompanies.push(payload);
      }

      for (const c of contacts) {
        const payload = {
          name: c.name || '', email: c.email || '', phone: c.phone || '',
          company: c.company_name || '', job_position: c.function || '',
          street: c.street || '', city: c.city || '',
          state: Array.isArray(c.state_id) ? (c.state_id[1] || '') : '',
          zip: c.zip || '',
          country: Array.isArray(c.country_id) ? (c.country_id[1] || '') : '',
          website: c.website || '', notes: c.comment || '', odoo_id: c.id
        };
        const existing = contactsByOdooId.get(c.id);
        if (existing) updateContacts.push({ id: existing.id, ...payload });
        else newContacts.push(payload);
      }

      for (const l of leads) {
        const payload = {
          name: l.name || '', email: l.email_from || '', phone: l.phone || '',
          company: l.partner_name || '', street: l.street || '', city: l.city || '',
          state: Array.isArray(l.state_id) ? (l.state_id[1] || '') : '',
          zip: l.zip || '',
          country: Array.isArray(l.country_id) ? (l.country_id[1] || '') : '',
          pipeline_stage: Array.isArray(l.stage_id) ? (l.stage_id[1] || '') : '',
          expected_revenue: l.expected_revenue || 0,
          probability: l.probability || 0,
          assigned_to: Array.isArray(l.user_id) ? (l.user_id[1] || '') : '',
          notes: l.description || '',
          next_followup: l.date_deadline && l.date_deadline !== false ? new Date(l.date_deadline).toISOString() : null,
          source: Array.isArray(l.source_id) ? (l.source_id[1] || '') : '',
          medium: Array.isArray(l.medium_id) ? (l.medium_id[1] || '') : '',
          campaign: Array.isArray(l.campaign_id) ? (l.campaign_id[1] || '') : '',
          odoo_id: l.id
        };
        const existing = leadsByOdooId.get(l.id);
        if (existing) updateLeads.push({ id: existing.id, ...payload });
        else newLeads.push(payload);
      }

      // Preview mode: return what WOULD be synced without writing anything
      if (body.preview) {
        return Response.json({
          success: true,
          preview: true,
          newContacts: newContacts,
          updateContacts: updateContacts,
          newCompanies: newCompanies,
          updateCompanies: updateCompanies,
          newLeads: newLeads,
          updateLeads: updateLeads,
        });
      }

      // Bulk create in chunks to avoid rate limits
      const CHUNK = 50;
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));

      for (let i = 0; i < newCompanies.length; i += CHUNK) {
        await base44.entities.Account.bulkCreate(newCompanies.slice(i, i + CHUNK));
        if (i + CHUNK < newCompanies.length) await sleep(500);
      }
      for (let i = 0; i < newContacts.length; i += CHUNK) {
        await base44.entities.Contact.bulkCreate(newContacts.slice(i, i + CHUNK));
        if (i + CHUNK < newContacts.length) await sleep(500);
      }
      for (let i = 0; i < newLeads.length; i += CHUNK) {
        await base44.entities.CRMLead.bulkCreate(newLeads.slice(i, i + CHUNK));
        if (i + CHUNK < newLeads.length) await sleep(500);
      }

      // Only update existing records if explicitly requested (skip on initial sync to avoid rate limits)
      if (body.update_existing) {
        for (const { id, ...payload } of updateCompanies) { await base44.entities.Account.update(id, payload); await sleep(50); }
        for (const { id, ...payload } of updateContacts) { await base44.entities.Contact.update(id, payload); await sleep(50); }
        for (const { id, ...payload } of updateLeads) { await base44.entities.CRMLead.update(id, payload); await sleep(50); }
      }

      const companiesNew = newCompanies.length, contactsNew = newContacts.length, leadsNew = newLeads.length;

      return Response.json({
        success: true,
        summary: `Pulled: ${companies.length} companies (${companiesNew} new), ${contacts.length} contacts (${contactsNew} new), ${leads.length} CRM leads (${leadsNew} new)`
      });
    }

    if (action === 'push_contacts') {
      const [accounts, localContacts] = await Promise.all([
        base44.entities.Account.list('-created_date', 2000),
        base44.entities.Contact.list('-created_date', 10000),
      ]);

      let pushedCompanies = 0, pushedContacts = 0;

      for (const a of accounts) {
        if (a.odoo_id) continue;
        const odooId = await xmlRpcCall(url, odoo_db, uid, odoo_password, 'res.partner', 'create',
          [{ name: a.name, is_company: true, phone: a.phone || '', email: a.email || '', website: a.website || '', street: a.street || '', city: a.city || '', zip: a.zip || '', comment: a.notes || '' }], {}
        );
        await base44.entities.Account.update(a.id, { odoo_id: odooId });
        pushedCompanies++;
      }

      for (const c of localContacts) {
        if (c.odoo_id) continue;
        const odooId = await xmlRpcCall(url, odoo_db, uid, odoo_password, 'res.partner', 'create',
          [{ name: c.name, is_company: false, email: c.email || '', phone: c.phone || '', function: c.job_position || '', street: c.street || '', city: c.city || '', zip: c.zip || '', comment: c.notes || '' }], {}
        );
        await base44.entities.Contact.update(c.id, { odoo_id: odooId });
        pushedContacts++;
      }

      return Response.json({
        success: true,
        summary: `Pushed ${pushedCompanies} new companies and ${pushedContacts} new contacts to Odoo`
      });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});