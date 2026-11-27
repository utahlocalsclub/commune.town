import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const WIX_API_KEY = Deno.env.get("WIX_PAYMENTS_API_KEY");
const WIX_SITE_ID = Deno.env.get("WIX_PAYMENTS_SITE_ID");

async function verifyWebhookJWT(token, publicKey) {
  if (!publicKey) throw new Error("Missing WIX_PAYMENTS_WEBHOOK_PUBLIC_KEY");
  const { jwtVerify, importSPKI } = await import('npm:jose@5.9.6');

  let key = publicKey.trim();
  if (!key.includes("-----BEGIN")) {
    key = `-----BEGIN PUBLIC KEY-----\n${key}\n-----END PUBLIC KEY-----`;
  }

  const importedKey = await importSPKI(key, 'RS256');
  const { payload: rawPayload } = await jwtVerify(token, importedKey, { algorithms: ['RS256'] });
  return rawPayload;
}

// Map plan names from checkout to plan keys
function planNameToKey(name) {
  const n = (name || "").toLowerCase();
  if (n.includes("bronze")) return "starter";
  if (n.includes("silver")) return "pro";
  if (n.includes("gold")) return "unlimited";
  if (n.includes("team")) return "team";
  return "free";
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const webhookBody = await req.text();

    const publicKey = Deno.env.get("WIX_PAYMENTS_WEBHOOK_PUBLIC_KEY");
    if (!publicKey) {
      console.error("Missing WIX_PAYMENTS_WEBHOOK_PUBLIC_KEY");
      return Response.json({ error: "Webhook key not configured" }, { status: 500 });
    }

    // Step 1: Verify JWT signature
    let rawPayload;
    try {
      rawPayload = await verifyWebhookJWT(webhookBody, publicKey);
    } catch (e) {
      console.error("JWT verification failed:", e.message);
      return Response.json({ error: "Invalid signature" }, { status: 401 });
    }

    // Step 2: Parse double-nested JSON
    const event = typeof rawPayload.data === "string" ? JSON.parse(rawPayload.data) : rawPayload.data;
    const eventData = typeof event.data === "string" ? JSON.parse(event.data) : event.data;

    const eventType = event.eventType;

    // ── ORDER APPROVED ──────────────────────────────────
    if (eventType === "wix.ecom.v1.order_approved") {
      const order = eventData.actionEvent.body.order;
      const checkoutId = order.checkoutId;
      const buyerEmail = order.buyerInfo?.email;
      const totalAmount = order.priceSummary?.total?.amount;
      const lineItems = order.lineItems || [];

      console.log(`Order approved: checkoutId=${checkoutId}, email=${buyerEmail}, total=${totalAmount}`);

      // Find user by email (the buyer-typed email — but we match our stored user)
      const users = await base44.asServiceRole.entities.User.list("-created_date", 500);
      const buyer = (users || []).find(u => u.email === buyerEmail);

      if (!buyer) {
        console.log(`No user found for email ${buyerEmail}, skipping activation`);
        return Response.json({ success: true, message: "User not found" });
      }

      // Process each subscription line item
      for (const lineItem of lineItems) {
        const planName = lineItem.productName?.original || "Unknown";
        const subscriptionId = lineItem.subscriptionInfo?.id;
        const planKey = planNameToKey(planName);

        console.log(`Line item: ${planName} → ${planKey}, subscriptionId: ${subscriptionId}`);

        // Activate the user's subscription
        const updateData = {
          plan: planKey,
          subscription_status: subscriptionId ? "active" : "active",
          checkout_id: checkoutId,
        };
        if (subscriptionId) updateData.subscription_id = subscriptionId;

        await base44.asServiceRole.entities.User.update(buyer.id, updateData);
        console.log(`User ${buyer.email} plan activated: ${planKey}`);

        // Process referral commission
        if (buyer.referred_by) {
          try {
            const amount = parseFloat(totalAmount || "0");
            const referrerTeams = await base44.asServiceRole.entities.Team.filter({ referral_code: buyer.referred_by });
            let referrerId = null;
            let isTeamReferral = false;

            if (referrerTeams && referrerTeams.length > 0) {
              referrerId = referrerTeams[0].team_lead_id;
              isTeamReferral = true;
            } else {
              const referrer = (users || []).find(u => u.referral_code === buyer.referred_by);
              if (referrer) referrerId = referrer.id;
            }

            if (referrerId) {
              const commissionRate = isTeamReferral ? 0.50 : 0.30;
              const commission = Math.round(amount * commissionRate * 100) / 100;

              await base44.asServiceRole.entities.Referral.create({
                referrer_id: referrerId,
                referral_code: buyer.referred_by,
                referred_email: buyerEmail,
                referred_user_id: buyer.id,
                status: "paid",
                plan_purchased: planKey,
                commission_amount: commission,
                paid_out: false,
              });
              console.log(`Commission of $${commission} recorded for referrer ${referrerId}`);

              // Check if personal referrer now has 4+ → free plan
              if (!isTeamReferral) {
                const allReferrals = await base44.asServiceRole.entities.Referral.filter({ referrer_id: referrerId, status: "paid" });
                if (allReferrals && allReferrals.length >= 4) {
                  const referrer = (users || []).find(u => u.id === referrerId);
                  if (referrer) {
                    await base44.asServiceRole.entities.User.update(referrerId, { plan: "free", plan_expires_at: null });
                    console.log(`Referrer ${referrerId} reached 4 referrals — plan set to free`);
                  }
                }
              }
            }
          } catch (e) {
            console.error("Failed to process referral commission:", e);
          }
        }

        // Audit log
        try {
          await base44.asServiceRole.entities.AuditLog.create({
            user_id: buyer.id,
            user_email: buyer.email,
            user_name: buyer.full_name,
            action: "subscription_activated",
            entity_type: "Subscription",
            entity_id: subscriptionId || checkoutId,
            details: `Plan activated: ${planKey} (${planName}), amount: $${totalAmount}`,
          });
        } catch (e) {
          console.error("Failed to create audit log:", e);
        }
      }

      return Response.json({ success: true });
    }

    // ── SUBSCRIPTION CANCELED / EXPIRED ─────────────────
    if (eventType === "wix.ecom.subscription_contracts.v1.subscription_contract_canceled" ||
        eventType === "wix.ecom.subscription_contracts.v1.subscription_contract_expired") {
      const subscriptionContract = eventData.actionEvent.body.subscriptionContract;
      const subscriptionId = subscriptionContract.id;
      const isCanceled = eventType.includes("canceled");

      console.log(`Subscription ${isCanceled ? "canceled" : "expired"}: ${subscriptionId}`);

      // Find user by subscription_id and downgrade
      try {
        const users = await base44.asServiceRole.entities.User.list("-created_date", 500);
        const subscriber = (users || []).find(u => u.subscription_id === subscriptionId);

        if (subscriber) {
          await base44.asServiceRole.entities.User.update(subscriber.id, {
            plan: "free",
            subscription_status: isCanceled ? "canceled" : "expired",
          });
          console.log(`User ${subscriber.email} downgraded to free plan`);

          await base44.asServiceRole.entities.AuditLog.create({
            user_id: subscriber.id,
            user_email: subscriber.email,
            user_name: subscriber.full_name,
            action: "subscription_cancelled",
            entity_type: "Subscription",
            entity_id: subscriptionId,
            details: `Subscription ${isCanceled ? "cancelled" : "expired"} — plan reverted to free`,
          });
        } else {
          console.log(`No user found with subscription_id ${subscriptionId}`);
        }
      } catch (e) {
        console.error("Failed to process subscription cancellation:", e);
      }

      return Response.json({ success: true });
    }

    console.log("Unknown webhook event type:", eventType);
    return Response.json({ success: true, message: "Unknown event type" });
  } catch (error) {
    console.error("wix-payments-webhook error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});