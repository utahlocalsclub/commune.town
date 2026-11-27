import { useState } from "react";
import { X, Loader2, MessageCircle } from "lucide-react";
import AIAssistBar from "@/components/ai/AIAssistBar";
import VoiceInput from "@/components/VoiceInput";

export default function TextTemplateComposeModal({ template, onSave, onClose }) {
  const [name, setName] = useState(template?.name || "");
  const [body, setBody] = useState(template?.body || "");
  const [tags, setTags] = useState(template?.tags || []);
  const [tagInput, setTagInput] = useState("");
  const [saving, setSaving] = useState(false);

  const addTag = (e) => {
    if ((e.key === "Enter" || e.key === ",") && tagInput.trim()) {
      e.preventDefault();
      const t = tagInput.trim().replace(/^#/, "");
      if (!tags.includes(t)) setTags([...tags, t]);
      setTagInput("");
    }
  };

  const handleSave = async () => {
    if (!name.trim() || !body.trim()) return;
    setSaving(true);
    await onSave({ id: template?.id, name: name.trim(), body: body.trim(), channel: "text", tags, subject: "", attachments: [] });
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-lg border border-border overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2"><MessageCircle className="w-5 h-5 text-cyan-600" /> {template?.id ? "Edit Text Template" : "New Text Template"}</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-3">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Name</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Quick follow-up" className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Message</label>
            <div className="relative">
              <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={6} placeholder="Hi {{first_name}}, following up on our conversation..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y" />
              <VoiceInput onTranscript={t => setBody(b => b + t)} className="absolute right-1.5 bottom-1.5 bg-card/80 rounded-lg p-1" title="Dictate message" />
            </div>
            <div className="mt-1.5"><AIAssistBar value={body} onApply={setBody} format="plain" kind="text message" compact /></div>
            <p className="text-[10px] text-muted-foreground mt-1">Merge tags like {"{{first_name}}"} are replaced when sent. Keep it short — SMS length.</p>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Tags</label>
            <div className="flex flex-wrap gap-1 mb-1.5">
              {tags.map((t) => (
                <span key={t} className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded-full flex items-center gap-1">#{t}<button onClick={() => setTags(tags.filter((x) => x !== t))} className="hover:text-destructive">×</button></span>
              ))}
            </div>
            <input value={tagInput} onChange={(e) => setTagInput(e.target.value)} onKeyDown={addTag} placeholder="Type tag..." className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20" />
          </div>
        </div>
        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-lg border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleSave} disabled={saving || !name.trim() || !body.trim()} className="flex-1 px-4 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <MessageCircle className="w-4 h-4" />} Save Template
          </button>
        </div>
      </div>
    </div>
  );
}