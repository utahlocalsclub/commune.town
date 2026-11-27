import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, RefreshCw, ShieldCheck, BrainCircuit, CheckCircle2 } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { LEVELS, TASK_TYPES, ACCOUNTS, getAutonomyProfile } from "@/lib/autonomy";
import LearnedProfile from "./LearnedProfile";
import DailyCheckIn from "./DailyCheckIn";

// Progressive AI autonomy — the control center. The user picks how autonomous
// Naomi + the AI workforce may be, which task types run without review, and
// which connected accounts Naomi learns from.

export default function AutonomyTab() {
  const { toast } = useToast();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [learningService, setLearningService] = useState(null);

  const reload = async () => {
    try {
      setProfile(await getAutonomyProfile());
    } catch (e) {
      toast({ title: "Could not load your autonomy settings", description: e.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { reload(); }, []);

  const setLevel = async (level) => {
    if (!profile || profile.autonomy_level === level) return;
    try {
      const updated = await base44.entities.AutonomyProfile.update(profile.id, { autonomy_level: level, task_autonomy: LEVELS[level - 1].preset });
      setProfile(updated);
      toast({ title: `Autonomy set to Level ${level} — ${LEVELS[level - 1].name}` });
    } catch (e) {
      toast({ title: "Could not update your level", description: e.message, variant: "destructive" });
    }
  };

  const toggleTask = async (taskTypeId) => {
    if (!profile) return;
    const current = profile.task_autonomy?.[taskTypeId];
    const next = current === "auto" ? "review" : "auto";
    try {
      const updated = await base44.entities.AutonomyProfile.update(profile.id, { task_autonomy: { ...(profile.task_autonomy || {}), [taskTypeId]: next } });
      setProfile(updated);
    } catch (e) {
      toast({ title: "Could not update", description: e.message, variant: "destructive" });
    }
  };

  const learnFrom = async (service) => {
    setLearningService(service);
    try {
      const res = await base44.functions.invoke("autonomyEngine", { action: "learn_from_account", service });
      toast({ title: `Learned from ${res.data?.service === "facebook" ? "Facebook" : res.data.service}`, description: `${res.data?.learned_count || 0} new things learned about you.` });
      await reload();
    } catch (e) {
      const msg = e?.response?.data?.error || e.message;
      toast({ title: "Learning failed", description: msg, variant: "destructive" });
    } finally {
      setLearningService(null);
    }
  };

  if (loading) return <div className="flex items-center justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  if (!profile) return <div className="text-center text-muted-foreground py-20">Could not load your autonomy profile.</div>;

  const learnedServices = new Map((profile.account_learnings || []).map(a => [a.service, a]));

  return (
    <div className="space-y-6">
      {/* How it works */}
      <div className="bg-card rounded-2xl border border-border p-4 flex items-start gap-3">
        <BrainCircuit className="w-6 h-6 text-primary flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-semibold text-sm">Progressive AI autonomy</p>
          <p className="text-xs text-muted-foreground mt-1">
            Connect your accounts and let Naomi learn who you are. The more she learns, the more she can take off your plate —
            you choose exactly how much runs on its own, and everything she learns is private to you and yours to delete.
          </p>
        </div>
      </div>

      {/* Autonomy level */}
      <section>
        <h3 className="font-syne font-bold mb-3">Your autonomy level</h3>
        <div className="grid md:grid-cols-3 gap-3">
          {LEVELS.map(l => (
            <button key={l.level} onClick={() => setLevel(l.level)}
              className={`text-left p-4 rounded-2xl border transition-all ${profile.autonomy_level === l.level ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border bg-card hover:border-primary/40"}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Level {l.level}</span>
                {profile.autonomy_level === l.level && <CheckCircle2 className="w-4 h-4 text-primary" />}
              </div>
              <p className="font-semibold mt-1">{l.name}</p>
              <p className="text-xs text-muted-foreground mt-1 leading-snug">{l.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Per-task control */}
      <section>
        <h3 className="font-syne font-bold mb-1">What runs without asking you</h3>
        <p className="text-xs text-muted-foreground mb-3">Fine-tune per task type — "auto" runs it for you, "review" always shows you first.</p>
        <div className="bg-card rounded-2xl border border-border divide-y divide-border">
          {TASK_TYPES.map(t => {
            const auto = (profile.task_autonomy?.[t.id] ?? (profile.autonomy_level === 3 ? "auto" : profile.autonomy_level === 2 ? (LEVELS[1].preset[t.id] || "review") : "review")) === "auto";
            return (
              <div key={t.id} className="flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{t.label}</p>
                  <p className="text-xs text-muted-foreground truncate">{t.desc}</p>
                </div>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button onClick={() => toggleTask(t.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${!auto ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                    title="Always show me first">Review</button>
                  <button onClick={() => toggleTask(t.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 ${auto ? "bg-green-600 text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
                    title="Run it without asking">
                    <ShieldCheck className="w-3.5 h-3.5" /> Auto
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Connected accounts learning */}
      <section>
        <h3 className="font-syne font-bold mb-1">Learn from your connected accounts</h3>
        <p className="text-xs text-muted-foreground mb-3">
          Each connected account adds a new layer of understanding. Connect accounts in Settings → Connected Accounts.
        </p>
        <div className="grid md:grid-cols-2 gap-3">
          {ACCOUNTS.map(a => {
            const learned = learnedServices.get(a.service);
            return (
              <div key={a.service} className="bg-card rounded-2xl border border-border p-4 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{a.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{a.desc}</p>
                  <p className="text-[11px] mt-1.5">
                    {learned
                      ? <span className="text-green-600 font-medium">Learned {new Date(learned.learned_at).toLocaleDateString()}</span>
                      : <span className="text-muted-foreground">Not learned yet</span>}
                  </p>
                </div>
                <button onClick={() => learnFrom(a.service)} disabled={learningService === a.service}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90 disabled:opacity-50 flex-shrink-0">
                  {learningService === a.service ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {learned ? "Re-learn" : "Learn"}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Daily check-in */}
      <DailyCheckIn profile={profile} />

      {/* What Naomi knows */}
      <LearnedProfile profile={profile} reload={reload} />
    </div>
  );
}