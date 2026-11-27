import { useState } from "react";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Shown under the email field when the address bounced (returned to sender).
// Lets the AI search for a working address right from the contact card.
export default function BadEmailNotice({ form, contactId, onUpdated }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const status = form.email_fix_status;
  if (!contactId || !["needs_fix", "not_found"].includes(status)) return null;

  const findWithAI = async () => {
    setBusy(true); setMsg("");
    try {
      const res = await base44.functions.invoke("findCorrectEmails", { contactId, aiFind: true });
      const r = res.data?.results?.[0];
      setMsg(r?.email ? `Found ${r.email}, saved and workflows restarted.` : "AI couldn't find a working address. Type the right one in the email field.");
      const fresh = await base44.entities.Contact.get(contactId);
      onUpdated(fresh);
    } catch (e) {
      setMsg(e?.response?.data?.error || "Search failed, try again.");
    } finally { setBusy(false); }
  };

  // User typed a different address in the email field: confirm it as the fix
  // so the comm error clears and stopped workflows resume.
  const typedNew = !!form.email && !(form.bounced_emails || []).map(e => e.toLowerCase()).includes(form.email.trim().toLowerCase());
  const saveTyped = async () => {
    setBusy(true); setMsg("");
    try {
      await base44.functions.invoke("findCorrectEmails", { contactId, manualEmail: form.email.trim() });
      onUpdated(await base44.entities.Contact.get(contactId));
    } catch (e) {
      setMsg(e?.response?.data?.error || "Couldn't save, try again.");
    } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 px-2.5 py-1.5 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-400">
      <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
      <span className="flex-1 min-w-0">
        Email bounced (returned to sender). Automated emails are stopped.
        {status === "not_found" && " AI couldn't find a new one yet."}
        {msg && <span className="block font-medium">{msg}</span>}
      </span>
      {typedNew && (
        <button onClick={saveTyped} disabled={busy} className="px-2 py-1 bg-emerald-600 text-white rounded-md font-medium hover:bg-emerald-700 disabled:opacity-50">
          Use {form.email.trim()} as the new email
        </button>
      )}
      <button onClick={findWithAI} disabled={busy} className="flex items-center gap-1 px-2 py-1 bg-red-600 text-white rounded-md font-medium hover:bg-red-700 disabled:opacity-50">
        {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />} Find new email with AI
      </button>
    </div>
  );
}