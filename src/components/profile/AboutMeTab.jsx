import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Loader2, Save, Sparkles, User as UserIcon } from "lucide-react";

const TEXTAREA_FIELDS = [
  { key: "goals", label: "What are you trying to achieve?", ph: "e.g. Grow my HVAC business to 20 installs a month, spend less time chasing leads…" },
  { key: "problems", label: "What do you feel your problems are?", ph: "e.g. I forget to follow up, my pipeline is messy, I hate writing emails…" },
  { key: "needs_help", label: "What do you need help with on Commune.town?", ph: "e.g. Teach me the Call List, set up my follow-up workflows, train Naomi on my business…" },
];

/**
 * About Me — the new landing tab of your Profile. Your name, contact info, and
 * a nickname the AIs will call you (instead of your username). The AI-learned
 * section shows what your AIs have picked up about you, and your goals and
 * problems are remembered by every AI so they can actually help you be your
 * best self.
 */
export default function AboutMeTab() {
  const { user } = useAuth();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const [aiProfile, setAiProfile] = useState(null);

  useEffect(() => {
    base44.auth.me().then(me => {
      setForm({
        nickname: me?.nickname || "",
        phone: me?.phone || "",
        street: me?.street || "",
        city: me?.city || "",
        state: me?.state || "",
        zip: me?.zip || "",
        goals: me?.goals || "",
        problems: me?.problems || "",
        needs_help: me?.needs_help || "",
      });
    }).catch(() => setForm({ nickname: "", phone: "", street: "", city: "", state: "", zip: "", goals: "", problems: "", needs_help: "" }));
    base44.functions.invoke("teamManagement", { action: "get_ai_profile", agent_name: "naomi" })
      .then(res => setAiProfile(res.data?.profile || null))
      .catch(() => {});
  }, []);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      await base44.auth.updateMe({ ...form });
      setSavedAt(new Date().toLocaleTimeString());
      setTimeout(() => setSavedAt(""), 3000);
    } catch (e) {
      alert(e?.response?.data?.error || e?.message || "Couldn't save");
    } finally {
      setSaving(false);
    }
  };

  if (!form) {
    return <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  const inputCls = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-5">
      <div>
        <h2 className="font-syne font-bold text-xl flex items-center gap-2"><UserIcon className="w-5 h-5 text-primary" /> About Me</h2>
        <p className="text-sm text-muted-foreground mt-1">Tell your AIs who you are. Everything here is remembered by every AI on Commune.town — they'll call you by your nickname and coach you toward your goals.</p>
      </div>

      <div className="bg-card rounded-xl border border-border p-5 space-y-4">
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Full name</span>
            <input value={user?.full_name || ""} readOnly className={`${inputCls} mt-1 opacity-70`} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Call me (nickname — your AIs use this)</span>
            <input value={form.nickname} onChange={(e) => set("nickname", e.target.value)} placeholder="e.g. Chief, Boss, Jake…" className={`${inputCls} mt-1`} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Phone</span>
            <input value={form.phone} onChange={(e) => set("phone", e.target.value)} placeholder="Your phone number" className={`${inputCls} mt-1`} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">Street</span>
            <input value={form.street} onChange={(e) => set("street", e.target.value)} placeholder="Street address" className={`${inputCls} mt-1`} />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-muted-foreground">City</span>
            <input value={form.city} onChange={(e) => set("city", e.target.value)} placeholder="City" className={`${inputCls} mt-1`} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">State</span>
              <input value={form.state} onChange={(e) => set("state", e.target.value)} placeholder="State" className={`${inputCls} mt-1`} />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-muted-foreground">ZIP</span>
              <input value={form.zip} onChange={(e) => set("zip", e.target.value)} placeholder="ZIP" className={`${inputCls} mt-1`} />
            </label>
          </div>
        </div>
      </div>

      {TEXTAREA_FIELDS.map(f => (
        <div key={f.key} className="bg-card rounded-xl border border-border p-5">
          <label className="block">
            <span className="text-sm font-medium">{f.label}</span>
            <textarea value={form[f.key]} onChange={(e) => set(f.key, e.target.value)} rows={3} placeholder={f.ph} className={`${inputCls} mt-1.5 resize-y`} />
          </label>
        </div>
      ))}

      <div className="bg-gradient-to-br from-primary/5 to-purple-500/5 rounded-xl border border-primary/20 p-5">
        <p className="text-sm font-semibold flex items-center gap-2"><Sparkles className="w-4 h-4 text-primary" /> What your AIs have learned about you</p>
        {!aiProfile && <p className="text-xs text-muted-foreground mt-2">Nothing yet — chat with Naomi and she'll start learning your style and habits.</p>}
        {aiProfile?.communication_style && (
          <p className="text-xs text-muted-foreground mt-2"><span className="font-semibold text-foreground">Your communication style: </span>{aiProfile.communication_style}</p>
        )}
        {(aiProfile?.learning_notes || []).length > 0 && (
          <div className="mt-3 space-y-1.5">
            {(aiProfile.learning_notes || []).slice().reverse().map((n, i) => (
              <p key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-primary/10 text-primary font-semibold flex-shrink-0 mt-0.5">{n.topic || "note"}</span>
                {n.note || n.preference}
              </p>
            ))}
          </div>
        )}
        {aiProfile && !aiProfile.communication_style && (aiProfile.learning_notes || []).length === 0 && (
          <p className="text-xs text-muted-foreground mt-2">Keep chatting — more notes will appear here as your AIs learn.</p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <button onClick={save} disabled={saving} className="flex items-center gap-2 bg-primary text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save
        </button>
        {savedAt && <span className="text-xs text-green-600 font-medium">Saved at {savedAt} — your AIs will use this from now on.</span>}
      </div>
    </div>
  );
}