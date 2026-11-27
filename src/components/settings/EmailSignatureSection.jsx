import { useState, useEffect } from "react";
import { PenLine, Loader2, Check } from "lucide-react";
import { loadEmailSignature, saveEmailSignature } from "@/lib/emailSignature";
import RichTextEditor from "@/components/RichTextEditor";

export default function EmailSignatureSection() {
  const [signature, setSignature] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadEmailSignature().then(sig => { setSignature(sig || ""); setLoading(false); });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    await saveEmailSignature(signature);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  if (loading) return <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading signature...</div>;

  return (
    <div className="border border-border rounded-xl p-4 space-y-3">
      <div className="flex items-center gap-2">
        <PenLine className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-semibold">Email Signature</h3>
      </div>
      <p className="text-xs text-muted-foreground">This signature is automatically appended to the bottom of every email you send from the Communication Hub and workflows.</p>
      <RichTextEditor value={signature} onChange={setSignature} placeholder="Your name, title, company, phone, website..." minHeight={100} className="border border-border rounded-lg overflow-hidden" />
      <div className="flex items-center gap-2">
        <button onClick={handleSave} disabled={saving} className="px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center gap-2">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : saved ? <Check className="w-3.5 h-3.5" /> : null}
          {saving ? "Saving..." : saved ? "Saved!" : "Save Signature"}
        </button>
      </div>
    </div>
  );
}