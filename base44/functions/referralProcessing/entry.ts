import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    // Process a referral when someone purchases a plan
    if (action === 'process_referral') {
      const { plan_key, amount, is_annual } = body;
      if (!plan_key) return Response.json({ error: 'Plan key required' }, { status: 400 });

      const refCode = user.referral_code;
      const referredBy = user.referred_by;

      if (!referredBy) {
        return Response.json({ success: true, message: 'No referrer', commission: 0 });
      }

      // Find the referrer's team or user
      const referrerTeams = await base44.asServiceRole.entities.Team.filter({ referral_code: referredBy });
      let referrerId = null;
      let isTeamReferral = false;

      if (referrerTeams && referrerTeams.length > 0) {
        referrerId = referrerTeams[0].team_lead_id;
        isTeamReferral = true;
      } else {
        // Check if it's a personal referral code
        const referrerUsers = await base44.asServiceRole.entities.User.list('-created_date', 500);
        const referrer = (referrerUsers || []).find(u => u.referral_code === referredBy);
        if (referrer) referrerId = referrer.id;
      }

      if (!referrerId) {
        return Response.json({ success: true, message: 'Referrer not found', commission: 0 });
      }

      // Calculate commission
      // Team referral: 50% of plan price
      // Personal referral: 30% discount, 4 referrals = free plan
      const commissionRate = isTeamReferral ? 0.50 : 0.30;
      const commission = Math.round(amount * commissionRate * 100) / 100;

      // Create or update referral record
      const existing = await base44.asServiceRole.entities.Referral.filter({
        referrer_id: referrerId,
        referred_user_id: user.id
      });

      let referral;
      if (existing && existing.length > 0) {
        referral = existing[0];
        await base44.asServiceRole.entities.Referral.update(referral.id, {
          status: 'paid',
          plan_purchased: plan_key,
          commission_amount: commission,
          paid_out: false
        });
      } else {
        referral = await base44.asServiceRole.entities.Referral.create({
          referrer_id: referrerId,
          referral_code: referredBy,
          referred_email: user.email,
          referred_user_id: user.id,
          status: 'paid',
          plan_purchased: plan_key,
          commission_amount: commission,
          paid_out: false
        });
      }

      // Create audit log
      await base44.asServiceRole.entities.AuditLog.create({
        user_id: user.id,
        user_email: user.email,
        user_name: user.full_name,
        action: 'referral_commission',
        entity_type: 'Referral',
        entity_id: referral.id,
        details: `Commission of $${commission} ${isTeamReferral ? '(team 50%)' : '(personal 30%)'} generated for plan ${plan_key}`,
      });

      // Check if referrer has 4+ active referrals → free plan
      if (!isTeamReferral) {
        const allReferrals = await base44.asServiceRole.entities.Referral.filter({ referrer_id: referrerId, status: 'paid' });
        if (allReferrals && allReferrals.length >= 4) {
          await base44.asServiceRole.entities.User.update(referrerId, { plan: 'free', plan_expires_at: null });
        }
      }

      return Response.json({ success: true, commission, isTeamReferral, referralId: referral.id });
    }

    // Get referral stats for current user
    if (action === 'get_referral_stats') {
      const referrals = await base44.asServiceRole.entities.Referral.filter({ referrer_id: user.id }, '-created_date', 500);

      const totalEarned = (referrals || [])
        .filter(r => r.status === 'paid' || r.status === 'paid_out')
        .reduce((s, r) => s + (r.commission_amount || 0), 0);

      const paidOut = (referrals || [])
        .filter(r => r.status === 'paid_out')
        .reduce((s, r) => s + (r.commission_amount || 0), 0);

      const pendingEarnings = totalEarned - paidOut;
      const activeReferrals = (referrals || []).filter(r => r.status === 'paid' || r.status === 'paid_out').length;
      const freePlanThreshold = 4;
      const referralsUntilFree = Math.max(0, freePlanThreshold - activeReferrals);

      // Check if user has a team
      const teams = await base44.asServiceRole.entities.Team.filter({ team_lead_id: user.id });
      const isTeamLeader = teams && teams.length > 0;

      return Response.json({
        totalReferrals: (referrals || []).length,
        activeReferrals,
        totalEarned,
        paidOut,
        pendingEarnings,
        referralsUntilFree,
        isTeamLeader,
        teamName: isTeamLeader ? teams[0].name : null
      });
    }

    // Mark commission as paid out (admin only)
    if (action === 'mark_paid_out') {
      const ADMIN_EMAIL = 'owner@example.com';
      if (user.email !== ADMIN_EMAIL && user.role !== 'admin') {
        return Response.json({ error: 'Only admins can mark as paid out' }, { status: 403 });
      }

      const { referral_id } = body;
      if (!referral_id) return Response.json({ error: 'Referral ID required' }, { status: 400 });

      await base44.asServiceRole.entities.Referral.update(referral_id, { status: 'paid_out', paid_out: true });

      return Response.json({ success: true });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('referralProcessing error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});