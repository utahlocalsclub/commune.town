import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Google Tasks API — the googlecalendar connector's token carries the
// https://www.googleapis.com/auth/tasks scope, so we reuse that connection.
const TASKS = 'https://tasks.googleapis.com/tasks/v1';

function bad(j, status) {
  const e = j?.error || {};
  return Response.json({ error: e.message || `Google Tasks error (${status})` }, { status: status || 400 });
}

export default async function googleTasks(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const conn = await resolveConnection(base44, 'googlecalendar');
    if (!conn) return Response.json({ error: 'Google Calendar not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const accessToken = conn.accessToken;

    const auth = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // --- Task lists ---
    if (action === 'lists') {
      const r = await fetch(`${TASKS}/users/@me/lists`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ lists: j.items || [] });
    }

    // --- Tasks for a list ---
    if (action === 'tasks') {
      const listId = body.listId || '@default';
      const params = new URLSearchParams({ maxResults: '100' });
      if (body.showCompleted === false) params.set('showCompleted', 'false');
      if (body.showHidden) params.set('showHidden', 'true');
      const r = await fetch(`${TASKS}/lists/${listId}/tasks?${params}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ tasks: j.items || [] });
    }

    // --- All tasks across all lists (for dashboard) ---
    if (action === 'all') {
      const r = await fetch(`${TASKS}/users/@me/lists`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      const lists = j.items || [];
      const results = await Promise.all((lists || []).slice(0, 20).map(async (l) => {
        const tr = await fetch(`${TASKS}/lists/${l.id}/tasks?maxResults=100&showCompleted=false&showHidden=false`, { headers: auth });
        const tj = await tr.json();
        return { list: l, tasks: tj.items || [] };
      }));
      return Response.json({ lists: results });
    }

    // --- Create task ---
    if (action === 'create') {
      const listId = body.listId || '@default';
      const payload = { title: body.title };
      if (body.notes) payload.notes = body.notes;
      if (body.due) payload.due = body.due; // RFC3339
      const r = await fetch(`${TASKS}/lists/${listId}/tasks`, {
        method: 'POST', headers: auth, body: JSON.stringify(payload)
      });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ task: j });
    }

    // --- Update task (status, title, notes) ---
    if (action === 'update') {
      const listId = body.listId || '@default';
      const taskId = body.taskId;
      if (!taskId) return Response.json({ error: 'taskId required' }, { status: 400 });
      const payload = {};
      if (body.title) payload.title = body.title;
      if (body.notes != null) payload.notes = body.notes;
      if (body.status) payload.status = body.status; // 'completed' | 'needsAction'
      if (body.due != null) payload.due = body.due || null;
      const r = await fetch(`${TASKS}/lists/${listId}/tasks/${taskId}`, {
        method: 'PATCH', headers: auth, body: JSON.stringify(payload)
      });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ task: j });
    }

    // --- Delete task ---
    if (action === 'delete') {
      const listId = body.listId || '@default';
      const taskId = body.taskId;
      if (!taskId) return Response.json({ error: 'taskId required' }, { status: 400 });
      const r = await fetch(`${TASKS}/lists/${listId}/tasks/${taskId}`, { method: 'DELETE', headers: auth });
      if (!r.ok && r.status !== 204) { const j = await r.json().catch(() => ({})); return bad(j, r.status); }
      return Response.json({ deleted: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('googleTasks error:', err);
    return Response.json({ error: err.message || 'Google Tasks request failed' }, { status: 500 });
  }
}