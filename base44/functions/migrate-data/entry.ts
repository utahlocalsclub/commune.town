import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const ADMIN_EMAIL = 'owner@example.com';
    if (user.email !== ADMIN_EMAIL && user.role !== 'admin' && user.role !== 'super_admin') {
      return Response.json({ error: 'Only admins can run the data audit' }, { status: 403 });
    }

    const body = await req.json();
    const { action } = body;
    if (action !== 'audit') {
      return Response.json({ error: 'Unknown action. Use "audit".' }, { status: 400 });
    }

    // WHY THIS IS AN AUDIT, NOT A MIGRATION:
    // created_by_id (record ownership) is stamped permanently by the platform.
    // It can NOT be reassigned — not with update(), not with updateMany/$set,
    // not even as service role; every attempt is silently ignored (verified).
    // That's a platform security feature. What an admin actually needs is
    // proof their admin access covers every record: this audit reports who
    // owns each entity's records and tests that the CALLER (with their own
    // credentials, not service role) can read a record owned by someone else.

    const users = await base44.asServiceRole.entities.User.list('-created_date', 500);
    const emailById = {};
    (users || []).forEach(u => { if (u.id) emailById[u.id] = u.email || u.id; });

    const entitiesToAudit = [
      'Contact', 'Account', 'CRMLead', 'Opportunity', 'Activity',
      'TodoItem', 'CallListGroup', 'ContactGroup', 'Deck', 'KanbanCard',
      'CalendarEvent', 'EmailTemplate', 'Automation', 'Slide', 'SlideLink',
      'Conversation', 'CustomAgent', 'UserAIData'
    ];

    const results = {};
    for (const entityName of entitiesToAudit) {
      try {
        const all = await base44.asServiceRole.entities[entityName].list('-created_date', 1000);
        const total = all ? all.length : 0;
        const truncated = total === 1000; // list caps at 1000 — more may exist

        const counts = {};
        for (const r of (all || [])) {
          const owner = emailById[r.created_by_id] || (r.created_by_id ? 'deleted user' : 'system');
          counts[owner] = (counts[owner] || 0) + 1;
        }
        const owned_by_admin = counts[user.email] || 0;
        const foreign = total - owned_by_admin;
        const owners = Object.entries(counts)
          .map(([email, count]) => ({ email, count }))
          .sort((a, b) => b.count - a.count);

        // Access check: read one foreign-owned record with the CALLER's own
        // credentials — proves RLS lets the admin in.
        let access = 'full';
        if (foreign > 0) {
          const foreignRec = (all || []).find(r => (emailById[r.created_by_id] || r.created_by_id || 'system') !== user.email);
          if (foreignRec) {
            try { await base44.entities[entityName].get(foreignRec.id); access = 'full'; }
            catch (e) {
              console.error(`Access blocked for ${entityName}:`, e?.message || e);
              access = 'blocked';
            }
          } else {
            access = 'full';
          }
        }
        results[entityName] = { total, truncated, owned_by_admin, foreign, owners, access };
      } catch (e) {
        console.error(`Audit failed for ${entityName}:`, e);
        results[entityName] = { error: e.message };
      }
    }

    return Response.json({
      target_user: { id: user.id, email: user.email },
      note: 'Ownership is permanent (platform security). This audit shows who owns every record and confirms your admin access covers them.',
      results,
    });
  } catch (error) {
    console.error('data audit error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});