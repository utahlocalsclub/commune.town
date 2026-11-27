import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const WIX_API_KEY = Deno.env.get("WIX_PAYMENTS_API_KEY");
const WIX_SITE_ID = Deno.env.get("WIX_PAYMENTS_SITE_ID");

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { action } = body;

    // Get subscription status from Wix
    if (action === 'get_status') {
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

      if (!user.subscription_id) {
        return Response.json({ status: user.subscription_status || 'none', plan: user.plan });
      }

      const response = await fetch(
        `https://www.wixapis.com/payments/base44/v1/subscriptions/${user.subscription_id}`,
        {
          method: "GET",
          headers: {
            "Authorization": WIX_API_KEY,
            "wix-site-id": WIX_SITE_ID,
          },
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        console.error("Wix subscription status error:", response.status, errText);
        return Response.json({
          status: user.subscription_status || 'active',
          plan: user.plan,
          subscription_id: user.subscription_id,
        });
      }

      const data = await response.json();
      return Response.json({
        status: data.subscription?.status || user.subscription_status || 'active',
        plan: user.plan,
        subscription_id: user.subscription_id,
      });
    }

    // Cancel subscription (soft cancel — stays active until end of billing cycle)
    if (action === 'cancel') {
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

      if (!user.subscription_id) {
        return Response.json({ error: 'No active subscription found' }, { status: 400 });
      }

      const immediate = body.immediate || false;
      const reason = body.reason || 'User requested cancellation';

      console.log(`Cancelling subscription ${user.subscription_id} for user ${user.email}, immediate: ${immediate}`);

      const response = await fetch(
        `https://www.wixapis.com/payments/base44/v1/subscriptions/${user.subscription_id}/cancel`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": WIX_API_KEY,
            "wix-site-id": WIX_SITE_ID,
          },
          body: JSON.stringify({
            subscription_id: user.subscription_id,
            reason: reason,
            immediate: immediate,
          }),
        }
      );

      if (!response.ok) {
        const errText = await response.text();
        console.error("Wix cancel error:", response.status, errText);

        // If soft cancel fails, try immediate
        if (!immediate) {
          console.log("Soft cancel failed, trying immediate cancel...");
          const retryResponse = await fetch(
            `https://www.wixapis.com/payments/base44/v1/subscriptions/${user.subscription_id}/cancel`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": WIX_API_KEY,
                "wix-site-id": WIX_SITE_ID,
              },
              body: JSON.stringify({
                subscription_id: user.subscription_id,
                reason: reason,
                immediate: true,
              }),
            }
          );

          if (!retryResponse.ok) {
            const retryErr = await retryResponse.text();
            console.error("Immediate cancel also failed:", retryResponse.status, retryErr);
            return Response.json({ error: 'Failed to cancel subscription' }, { status: retryResponse.status });
          }
        } else {
          return Response.json({ error: 'Failed to cancel subscription' }, { status: response.status });
        }
      }

      // Update user subscription status
      await base44.asServiceRole.entities.User.update(user.id, {
        subscription_status: immediate ? 'canceled' : 'canceled',
      });

      if (immediate) {
        await base44.asServiceRole.entities.User.update(user.id, { plan: 'free' });
      }

      // Audit log
      try {
        await base44.asServiceRole.entities.AuditLog.create({
          user_id: user.id,
          user_email: user.email,
          user_name: user.full_name,
          action: 'subscription_cancelled_by_user',
          entity_type: 'Subscription',
          entity_id: user.subscription_id,
          details: `User cancelled subscription (immediate: ${immediate})`,
        });
      } catch (e) {
        console.error("Failed to create audit log:", e);
      }

      return Response.json({ success: true, immediate });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('manage-subscription error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});