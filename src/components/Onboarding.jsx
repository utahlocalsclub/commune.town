import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Sparkles, Users, UserPlus, ArrowRight, Check, Loader2, Rocket, Building2, GraduationCap, Hourglass } from "lucide-react";

/**
 * First-login setup. A brand-new user can ONLY:
 *   1. Start a personal account (unique to them), or
 *   2. Create a team, or
 *   3. Join an existing team — instantly with an invite code, or by team NAME
 *      (which goes to the team leader as a PENDING request until they accept).
 * Everyone then chooses whether to keep the guided tutorial ON.
 */
export default function Onboarding({ onComplete }) {
  const { user, checkAppState } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [choice, setChoice] = useState(null); // "fresh" | "create_team" | "join_team"
  const [refCode, setRefCode] = useState("");
  const [teamName, setTeamName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [pendingTeam, setPendingTeam] = useState(null); // team whose join request is awaiting the leader
  const [finishPath, setFinishPath] = useState("/dashboard");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("ref");
    if (ref) setRefCode(ref);
  }, []);

  const handleChoice = (selected) => {
    setChoice(selected);
    setError("");
    if (selected === "create_team") { setFinishPath("/team"); setStep(2); return; }
    setStep(1);
  };

  // Fresh personal account — confirmed, move to the tutorial question.
  const handleCreateFresh = () => {
    setFinishPath("/add-lead");
    setStep(2);
  };

  // Instant join with an invite code from the team leader.
  const handleJoinWithCode = async () => {
    if (!refCode.trim()) return;
    setLoading(true); setError("");
    try {
      const res = await base44.functions.invoke("teamManagement", { action: "accept_invite", referral_code: refCode.trim() });
      if (res.data?.success) {
        setFinishPath("/team");
        setStep(2);
      }
    } catch (err) {
      setError(err?.response?.data?.error || "Invalid referral code");
    } finally { setLoading(false); }
  };

  // Join by TEAM NAME — the request goes to the team leader as PENDING until
  // they accept; the leader is emailed automatically.
  const handleRequestToJoin = async () => {
    if (!teamName.trim()) return;
    setLoading(true); setError("");
    try {
      const res = await base44.functions.invoke("teamManagement", { action: "request_to_join", team_name: teamName.trim() });
      if (res.data?.success) {
        setPendingTeam(res.data.team_name);
        setFinishPath("/dashboard");
        setStep(2);
      }
    } catch (err) {
      setError(err?.response?.data?.error || err?.data?.error || "Couldn't find that team — check the name with your team leader");
    } finally { setLoading(false); }
  };

  // Final step — save the tutorial preference and enter the app.
  const finish = async (tutorialMode) => {
    setLoading(true);
    try {
      await base44.auth.updateMe({ onboarded: true, tutorial_mode: !!tutorialMode });
      try { await checkAppState(); } catch {} // refresh the logged-in user so the tutorial setting applies right away
    } catch {}
    setLoading(false);
    onComplete();
    navigate(finishPath);
  };

  return (
    <div className="fixed inset-0 bg-gradient-to-br from-background to-muted/30 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="max-w-2xl w-full py-8">
        {/* Step 0: Welcome + Choice */}
        {step === 0 && (
          <div className="space-y-6">
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <Rocket className="w-8 h-8 text-primary" />
              </div>
              <h1 className="text-3xl font-syne font-bold">Welcome to Commune.town{user?.full_name ? `, ${user.full_name.split(" ")[0]}` : "!"}</h1>
              <p className="text-muted-foreground mt-2 max-w-md mx-auto">Let's get you set up. Choose how you'd like to start:</p>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {/* Fresh personal account */}
              <button onClick={() => handleChoice("fresh")} className="text-left bg-card border-2 border-border rounded-2xl p-5 hover:border-primary hover:shadow-lg transition-all group">
                <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center mb-4">
                  <Sparkles className="w-6 h-6 text-blue-600" />
                </div>
                <h3 className="font-syne font-bold mb-2">Start Fresh</h3>
                <p className="text-sm text-muted-foreground">Your own personal account — unique to you. Nobody else's data, ever.</p>
                <div className="mt-3 text-primary text-sm font-medium flex items-center gap-1 group-hover:gap-2 transition-all">
                  Get started <ArrowRight className="w-4 h-4" />
                </div>
              </button>

              {/* Join a Team */}
              <button onClick={() => handleChoice("join_team")} className="text-left bg-card border-2 border-border rounded-2xl p-5 hover:border-primary hover:shadow-lg transition-all group">
                <div className="w-12 h-12 rounded-xl bg-purple-100 flex items-center justify-center mb-4">
                  <Users className="w-6 h-6 text-purple-600" />
                </div>
                <h3 className="font-syne font-bold mb-2">Join a Team</h3>
                <p className="text-sm text-muted-foreground">Join an existing team's shared workspace — with an invite code, or by team name (the leader approves you).</p>
                <div className="mt-3 text-primary text-sm font-medium flex items-center gap-1 group-hover:gap-2 transition-all">
                  Enter code or name <ArrowRight className="w-4 h-4" />
                </div>
              </button>

              {/* Create a Team */}
              <button onClick={() => handleChoice("create_team")} className="text-left bg-card border-2 border-border rounded-2xl p-5 hover:border-primary hover:shadow-lg transition-all group">
                <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center mb-4">
                  <UserPlus className="w-6 h-6 text-amber-600" />
                </div>
                <h3 className="font-syne font-bold mb-2">Create a Team</h3>
                <p className="text-sm text-muted-foreground">Make a team workspace and invite people. Your personal account stays separate from the team.</p>
                <div className="mt-3 text-primary text-sm font-medium flex items-center gap-1 group-hover:gap-2 transition-all">
                  Set it up <ArrowRight className="w-4 h-4" />
                </div>
              </button>
            </div>

            {refCode && (
              <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 text-center">
                <p className="text-sm">We detected an invite code: <span className="font-mono font-bold text-primary">{refCode}</span></p>
                <button onClick={() => handleChoice("join_team")} className="text-primary text-sm font-medium hover:underline mt-1">Click "Join a Team" to continue →</button>
              </div>
            )}
          </div>
        )}

        {/* Step 1: Fresh account confirmation */}
        {step === 1 && choice === "fresh" && (
          <div className="bg-card rounded-2xl border border-border p-8 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-blue-100 flex items-center justify-center mx-auto">
              <Building2 className="w-8 h-8 text-blue-600" />
            </div>
            <div>
              <h2 className="text-2xl font-syne font-bold">Your Personal Account</h2>
              <p className="text-muted-foreground mt-2 max-w-md mx-auto">Your personal CRM is ready — it's unique to you and completely separate from any team. You can create or join a team later without mixing your data.</p>
            </div>
            <div className="bg-muted rounded-xl p-4 text-left space-y-2 max-w-sm mx-auto">
              {["Personal contact database", "Call lists & sessions", "Pipeline & deals tracking", "Email automations", "AI Communication Hub"].map(f => (
                <p key={f} className="text-sm flex items-center gap-2"><Check className="w-4 h-4 text-green-500" /> {f}</p>
              ))}
            </div>
            <div className="flex gap-3 justify-center">
              <button onClick={() => setStep(0)} className="px-4 py-3 rounded-xl border border-border text-sm font-medium hover:bg-muted">Back</button>
              <button onClick={handleCreateFresh} className="flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-xl font-medium hover:bg-primary/90">
                <Rocket className="w-5 h-5" /> Continue
              </button>
            </div>
          </div>
        )}

        {/* Step 1: Join a team — code (instant) or name (pending approval) */}
        {step === 1 && choice === "join_team" && (
          <div className="bg-card rounded-2xl border border-border p-8 space-y-6 max-w-lg mx-auto">
            <div className="text-center">
              <div className="w-16 h-16 rounded-2xl bg-purple-100 flex items-center justify-center mx-auto mb-4">
                <Users className="w-8 h-8 text-purple-600" />
              </div>
              <h2 className="text-2xl font-syne font-bold">Join Your Team</h2>
              <p className="text-muted-foreground mt-2">Have an invite code? Enter it for instant access. Otherwise, ask your team leader for the team's NAME and request to join — they'll approve you.</p>
            </div>
            {error && (
              <div className="bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2.5 text-sm text-destructive text-center break-words">{error}</div>
            )}
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Team Invite Code (instant join)</label>
              <div className="flex gap-2">
                <input value={refCode} onChange={e => setRefCode(e.target.value)} placeholder="SHQ-XXXXXX-XXXX" className="flex-1 px-4 py-3 bg-background border border-border rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary/30" />
                <button onClick={handleJoinWithCode} disabled={loading || !refCode.trim()} className="flex items-center justify-center gap-2 bg-primary text-white px-5 py-3 rounded-xl font-medium hover:bg-primary/90 disabled:opacity-50">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Users className="w-5 h-5" />} Join
                </button>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <div className="flex-1 border-t border-border" /> or <div className="flex-1 border-t border-border" />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-2">Team Name (leader approval required)</label>
              <div className="flex gap-2">
                <input value={teamName} onChange={e => setTeamName(e.target.value)} placeholder="e.g. Acme Sales Team" className="flex-1 px-4 py-3 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
                <button onClick={handleRequestToJoin} disabled={loading || !teamName.trim()} className="flex items-center justify-center gap-2 bg-primary text-white px-5 py-3 rounded-xl font-medium hover:bg-primary/90 disabled:opacity-50">
                  {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Hourglass className="w-5 h-5" />} Request
                </button>
              </div>
              <p className="text-xs text-muted-foreground mt-2">Your request is PENDING until the team leader accepts it — they're notified by email. You can use your personal account in the meantime.</p>
            </div>
            <div className="flex justify-start">
              <button onClick={() => { setStep(0); setError(""); }} className="px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Back</button>
            </div>
          </div>
        )}

        {/* Step 2: Guided tutorial — on or off */}
        {step === 2 && (
          <div className="bg-card rounded-2xl border border-border p-8 text-center space-y-6 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 flex items-center justify-center mx-auto">
              <GraduationCap className="w-8 h-8 text-amber-600" />
            </div>
            <div>
              <h2 className="text-2xl font-syne font-bold">Want a guided tour?</h2>
              <p className="text-muted-foreground mt-2 max-w-md mx-auto">Keep the tutorial on and your training AI will pop up on every page — explaining what everything does, answering your questions, and talking you through it out loud. You can turn it off any time.</p>
            </div>
            {pendingTeam && (
              <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-3.5 text-sm text-left">
                <p className="font-medium">Request sent to "{pendingTeam}" <Hourglass className="w-4 h-4 inline text-amber-500" /></p>
                <p className="text-muted-foreground mt-1 text-xs">Your request is <b>pending</b> — the team leader has been emailed and will approve you. You'll get an email either way. You can use your personal account in the meantime.</p>
              </div>
            )}
            <div className="flex gap-3 justify-center">
              <button onClick={() => finish(false)} disabled={loading} className="px-5 py-3 rounded-xl border border-border text-sm font-medium hover:bg-muted disabled:opacity-50">No thanks</button>
              <button onClick={() => finish(true)} disabled={loading} className="flex items-center gap-2 bg-primary text-white px-6 py-3 rounded-xl font-medium hover:bg-primary/90 disabled:opacity-50">
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <GraduationCap className="w-5 h-5" />} Yes — keep the tour on
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}