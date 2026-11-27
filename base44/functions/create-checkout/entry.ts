import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

const WIX_API_KEY = Deno.env.get("WIX_PAYMENTS_API_KEY");
const WIX_SITE_ID = Deno.env.get("WIX_PAYMENTS_SITE_ID");

const PLAN_MAP = {
  free: { name: "Free Plan", price: "0" },
  starter: { name: "Bronze Plan", price: "20" },
  pro: { name: "Silver Plan", price: "49" },
  unlimited: { name: "Gold Plan", price: "99" },
  team: { name: "Team Plan", price: "499" },
};

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const body = await req.json();
    const { plan_key, billing_cycle } = body;

    if (!plan_key || !PLAN_MAP[plan_key]) {
      return Response.json({ error: "Invalid plan key" }, { status: 400 });
    }

    const plan = PLAN_MAP[plan_key];
    if (plan.price === "0") {
      return Response.json({ error: "Free plan does not require checkout" }, { status: 400 });
    }

    // Validate minimum charge amount ($0.50)
    if (parseFloat(plan.price) < 0.50) {
      return Response.json({ error: "Minimum charge amount is $0.50" }, { status: 400 });
    }

    // Get user email (optional for public apps, but we'll use it if available)
    let userEmail = body.email;
    try {
      const user = await base44.auth.me();
      if (user?.email) userEmail = user.email;
    } catch {}

    const origin = req.headers.get("Origin") || "https://app.example.com";

    // Build cart item
    const isAnnual = billing_cycle === "annual";
    const price = isAnnual ? (parseFloat(plan.price) * 12).toString() : plan.price;

    const item = {
      name: `${plan.name} - ${isAnnual ? "Annual" : "Monthly"}`,
      quantity: 1,
      price: price,
      subscriptionInfo: {
        subscriptionSettings: {
          frequency: isAnnual ? "YEAR" : "MONTH",
          autoRenewal: true,
        },
        title: `${plan.name} (${isAnnual ? "Annual" : "Monthly"})`,
        description: `Commune.town ${plan.name} subscription, billed ${isAnnual ? "annually" : "monthly"}.`,
      },
    };

    const customerInfo = {};
    if (userEmail) customerInfo.email = userEmail;

    const requestBody = {
      cart: {
        items: [item],
        customerInfo: Object.keys(customerInfo).length > 0 ? customerInfo : undefined,
      },
      callbackUrls: {
        postFlowUrl: origin,
        thankYouPageUrl: `${origin}/thank-you`,
      },
    };

    console.log("Creating Wix checkout for plan:", plan_key, "billing:", billing_cycle);

    const response = await fetch(
      "https://www.wixapis.com/payments/platform/v1/checkout-sessions/construct",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": WIX_API_KEY,
          "wix-site-id": WIX_SITE_ID,
        },
        body: JSON.stringify(requestBody),
      }
    );

    if (!response.ok) {
      const errText = await response.text();
      console.error("Wix checkout error:", response.status, errText);
      let errMsg = "Failed to create checkout session";
      try {
        const errJson = JSON.parse(errText);
        errMsg = errJson?.details?.applicationError?.description || errJson?.message || errMsg;
      } catch {}
      return Response.json({ error: errMsg }, { status: response.status });
    }

    const data = await response.json();
    const checkoutSession = data.checkoutSession;

    // Store checkout_id on the user for webhook correlation
    if (userEmail) {
      try {
        const users = await base44.asServiceRole.entities.User.list("-created_date", 500);
        const buyer = (users || []).find(u => u.email === userEmail);
        if (buyer) {
          await base44.asServiceRole.entities.User.update(buyer.id, {
            checkout_id: checkoutSession.id,
            subscription_status: "pending",
          });
          console.log(`Stored checkout_id ${checkoutSession.id} for user ${buyerEmail}`);
        }
      } catch (e) {
        console.error("Failed to store checkout record:", e);
      }
    }

    return Response.json({
      redirect_url: checkoutSession.redirectUrl,
      checkout_id: checkoutSession.id,
    });
  } catch (error) {
    console.error("create-checkout error:", error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});