import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { X, Check, AlertTriangle, CreditCard, Shield, Gift } from "lucide-react";

export default function PlanCheckoutModal({ plan, annual, onClose, onConfirm }) {
  const [agreed, setAgreed] = useState(false);
  const [step, setStep] = useState("terms"); // terms | payment
  const [cardNumber, setCardNumber] = useState("");
  const [expiry, setExpiry] = useState("");
  const [cvc, setCvc] = useState("");
  const [name, setName] = useState("");
  const [processing, setProcessing] = useState(false);

  const price = annual ? plan.annualPrice : plan.monthlyPrice;
  const totalAnnual = price * 12;
  const cancelFee = annual ? 0 : Math.round(totalAnnual * 0.5);

  const handleConfirm = async () => {
    if (!cardNumber || !expiry || !cvc || !name) return;
    setProcessing(true);
    await new Promise(r => setTimeout(r, 1200)); // simulate processing

    // Process referral commission
    try {
      const price = annual ? plan.annualPrice : plan.monthlyPrice;
      const totalAmount = annual ? price * 12 : price;
      await base44.functions.invoke("referralProcessing", {
        action: "process_referral",
        plan_key: plan.key,
        amount: totalAmount,
        is_annual: annual
      });
    } catch (e) {
      console.error("Referral processing failed:", e);
    }

    setProcessing(false);
    onConfirm(plan, annual);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div>
            <h2 className="font-syne font-bold text-lg">Upgrade to {plan.name}</h2>
            <p className="text-sm text-muted-foreground">${price}/mo · {annual ? "Billed annually" : "Monthly commitment plan"}</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-lg"><X className="w-4 h-4" /></button>
        </div>

        {step === "terms" && (
          <div className="p-5 space-y-5">
            {/* Commitment terms */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-amber-700 font-semibold">
                <AlertTriangle className="w-4 h-4" />
                12-Month Commitment Agreement
              </div>
              <ul className="space-y-2 text-sm text-amber-800">
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 text-amber-500">•</span>
                  You are signing up for a <strong>12-month subscription plan</strong> billed {annual ? "annually upfront" : "monthly"}.
                </li>
                {annual ? (
                  <li className="flex items-start gap-2">
                    <span className="mt-0.5 text-amber-500">•</span>
                    You pay <strong>${totalAnnual}/year</strong> upfront. No cancellation fee — you've already paid in full.
                  </li>
                ) : (
                  <>
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5 text-amber-500">•</span>
                      You will be billed <strong>${price}/month</strong> for 12 months.
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="mt-0.5 text-amber-500">•</span>
                      If you cancel before your 12-month term ends, an <strong>early termination fee of 50% of the remaining balance</strong> applies (up to <strong>${cancelFee}</strong> max).
                    </li>
                  </>
                )}
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 text-amber-500">•</span>
                  After 12 months, your plan continues month-to-month and can be cancelled anytime with no fee.
                </li>
                <li className="flex items-start gap-2">
                  <span className="mt-0.5 text-amber-500">•</span>
                  By proceeding, you agree to these terms and authorize recurring charges.
                </li>
              </ul>
            </div>

            {/* What you get */}
            <div>
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">What's included</p>
              <ul className="space-y-1.5">
                {plan.features.map(f => (
                  <li key={f} className="flex items-center gap-2 text-sm">
                    <Check className="w-3.5 h-3.5 text-green-500 flex-shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
            </div>

            {/* Agree checkbox */}
            <label className="flex items-start gap-3 cursor-pointer group">
              <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors ${agreed ? "bg-primary border-primary" : "border-border group-hover:border-primary/50"}`}
                onClick={() => setAgreed(a => !a)}>
                {agreed && <Check className="w-3 h-3 text-white" />}
              </div>
              <span className="text-sm text-muted-foreground leading-relaxed">
                I understand and agree to the 12-month commitment terms, including the early termination fee policy.
              </span>
            </label>

            <button
              disabled={!agreed}
              onClick={() => setStep("payment")}
              className="w-full py-3 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 disabled:opacity-40 transition-all"
            >
              Continue to Payment →
            </button>
          </div>
        )}

        {step === "payment" && (
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
              <Shield className="w-4 h-4 text-green-500" />
              Secure payment · SSL encrypted
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">Name on Card</label>
              <input value={name} onChange={e => setName(e.target.value)} placeholder="Jane Smith"
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div>
              <label className="text-xs font-medium text-muted-foreground block mb-1">Card Number</label>
              <input value={cardNumber} onChange={e => setCardNumber(e.target.value.replace(/\D/g, "").slice(0, 16))}
                placeholder="1234 5678 9012 3456"
                className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">Expiry</label>
                <input value={expiry} onChange={e => setExpiry(e.target.value)} placeholder="MM/YY"
                  className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground block mb-1">CVC</label>
                <input value={cvc} onChange={e => setCvc(e.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="123"
                  className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
              </div>
            </div>

            <div className="bg-muted/50 rounded-xl p-3 text-sm space-y-1">
              <div className="flex justify-between"><span className="text-muted-foreground">Plan</span><span className="font-medium">{plan.name}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Billing</span><span className="font-medium">{annual ? `$${totalAnnual}/yr` : `$${price}/mo`}</span></div>
              <div className="flex justify-between font-semibold border-t border-border pt-1 mt-1">
                <span>Due today</span><span className="text-primary">${annual ? totalAnnual : price}</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button onClick={() => setStep("terms")} className="px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Back</button>
              <button
                onClick={handleConfirm}
                disabled={!cardNumber || !expiry || !cvc || !name || processing}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-primary text-white rounded-xl font-medium hover:bg-primary/90 disabled:opacity-50 transition-all"
              >
                <CreditCard className="w-4 h-4" />
                {processing ? "Processing..." : `Pay $${annual ? totalAnnual : price} ${annual ? "now" : "/mo"}`}
              </button>
            </div>
            <p className="text-xs text-center text-muted-foreground">Note: Payment processing integration coming soon. Contact us to complete your upgrade.</p>
          </div>
        )}
      </div>
    </div>
  );
}