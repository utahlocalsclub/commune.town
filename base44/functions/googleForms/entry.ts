import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Google Forms API — uses the googleforms connector (forms.body + responses.readonly + drive).
const FORMS = 'https://forms.googleapis.com/v1/forms';
const DRIVE = 'https://www.googleapis.com/drive/v3';

function bad(j, status) {
  const e = j?.error || {};
  return Response.json({ error: e.message || `Google Forms error (${status})` }, { status: status || 400 });
}

export default async function googleForms(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const conn = await resolveConnection(base44, 'googleforms');
    if (!conn) return Response.json({ error: 'Google Forms not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const accessToken = conn.accessToken;

    const auth = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // --- List forms (via Drive) ---
    if (action === 'list') {
      const q = "mimeType='application/vnd.google-apps.form' and trashed=false";
      const params = new URLSearchParams({ q, fields: 'files(id,name,createdTime,modifiedTime,webViewLink,iconLink)', orderBy: 'modifiedTime desc', pageSize: '100' });
      const r = await fetch(`${DRIVE}/files?${params}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ forms: j.files || [] });
    }

    // --- Get form details (items/questions) ---
    if (action === 'get') {
      const formId = body.formId;
      if (!formId) return Response.json({ error: 'formId required' }, { status: 400 });
      const r = await fetch(`${FORMS}/${formId}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ form: j });
    }

    // --- List responses ---
    if (action === 'responses') {
      const formId = body.formId;
      if (!formId) return Response.json({ error: 'formId required' }, { status: 400 });
      const r = await fetch(`${FORMS}/${formId}/responses?pageSize=100`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ responses: j.responses || [] });
    }

    // --- Create form ---
    if (action === 'create') {
      const info = { title: body.title || 'Untitled Form' };
      if (body.documentTitle) info.documentTitle = body.documentTitle;
      const r = await fetch(`${FORMS}`, { method: 'POST', headers: auth, body: JSON.stringify({ info }) });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ form: j });
    }

    // --- Add a question (text item) ---
    if (action === 'addQuestion') {
      const formId = body.formId;
      if (!formId) return Response.json({ error: 'formId required' }, { status: 400 });
      const question = body.question; // { title, kind: 'TEXT'|'CHOICE'|..., options: [] }
      const item = { title: question.title || 'Question', questionItem: {} };
      if (question.kind === 'TEXT') {
        item.questionItem.question = { required: !!question.required, textQuestion: { paragraph: !!question.paragraph } };
      } else if (question.kind === 'CHOICE') {
        item.questionItem.question = { required: !!question.required, choiceQuestion: { type: 'RADIO', options: (question.options || []).map(o => ({ value: o })) } };
      } else if (question.kind === 'SCALE') {
        item.questionItem.question = { required: !!question.required, scaleQuestion: { low: 1, high: 5, lowLabel: 'Low', highLabel: 'High' } };
      }
      const requests = [{ createItem: { item, location: { index: body.index ?? 0 } } }];
      const r = await fetch(`${FORMS}/${formId}:batchUpdate`, { method: 'POST', headers: auth, body: JSON.stringify({ requests }) });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ form: j });
    }

    // --- Delete form (via Drive) ---
    if (action === 'delete') {
      const formId = body.formId;
      if (!formId) return Response.json({ error: 'formId required' }, { status: 400 });
      const r = await fetch(`${DRIVE}/files/${formId}`, { method: 'DELETE', headers: auth });
      if (!r.ok && r.status !== 204) { const j = await r.json().catch(() => ({})); return bad(j, r.status); }
      return Response.json({ deleted: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('googleForms error:', err);
    return Response.json({ error: err.message || 'Google Forms request failed' }, { status: 500 });
  }
}