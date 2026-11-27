import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Check, AlertCircle } from "lucide-react";

// Public OAuth callback for Google Business Profile. Receives ?code=...,
// exchanges it for tokens via the backend function, then closes itself.
export default function GoogleBusinessCallback() {
  const [state, setState] = useState("loading"); // loading | success | error
  const [message, setMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const err = params.get("error");
    if (err) { setState("error"); setMessage(err); return; }
    if (!code) { setState("error"); setMessage("No authorization code received."); return; }
    base44.functions.invoke("googleBusinessProfile", { action: "exchange", code })
      .then(() => {
        setState("success");
        setMessage("Google Business Profile connected!");
        setTimeout(() => { try { window.close(); } catch (e) {} }, 1500);
      })
      .catch((e) => {
        setState("error");
        setMessage(e?.response?.data?.error || e?.message || "Could not complete authorization.");
      });
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="max-w-md w-full bg-card border border-border rounded-2xl p-8 text-center shadow-sm">
        {state === "loading" && <><Loader2 className="w-8 h-8 animate-spin text-primary mx-auto mb-3" /><p className="text-sm text-muted-foreground">Connecting your Google Business Profile…</p></>}
        {state === "success" && <><div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-3"><Check className="w-6 h-6 text-green-600" /></div><p className="font-semibold">{message}</p><p className="text-xs text-muted-foreground mt-1">You can close this tab.</p></>}
        {state === "error" && <><div className="w-12 h-12 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-3"><AlertCircle className="w-6 h-6 text-red-600" /></div><p className="font-semibold">Authorization failed</p><p className="text-xs text-muted-foreground mt-1 break-words">{message}</p></>}
      </div>
    </div>
  );
}