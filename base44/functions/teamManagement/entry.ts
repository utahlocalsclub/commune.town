import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Extra member accounts each plan allows (beyond the lead). -1 = unlimited.
// Free = unlimited FREE accounts; Bronze 1, Silver 2, Gold 3, Team 100
// (beyond 100 is custom pricing).
const SEAT_LIMITS = { free: -1, starter: 1, pro: 2, unlimited: 3, team: 100 };
const PLAN_NAMES = { free: 'Free', starter: 'Bronze', pro: 'Silver', unlimited: 'Gold', team: 'Team' };

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    // Create a team (team lead action)
    if (action === 'create_team') {
      const { team_name, workspace_type } = body;
      if (!team_name) return Response.json({ error: 'Team name required' }, { status: 400 });

      // Profiles/accounts are free to create on every plan — each profile's
      // features stay gated by that user's plan. (Seat limits — how many extra
      // members a lead can invite — are enforced in invite_member below.)

      const existing = await base44.asServiceRole.entities.Team.filter({ team_lead_id: user.id });
      if (existing && existing.length > 0) {
        return Response.json({ error: 'You already have a team', team: existing[0] }, { status: 400 });
      }

      const referralCode = `SHQ-${user.full_name?.replace(/\s+/g, '').toUpperCase().substring(0, 6)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;

      const team = await base44.asServiceRole.entities.Team.create({
        name: team_name,
        team_lead_id: user.id,
        team_lead_email: user.email,
        referral_code: referralCode,
        member_ids: [user.id],
        member_emails: [user.email],
        status: 'active',
        description: workspace_type || 'fresh'
      });

      // NOTE: only referral_code + team_id here — the platform owns `role` and
      // rejects any attempt to change it ("Only platform users can update user
      // roles"), which used to fail the ENTIRE team creation right after the
      // team record was already saved. A role failure must never lose the team.
      try { await base44.auth.updateMe({ referral_code: referralCode, team_id: team.id }); } catch (e) { console.error('updateMe failed:', e); }

      // If merge — tag all user's contacts, leads, accounts with team_id
      if (workspace_type === 'merge') {
        try {
          const contacts = await base44.entities.Contact.list('-updated_date', 500);
          if (contacts && contacts.length > 0) {
            await base44.entities.Contact.updateMany(
              { _id: { $in: contacts.map(c => c.id) } },
              { $set: { team_id: team.id } }
            );
          }
        } catch (e) { console.error('Contact merge failed:', e); }

        try {
          const leads = await base44.entities.CRMLead.list('-updated_date', 500);
          if (leads && leads.length > 0) {
            await base44.entities.CRMLead.updateMany(
              { _id: { $in: leads.map(l => l.id) } },
              { $set: { team_id: team.id } }
            );
          }
        } catch (e) { console.error('Lead merge failed:', e); }

        try {
          const accounts = await base44.entities.Account.list('-updated_date', 500);
          if (accounts && accounts.length > 0) {
            await base44.entities.Account.updateMany(
              { _id: { $in: accounts.map(a => a.id) } },
              { $set: { team_id: team.id } }
            );
          }
        } catch (e) { console.error('Account merge failed:', e); }
      }

      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'team_create', entity_type: 'Team', entity_id: team.id, entity_name: team.name,
        details: `Created team "${team_name}" (${workspace_type || 'fresh'} workspace)`, team_id: team.id
      });

      return Response.json({ team });
    }

    // Invite a team member (email or phone)
    if (action === 'invite_member') {
      const { team_id, email, phone, role } = body;
      if (!team_id || (!email && !phone)) return Response.json({ error: 'Team ID and email or phone required' }, { status: 400 });

      const teams = await base44.asServiceRole.entities.Team.filter({ id: team_id });
      if (!teams || teams.length === 0) return Response.json({ error: 'Team not found' }, { status: 404 });
      const team = teams[0];

      if (team.team_lead_id !== user.id) {
        return Response.json({ error: 'Only the team lead can invite members' }, { status: 403 });
      }

      // Seat limits by the LEAD's plan: Free = unlimited free accounts,
      // Bronze 1 extra, Silver 2, Gold 3, Team up to 100 (custom pricing beyond).
      const leadPlan = user.plan || 'free';
      const isAdminUser = user.role === 'admin' || user.role === 'super_admin' || user.email === 'owner@example.com';
      const seatLimit = SEAT_LIMITS[leadPlan] ?? -1;
      if (!isAdminUser && seatLimit >= 0) {
        const memberCount = (team.member_ids || []).filter(id => id !== team.team_lead_id).length;
        const pendingCount = (team.pending_invites || []).filter(i => i.status === 'pending').length;
        if (memberCount + pendingCount >= seatLimit) {
          return Response.json({
            error: seatLimit === 100
              ? 'Your team has reached its 100-member limit. Reach out to us for custom pricing beyond 100 members.'
              : `Your ${PLAN_NAMES[leadPlan] || leadPlan} plan allows ${seatLimit} extra account${seatLimit === 1 ? '' : 's'}. Upgrade on the Plans & Pricing page to add more.`
          }, { status: 402 });
        }
      }

      const existingInvites = team.pending_invites || [];
      const contactIdentifier = email || phone;
      if (existingInvites.find(i => i.email === contactIdentifier || i.phone === contactIdentifier)) {
        return Response.json({ error: 'This contact has already been invited' }, { status: 400 });
      }

      const newInvite = {
        email: email || null,
        phone: phone || null,
        role: role || 'team_member',
        invited_at: new Date().toISOString(),
        status: 'pending'
      };

      const updatedInvites = [...existingInvites, newInvite];
      await base44.asServiceRole.entities.Team.update(team_id, { pending_invites: updatedInvites });

      const inviteUrl = `${req.headers.get('origin') || 'https://app.example.com'}?ref=${team.referral_code}`;

      // Send email invite if email provided
      if (email) {
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: email,
            subject: `You're invited to join ${team.name} on Commune.town`,
            body: `Hi!\n\nYou've been invited to join "${team.name}" on Commune.town.\n\nClick here to accept: ${inviteUrl}\n\nOnce you sign up, you'll be part of the team and can start making calls, managing deals, and using all the tools.\n\nBest,\nThe Commune.town Team`
          });
        } catch (e) { console.error('Email send failed:', e); }
      }

      return Response.json({ success: true, invites: updatedInvites, invite_url: inviteUrl });
    }

    // Accept a team invite (new user joins)
    if (action === 'accept_invite') {
      const { referral_code } = body;
      if (!referral_code) return Response.json({ error: 'Referral code required' }, { status: 400 });

      const teams = await base44.asServiceRole.entities.Team.filter({ referral_code });
      if (!teams || teams.length === 0) return Response.json({ error: 'Invalid referral code' }, { status: 404 });
      const team = teams[0];

      if ((team.member_ids || []).includes(user.id)) {
        return Response.json({ error: 'You are already a member of this team', team }, { status: 400 });
      }

      const invites = team.pending_invites || [];
      const invite = invites.find(i => i.email === user.email);

      const updatedMembers = [...(team.member_ids || []), user.id];
      const updatedEmails = [...(team.member_emails || []), user.email];

      let updatedInvites = invites;
      if (invite) {
        updatedInvites = invites.map(i => i.email === user.email ? { ...i, status: 'accepted' } : i);
      }

      await base44.asServiceRole.entities.Team.update(team.id, {
        member_ids: updatedMembers, member_emails: updatedEmails, pending_invites: updatedInvites
      });

      // Same as create_team — never touch `role`; it's platform-owned.
      try { await base44.auth.updateMe({ team_id: team.id, referral_code: referral_code }); } catch (e) { console.error('updateMe failed:', e); }

      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'team_join', entity_type: 'Team', entity_id: team.id, entity_name: team.name,
        details: `Joined team ${team.name}`, team_id: team.id
      });

      return Response.json({ success: true, team });
    }

    // Admin: Login as another user (admin only)
    if (action === 'login_as_user') {
      const ADMIN_EMAIL = 'owner@example.com';
      if (user.email !== ADMIN_EMAIL && user.role !== 'admin') {
        return Response.json({ error: 'Only admins can use Login As' }, { status: 403 });
      }

      const { target_user_id } = body;
      if (!target_user_id) return Response.json({ error: 'Target user ID required' }, { status: 400 });

      const targetUser = await base44.asServiceRole.entities.User.get(target_user_id);
      if (!targetUser) return Response.json({ error: 'User not found' }, { status: 404 });

      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'login_as_user', entity_type: 'User', entity_id: targetUser.id, entity_name: targetUser.full_name || targetUser.email,
        details: `Admin ${user.email} logged in as ${targetUser.email}`
      });

      return Response.json({ success: true, target_user: { id: targetUser.id, email: targetUser.email, full_name: targetUser.full_name } });
    }

    // Admin: Remove team member
    if (action === 'remove_member') {
      const { team_id, member_id } = body;
      if (!team_id || !member_id) return Response.json({ error: 'Team ID and member ID required' }, { status: 400 });

      const teams = await base44.asServiceRole.entities.Team.filter({ id: team_id });
      if (!teams || teams.length === 0) return Response.json({ error: 'Team not found' }, { status: 404 });
      const team = teams[0];

      if (team.team_lead_id !== user.id) {
        return Response.json({ error: 'Only the team lead can remove members' }, { status: 403 });
      }

      if (member_id === team.team_lead_id) {
        return Response.json({ error: 'Cannot remove the team lead' }, { status: 400 });
      }

      const updatedMembers = (team.member_ids || []).filter(id => id !== member_id);
      const memberEmail = team.member_emails[(team.member_ids || []).indexOf(member_id)];
      const updatedEmails = (team.member_emails || []).filter(email => email !== memberEmail);

      await base44.asServiceRole.entities.Team.update(team_id, { member_ids: updatedMembers, member_emails: updatedEmails });
      try { await base44.asServiceRole.entities.User.update(member_id, { team_id: null }); } catch (e) { console.error('clear member team_id failed:', e); }

      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'team_member_removed', entity_type: 'Team', entity_id: team_id, entity_name: team.name,
        details: `Removed member ${memberEmail || member_id} from team`, team_id: team_id
      });

      return Response.json({ success: true, member_ids: updatedMembers, member_emails: updatedEmails });
    }

    // Admin: Update member role
    if (action === 'update_member_role') {
      const { team_id, member_id, new_role } = body;
      if (!team_id || !member_id || !new_role) return Response.json({ error: 'Team ID, member ID, and role required' }, { status: 400 });

      // Prevent privilege escalation: a team lead may only assign non-privileged
      // member roles — never admin/super_admin or team_leader.
      const ALLOWED_MEMBER_ROLES = ['team_member', 'team_captain'];
      if (!ALLOWED_MEMBER_ROLES.includes(new_role)) {
        return Response.json({ error: 'Only team_member or team_captain roles may be assigned' }, { status: 403 });
      }

      const teams = await base44.asServiceRole.entities.Team.filter({ id: team_id });
      if (!teams || teams.length === 0) return Response.json({ error: 'Team not found' }, { status: 404 });
      const team = teams[0];

      if (team.team_lead_id !== user.id) {
        return Response.json({ error: 'Only the team lead can update roles' }, { status: 403 });
      }

      await base44.asServiceRole.entities.User.update(member_id, { role: new_role });

      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'member_role_update', entity_type: 'User', entity_id: member_id,
        details: `Changed role to ${new_role}`, team_id: team_id
      });

      return Response.json({ success: true });
    }

    // Get my team
    if (action === 'get_my_team') {
      let teams = await base44.asServiceRole.entities.Team.filter({ team_lead_id: user.id });
      if (!teams || teams.length === 0) {
        const allTeams = await base44.asServiceRole.entities.Team.list('-updated_date', 200);
        teams = (allTeams || []).filter(t => (t.member_ids || []).includes(user.id));
      }

      if (!teams || teams.length === 0) {
        return Response.json({ team: null });
      }

      const team = teams[0];
      return Response.json({ team });
    }

    // Get team members with their activity data
    if (action === 'get_team_data') {
      const { team_id } = body;
      const teams = await base44.asServiceRole.entities.Team.filter({ id: team_id });
      if (!teams || teams.length === 0) return Response.json({ error: 'Team not found' }, { status: 404 });
      const team = teams[0];

      if (team.team_lead_id !== user.id) {
        return Response.json({ error: 'Only team lead can view team data' }, { status: 403 });
      }

      const memberIds = team.member_ids || [];
      const members = [];
      for (const mid of memberIds) {
        try {
          const mu = await base44.asServiceRole.entities.User.get(mid);
          if (mu) members.push(mu);
        } catch (e) {}
      }

      const memberAIData = {};
      for (const email of (team.member_emails || [])) {
        try {
          const aiData = await base44.asServiceRole.entities.UserAIData.filter({ user_email: email }, '-updated_date', 50);
          memberAIData[email] = aiData || [];
        } catch (e) {
          memberAIData[email] = [];
        }
      }

      const auditLogs = await base44.asServiceRole.entities.AuditLog.filter({ team_id }, '-created_date', 100);

      return Response.json({ team, members, memberAIData, auditLogs: auditLogs || [] });
    }

    // Log an action (audit trail)
    if (action === 'log_action') {
      const { log_action, entity_type, entity_id, entity_name, details } = body;
      if (!log_action) return Response.json({ error: 'Action required' }, { status: 400 });

      let teamId = user.team_id || null;
      if (!teamId) {
        try {
          const teams = await base44.asServiceRole.entities.Team.list('-updated_date', 200);
          const myTeam = (teams || []).find(t => (t.member_ids || []).includes(user.id));
          if (myTeam) teamId = myTeam.id;
        } catch (e) {}
      }

      const log = await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: log_action, entity_type: entity_type || null, entity_id: entity_id || null,
        entity_name: entity_name || null, details: details || null, team_id: teamId
      });

      return Response.json({ success: true, log });
    }

    // Save AI learning data per user
    if (action === 'save_ai_learning') {
      const { agent_name, agent_id, message_text, is_preference, topic, note, photos_count } = body;

      const existing = await base44.asServiceRole.entities.UserAIData.filter({ user_email: user.email, agent_name });
      let record;
      if (existing && existing.length > 0) {
        record = existing[0];
      } else {
        record = await base44.asServiceRole.entities.UserAIData.create({
          user_email: user.email, user_id: user.id, agent_name, agent_id: agent_id || null,
          conversation_count: 0, messages_sent: 0, photos_uploaded: 0, learning_notes: []
        });
      }

      const updates = {
        conversation_count: (record.conversation_count || 0) + 1,
        messages_sent: (record.messages_sent || 0) + 1,
      };

      if (photos_count) {
        updates.photos_uploaded = (record.photos_uploaded || 0) + photos_count;
      }

      if (is_preference && note) {
        const notes = record.learning_notes || [];
        notes.push({ timestamp: new Date().toISOString(), topic: topic || 'general', note });
        updates.learning_notes = notes.slice(-50);

        if (record.learning_notes && record.learning_notes.length >= 3) {
          try {
            const styleRes = await base44.asServiceRole.integrations.Core.InvokeLLM({
              prompt: `Based on these user preferences/notes, describe their communication style in 1-2 sentences:\n${updates.learning_notes.map(n => n.note).join('\n')}\n\nCommunication style:`,
            });
            if (styleRes) updates.communication_style = styleRes;
          } catch (e) {}
        }
      }

      await base44.asServiceRole.entities.UserAIData.update(record.id, updates);
      return Response.json({ success: true });
    }

    // Get user's AI learning profile
    if (action === 'get_ai_profile') {
      const { agent_name } = body;
      const data = await base44.asServiceRole.entities.UserAIData.filter({ user_email: user.email, agent_name });
      if (!data || data.length === 0) {
        return Response.json({ profile: null });
      }
      const record = data[0];
      return Response.json({
        profile: {
          communication_style: record.communication_style || null,
          frequent_topics: record.frequent_topics || [],
          learning_notes: (record.learning_notes || []).slice(-10),
          conversation_count: record.conversation_count || 0
        }
      });
    }

    // Team lead: update role-based permissions for the team
    if (action === 'update_role_permissions') {
      const { team_id, role_permissions } = body;
      if (!team_id) return Response.json({ error: 'Team ID required' }, { status: 400 });

      const teams = await base44.asServiceRole.entities.Team.filter({ id: team_id });
      if (!teams || teams.length === 0) return Response.json({ error: 'Team not found' }, { status: 404 });
      const team = teams[0];

      if (team.team_lead_id !== user.id) {
        return Response.json({ error: 'Only the team lead can update permissions' }, { status: 403 });
      }

      await base44.asServiceRole.entities.Team.update(team_id, { role_permissions: role_permissions || {} });

      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'update_role_permissions', entity_type: 'Team', entity_id: team_id, entity_name: team.name,
        details: 'Updated role permissions', team_id: team_id
      });

      return Response.json({ success: true, role_permissions: role_permissions || {} });
    }

    // Request to join a team BY NAME (first-login flow) — the request sits as
    // PENDING until the team lead accepts. The lead is emailed automatically.
    if (action === 'request_to_join') {
      const { team_name } = body;
      if (!team_name) return Response.json({ error: 'Team name required' }, { status: 400 });

      const allTeams = await base44.asServiceRole.entities.Team.list('-updated_date', 500);
      const team = (allTeams || []).find(t => (t.name || '').trim().toLowerCase() === String(team_name).trim().toLowerCase());
      if (!team) return Response.json({ error: 'No team found with that name — check the spelling with your team leader' }, { status: 404 });

      if ((team.member_ids || []).includes(user.id)) {
        return Response.json({ error: 'You are already a member of this team', team }, { status: 400 });
      }

      const requests = team.join_requests || [];
      if (requests.find(r => r.user_id === user.id && r.status === 'pending')) {
        return Response.json({ error: 'You already have a pending request to join this team' }, { status: 400 });
      }

      const newRequest = {
        user_id: user.id,
        email: user.email,
        name: user.full_name || user.email,
        requested_at: new Date().toISOString(),
        status: 'pending'
      };
      await base44.asServiceRole.entities.Team.update(team.id, { join_requests: [...requests, newRequest] });

      try {
        await base44.asServiceRole.integrations.Core.SendEmail({
          to: team.team_lead_email,
          subject: `${user.full_name || user.email} wants to join ${team.name}`,
          body: `Hi!\n\n${user.full_name || user.email} (${user.email}) has requested to join your team "${team.name}" on Commune.town.\n\nOpen the Team page in Commune.town to accept or decline their request. They'll be notified by email either way.\n\nBest,\nThe Commune.town Team`
        });
      } catch (e) { console.error('Join request email failed:', e); }

      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: 'team_join_request', entity_type: 'Team', entity_id: team.id, entity_name: team.name,
        details: `Requested to join team ${team.name}`, team_id: team.id
      });

      return Response.json({ success: true, team_name: team.name, status: 'pending' });
    }

    // Team lead: accept or decline a pending join request
    if (action === 'respond_join_request') {
      const { team_id, request_user_id, approve } = body;
      if (!team_id || !request_user_id) return Response.json({ error: 'Team ID and request user ID required' }, { status: 400 });

      const teams = await base44.asServiceRole.entities.Team.filter({ id: team_id });
      if (!teams || teams.length === 0) return Response.json({ error: 'Team not found' }, { status: 404 });
      const team = teams[0];

      if (team.team_lead_id !== user.id) {
        return Response.json({ error: 'Only the team lead can respond to join requests' }, { status: 403 });
      }

      const requests = team.join_requests || [];
      const req = requests.find(r => r.user_id === request_user_id && r.status === 'pending');
      if (!req) return Response.json({ error: 'Pending request not found' }, { status: 404 });

      const updatedRequests = requests.map(r => r.user_id === request_user_id
        ? { ...r, status: approve ? 'accepted' : 'declined', responded_at: new Date().toISOString() }
        : r);

      let updatedMembers = team.member_ids || [];
      let updatedEmails = team.member_emails || [];

      if (approve) {
        if (!updatedMembers.includes(request_user_id)) updatedMembers = [...updatedMembers, request_user_id];
        if (!updatedEmails.includes(req.email)) updatedEmails = [...updatedEmails, req.email];
        try {
          await base44.asServiceRole.entities.User.update(request_user_id, { team_id: team.id });
        } catch (e) { console.error('Member team_id update failed:', e); }
        try {
          await base44.asServiceRole.integrations.Core.SendEmail({
            to: req.email,
            subject: `You're in! Welcome to ${team.name}`,
            body: `Hi!\n\nYour request to join "${team.name}" on Commune.town has been approved.\n\nLog in, open the workspace switcher at the top of the sidebar, and pick your team to start collaborating.\n\nBest,\nThe Commune.town Team`
          });
        } catch (e) { console.error('Approval email failed:', e); }
      }

      await base44.asServiceRole.entities.Team.update(team.id, {
        join_requests: updatedRequests,
        member_ids: updatedMembers,
        member_emails: updatedEmails
      });

      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id, user_email: user.email, user_name: user.full_name,
        action: approve ? 'team_join_approved' : 'team_join_declined', entity_type: 'Team', entity_id: team.id, entity_name: team.name,
        details: `${approve ? 'Approved' : 'Declined'} join request from ${req.email}`, team_id: team.id
      });

      return Response.json({ success: true, join_requests: updatedRequests });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('teamManagement error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});