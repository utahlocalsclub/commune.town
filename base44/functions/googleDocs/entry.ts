import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Google Docs — create / list / read docs. Files are stored in Drive and
// organized under a "Commune.town Documents" folder so leads docs are grouped.
const DOCS = 'https://docs.googleapis.com/v1';
const DRIVE = 'https://www.googleapis.com/drive/v3';
const FOLDER_NAME = 'Commune.town Documents';

function bad(msg, status) { return Response.json({ error: msg }, { status: status || 400 }); }

async function ensureFolder(auth) {
  try {
    const q = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const r = await fetch(`${DRIVE}/files?q=${q}&fields=files(id,name)`, { headers: auth });
    if (r.ok) { const j = await r.json(); if (j.files && j.files.length) return j.files[0].id; }
    const cr = await fetch(`${DRIVE}/files`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }) });
    if (cr.ok) { const j = await cr.json(); return j.id; }
  } catch (e) { console.error('ensureFolder failed:', e); }
  return null;
}

export default async function googleDocs(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return bad('Unauthorized', 401);

    const conn = await resolveConnection(base44, 'googledocs');
    if (!conn) return bad('Google Docs not connected — connect your account in Settings → Connected Accounts', 400);
    const auth = { Authorization: `Bearer ${conn.accessToken}` };
    const body = await req.json().catch(() => ({}));

    // --- Create a doc with optional content, filed under the workspace folder ---
    if (body.action === 'create') {
      const title = (body.title || 'Untitled').slice(0, 200);
      const content = body.content || '';
      const cr = await fetch(`${DOCS}/documents`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ title }) });
      if (!cr.ok) { const e = await cr.text(); console.error('docs create failed', e); return bad(`Create failed: ${e.slice(0, 300)}`, cr.status); }
      const doc = await cr.json();
      const docId = doc.documentId;
      if (content) {
        const ir = await fetch(`${DOCS}/documents/${docId}:batchUpdate`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ requests: [{ insertText: { location: { index: 1 }, text: content } }] }) });
        if (!ir.ok) { const e = await ir.text(); console.error('docs insert failed', e); }
      }
      const folderId = await ensureFolder(auth);
      if (folderId) {
        try { await fetch(`${DRIVE}/files/${docId}?addParents=${folderId}&fields=id`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: '{}' }); } catch (e) { /* best effort */ }
      }
      return Response.json({ doc: { id: docId, url: `https://docs.google.com/document/d/${docId}/edit`, title, folderId } });
    }

    // --- List docs created via the app (Drive file scope) ---
    if (body.action === 'list') {
      const q = encodeURIComponent("mimeType='application/vnd.google-apps.document' and trashed=false");
      const r = await fetch(`${DRIVE}/files?q=${q}&fields=files(id,name,modifiedTime,createdTime,webViewLink,iconLink)&orderBy=modifiedTime desc&pageSize=50`, { headers: auth });
      if (!r.ok) { const e = await r.text(); return bad(e.slice(0, 300), r.status); }
      const j = await r.json();
      return Response.json({ docs: j.files || [] });
    }

    // --- Read a doc's plain text ---
    if (body.action === 'get') {
      if (!body.docId) return bad('docId required');
      const r = await fetch(`${DOCS}/documents/${body.docId}`, { headers: auth });
      if (!r.ok) { const e = await r.text(); return bad(e.slice(0, 300), r.status); }
      const j = await r.json();
      let text = '';
      (j.body && j.body.content || []).forEach(el => {
        (el.paragraph && el.paragraph.elements || []).forEach(pe => { text += (pe.textRun && pe.textRun.content || ''); });
      });
      return Response.json({ doc: { id: j.documentId, title: j.title, text } });
    }

    return bad('Unknown action');
  } catch (err) {
    console.error('googleDocs error:', err);
    return bad(err.message || 'Google Docs request failed', 500);
  }
}