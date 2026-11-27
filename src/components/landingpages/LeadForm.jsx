import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, CheckCircle2 } from "lucide-react";

// Public lead-capture form on a landing page. Submits through the public
// backend function so anonymous visitors can sign up.
export default function LeadForm({ slug, accent, data = {}, preview = false }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", company: "", notes: "" });
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (preview) return;
    if (!form.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
      setError("Please enter a valid email address.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await base44.functions.invoke("landingPagePublic", { action: "lead", slug, ...form });
      setDone(true);
    } catch (err) {
      setError(err?.response?.data?.error || "Something went wrong — please try again.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <CheckCircle2 className="w-12 h-12" style={{ color: accent }} />
        <p className="font-semibold text-lg">Thank you!</p>
        <p className="text-sm text-muted-foreground">Your info is in — we'll be in touch shortly.</p>
      </div>
    );
  }

  const input = "w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  // Form fields are editable in the section editor — anything not explicitly
  // turned off shows (phone/company/notes default on).
  const showPhone = data.show_phone !== false;
  const showCompany = data.show_company !== false;
  const showNotes = data.show_notes !== false;

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className={`gap-3 ${showPhone || showCompany ? "grid sm:grid-cols-2" : ""}`}>
        <input value={form.name} onChange={e => set("name", e.target.value)} placeholder={data.name_placeholder || "Your name"} className={input} />
        <input type="email" value={form.email} onChange={e => set("email", e.target.value)} placeholder={data.email_placeholder || "Email *"} className={input} />
        {showPhone && <input value={form.phone} onChange={e => set("phone", e.target.value)} placeholder={data.phone_placeholder || "Phone (optional)"} className={input} />}
        {showCompany && <input value={form.company} onChange={e => set("company", e.target.value)} placeholder={data.company_placeholder || "Company (optional)"} className={input} />}
      </div>
      {showNotes && <textarea value={form.notes} onChange={e => set("notes", e.target.value)} rows={3} placeholder={data.notes_placeholder || "Anything you'd like us to know? (optional)"} className={input} />}
      {error && <p className="text-xs text-destructive">{error}</p>}
      <button type="submit" disabled={sending}
        className="w-full py-3 rounded-xl font-semibold text-white disabled:opacity-50" style={{ background: accent }}>
        {sending ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : (data.button_text || "Send")}
      </button>
      {preview && <p className="text-[11px] text-muted-foreground text-center">Preview — the live form delivers leads straight to your CRM.</p>}
    </form>
  );
}