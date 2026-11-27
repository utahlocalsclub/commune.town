import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function ThankYou() {
  const [status, setStatus] = useState("pending");

  useEffect(() => {
    // Poll user data to check if plan has been updated
    let attempts = 0;
    const interval = setInterval(async () => {
      attempts++;
      try {
        const user = await base44.auth.me();
        if (user?.plan && user.plan !== "free") {
          setStatus("active");
          clearInterval(interval);
        }
      } catch {}
      if (attempts > 12) {
        setStatus("timeout");
        clearInterval(interval);
      }
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/30 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-card rounded-3xl border border-border shadow-xl p-8 text-center space-y-6">
        {status === "pending" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
            </div>
            <div>
              <h1 className="text-2xl font-syne font-bold">Confirming your payment…</h1>
              <p className="text-muted-foreground mt-2 text-sm">We're activating your subscription. This usually takes a few seconds.</p>
            </div>
          </>
        )}

        {status === "active" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8 text-green-600" />
            </div>
            <div>
              <h1 className="text-2xl font-syne font-bold">You're all set! 🎉</h1>
              <p className="text-muted-foreground mt-2 text-sm">Your subscription is now active. Welcome to the Commune.town family!</p>
            </div>
            <Link to="/" className="inline-flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-xl font-medium hover:bg-primary/90">
              <Sparkles className="w-5 h-5" /> Go to Dashboard
            </Link>
          </>
        )}

        {status === "timeout" && (
          <>
            <div className="w-16 h-16 rounded-2xl bg-green-100 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8 text-green-600" />
            </div>
            <div>
              <h1 className="text-2xl font-syne font-bold">Payment received!</h1>
              <p className="text-muted-foreground mt-2 text-sm">Your subscription is being processed. If you don't see your plan updated within a few minutes, try refreshing the page.</p>
            </div>
            <Link to="/" className="inline-flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-xl font-medium hover:bg-primary/90">
              Go to Dashboard
            </Link>
          </>
        )}
      </div>
    </div>
  );
}