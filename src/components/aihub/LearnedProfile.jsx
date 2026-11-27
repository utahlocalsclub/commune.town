import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Trash2, Loader2, UserRound, Save } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";

const SOURCE_LABELS = { gmail: "Gmail", facebook: "Facebook", googledocs: "Google Docs", googlecalendar: "Calendar" };
const EDITABLE_FIELDS = [
  { key: "communication_style", label: "Communication style", ph: "How you talk to people — tone, formality, warmth…" },
  { key: "writing_habits", label: "Writing habits", ph: "Greetings, sign-offs, phrases you actually use…" },
  { key: "business_summary", label: "Your business", ph: "What your business is and does…" },
  { key: "brand_voice", label: "Brand voice", ph: "How you present yourself publicly…" },
];

// What Naomi has learned — every fact is visible, editable, and deletable.
export default function LearnedProfile({ profile, reload }) {
  const { toast } = useToast();
  const [drafts, setDrafts] = useState(() => Object.fromEntries(EDITABLE_FIELDS.map(f => [f.key, profile[f.key] || ""])));
  const [saving, setSaving] = useState(false);

  const saveField = async (key) => {
    if (drafts[key] === (profile[key] || "")) return;
    setSaving(true);
    try {
      await base44.entities.AutonomyProfile.update(profile.id, { [key]: drafts[key] });
      toast({ title: "Saved" });
      await reload();
    } catch (e) {
      toast({ title: "Could not save", description: e.message, variant: "destructive" });
    } finally { setSaving(false); }
  };

  const deleteFact = async (entryId) => {
    try {
      const log = (profile.learning_log || []).filter(l => l.id !== entryId);
      await base44.entities.AutonomyProfile.update(profile.id, { learning_log: log });
      await reload();
    } catch (e) {
      toast({ title: "Could not delete", description: e.message, variant: "destructive" });
    }
  };

  const deleteEverything = async () => {
    if (!confirm("Delete EVERYTHING Naomi has learned about you? This can't be undone.")) return;
    try {
      await base44.entities.AutonomyProfile.delete(profile.id);
      toast({ title: "Everything forgotten", description: "Naomi starts fresh — your autonomy level resets too." });
      await reload();
    } catch (e) {
      toast({ title: "Could not delete", description: e.message, variant: "destructive" });
    }
  };

  const facts = profile.learning_log || [];

  return (
    <section>
      <div className="flex items-center justify-between mb-1">
        <h3 className="font-syne font-bold">What Naomi knows about you</h3>
        {saving && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
      </div>
      <p className="text-xs text-muted-foreground mb-3">Private to you. Edit or delete anything — disconnecting an account stops future learning.</p>

      <div className="grid md:grid-cols-2 gap-3">
        {EDITABLE_FIELDS.map(f => (
          <div key={f.key} className="bg-card rounded-2xl border border-border p-3">
            <div className="flex items-center justify-between mb-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{f.label}</p>
              <button onClick={() => saveField(f.key)} className="flex items-center gap-1 text-[11px] text-primary hover:underline">
                <Save className="w-3 h-3" /> Save
              </button>
            </div>
            <textarea value={drafts[f.key]} onChange={e => setDrafts(d => ({ ...d, [f.key]: e.target.value }))} onBlur={() => saveField(f.key)}
              placeholder={f.ph} rows={3}
              className="w-full text-sm bg-background border border-border rounded-lg px-2.5 py-2 resize-none focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
        ))}
      </div>

      {/* Relationships & projects */}
      <div className="grid md:grid-cols-2 gap-3 mt-3">
        <div className="bg-card rounded-2xl border border-border p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Key relationships</p>
          {(profile.relationships || []).length === 0
            ? <p className="text-xs text-muted-foreground italic">Learned as you connect accounts.</p>
            : <div className="flex flex-wrap gap-1.5">
              {(profile.relationships || []).map((r, i) => (
                <span key={i} className="px-2 py-1 bg-muted rounded-full text-[11px] font-medium" title={r.context}>{r.name}</span>
              ))}
            </div>}
        </div>
        <div className="bg-card rounded-2xl border border-border p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Ongoing projects</p>
          {(profile.ongoing_projects || []).length === 0
            ? <p className="text-xs text-muted-foreground italic">Learned as you connect accounts.</p>
            : <ul className="space-y-1">
              {(profile.ongoing_projects || []).map((p, i) => (
                <li key={i} className="text-xs"><span className="font-medium">{p.name}</span> <span className="text-muted-foreground">— {p.summary}</span></li>
              ))}
            </ul>}
        </div>
      </div>

      {/* Individual learned facts */}
      <div className="bg-card rounded-2xl border border-border p-3 mt-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2">Everything learned ({facts.length})</p>
        {facts.length === 0
          ? <p className="text-xs text-muted-foreground italic flex items-center gap-1.5"><UserRound className="w-3.5 h-3.5" /> Nothing learned yet — connect an account above and hit Learn.</p>
          : <ul className="divide-y divide-border">
            {facts.map(f => (
              <li key={f.id} className="flex items-start justify-between gap-2 py-2">
                <div className="min-w-0">
                  <p className="text-xs">{f.text}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5">{SOURCE_LABELS[f.source] || f.source} · {new Date(f.timestamp).toLocaleDateString()}</p>
                </div>
                <button onClick={() => deleteFact(f.id)} className="p-1 text-muted-foreground hover:text-destructive flex-shrink-0" title="Delete this fact"><Trash2 className="w-3.5 h-3.5" /></button>
              </li>
            ))}
          </ul>}
      </div>

      <div className="flex items-center justify-between mt-4 px-1">
        <p className="text-[11px] text-muted-foreground">Privacy: everything here is visible only to you.</p>
        <button onClick={deleteEverything} className="text-xs text-destructive hover:underline">Delete everything Naomi has learned</button>
      </div>
    </section>
  );
}