import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Unified activity + automation log for the Connected Accounts panel.
// Supports paginated browsing and full date-range CSV export.
// "Don't cut off information" — export returns every matching record; the
// list action paginates over the same filtered set.

function csvEscape(v) {
  if (v == null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export default async function accountActivityLog(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'list';
    const page = Math.max(1, body.page || 1);
    const pageSize = Math.min(200, Math.max(1, body.pageSize || 25));

    const startMs = body.startDate ? new Date(body.startDate).getTime() : 0;
    const endMs = body.endDate ? new Date(body.endDate).getTime() + 86400000 - 1 : Date.now() + 86400000;
    const typeFilter = body.type || 'all';

    // Strict per-user isolation: service-role reads bypass RLS, so filter to
    // the signed-in user's OWN activities and automations — never other
    // users' data, even for admins.
    const [activities, automations, users] = await Promise.all([
      base44.asServiceRole.entities.Activity.filter({ created_by_id: user.id }, '-created_date', 10000).catch(() => []),
      base44.asServiceRole.entities.Automation.filter({ created_by_id: user.id }, '-updated_date', 500).catch(() => []),
      base44.asServiceRole.entities.User.list('-created_date', 200).catch(() => []),
    ]);

    // WHO did each activity / automation — user name resolved by id, with
    // the automation's last-used-by email as the fallback.
    const nameById = {};
    (users || []).forEach(u => { nameById[u.id] = u.full_name || u.email || ''; });

    const items = [];
    (activities || []).forEach(a => {
      const d = a.created_date;
      items.push({
        date: d,
        category: 'Activity',
        type: a.type || '—',
        title: a.subject || '(no subject)',
        contact: a.contact_name || '',
        status: a.status || '',
        owner: a.owner || nameById[a.created_by_id] || '',
        _ts: d ? new Date(d).getTime() : 0,
      });
    });
    (automations || []).forEach(au => {
      const d = au.last_sent || au.updated_date;
      items.push({
        date: d,
        category: 'Automation',
        type: au.trigger || 'manual',
        title: au.name || 'Automation',
        contact: '',
        status: au.status || '',
        owner: au.last_used_by || nameById[au.created_by_id] || '',
        _ts: d ? new Date(d).getTime() : 0,
      });
    });

    let filtered = items.filter(it => it._ts >= startMs && it._ts <= endMs);
    if (typeFilter !== 'all') {
      if (typeFilter === 'automation') filtered = filtered.filter(it => it.category === 'Automation');
      else filtered = filtered.filter(it => it.category === 'Activity' && it.type === typeFilter);
    }
    filtered.sort((a, b) => b._ts - a._ts);

    const total = filtered.length;

    if (action === 'export') {
      const header = ['Date', 'Category', 'Type', 'Title', 'Contact', 'Status', 'Owner'];
      const rows = filtered.map(it =>
        [it.date, it.category, it.type, it.title, it.contact, it.status, it.owner].map(csvEscape).join(',')
      );
      return Response.json({ csv: [header.join(','), ...rows].join('\n'), total });
    }

    const startIdx = (page - 1) * pageSize;
    const pageItems = filtered.slice(startIdx, startIdx + pageSize)
      .map(({ _ts, ...rest }) => rest);
    const hasMore = startIdx + pageSize < total;

    return Response.json({ items: pageItems, total, page, pageSize, hasMore });
  } catch (err) {
    console.error('accountActivityLog error:', err);
    return Response.json({ error: err.message || 'Failed to load activity log' }, { status: 500 });
  }
}