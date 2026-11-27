import { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";

const LABEL = { needs_fix: "needs a new one", not_found: "not found, fix by hand" };

// One contact with a bad email and/or phone. Anything the AI couldn't find
// gets a box to type the right email or number by hand.
export default function BadEmailRow({ contact, onFixed }) {
  const [value, setValue] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const badEmail = ["needs_fix", "not_found"].includes(contact.email_fix_status);
  const badPhone = ["needs_fix", "not_found"].includes(contact.phone_fix_status);
  const notFound = contact.email_fix_status === "not_found" || contact.phone_fix_status === "not_found";

  const save = async () => {
    setSaving(true); setError("");
    try {
      const res = await base44.functions.invoke("findCorrectEmails", { contactId: contact.id, manualEmail: value });
      setValue("");
      onFixed(res.data.results?.[0]);
    } catch (e) {
      setError(e?.response?.data?.error || "Couldn't save");
    } finally { setSaving(false); }
  };

  return (
    <div className="px-3 py-2.5 border-b border-border last:border-b-0">
      <Link to={`/add-lead?id=${contact.id}`} className="text-sm font-medium hover:underline truncate block">{contact.name}</Link>
      {badEmail && (
        <p className="text-xs text-muted-foreground truncate">
          Email: {(contact.bounced_emails || []).join(", ") || contact.email} · <span className={contact.email_fix_status === "not_found" ? "text-amber-700" : "text-red-600"}>{LABEL[contact.email_fix_status]}</span>
        </p>
      )}
      {badPhone && (
        <p className="text-xs text-muted-foreground truncate">
          Phone: {(contact.bad_phones || []).join(", ")} · <span className={contact.phone_fix_status === "not_found" ? "text-amber-700" : "text-red-600"}>{LABEL[contact.phone_fix_status]}</span>
        </p>
      )}
      {notFound && (
        <div className="flex gap-2 mt-2">
          <input value={value} onChange={e => setValue(e.target.value)} placeholder="Type the correct email or phone" className="flex-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" />
          <button onClick={save} disabled={!value || saving} className="flex items-center gap-1 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium disabled:opacity-50">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Save
          </button>
        </div>
      )}
      {error && <p className="text-xs text-destructive mt-1">{error}</p>}
    </div>
  );
}