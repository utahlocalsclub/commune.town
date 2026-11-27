import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { X, Loader2, Sparkles, FolderPlus, Users, FileText, ArrowRight, Check, CreditCard } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { getUserPlan, isUserAdmin, getPlanDisplayName } from "@/lib/accessControl";

const WORKSPACE_TYPES = [
  {
    value: "fresh",
    label: "Start Fresh",
    description: "Create a new CRM with no data. You'll build your team workspace from scratch.",
    icon: Sparkles,
    color: "border-blue-400 bg-blue-50/50",
  },
  {
    value: "merge",
    label: "Merge My Data",
    description: "Copy all your existing contacts, leads, and accounts into the shared team workspace. Your personal data stays too.",
    icon: FolderPlus,
    color: "border-green-400 bg-green-50/50",
  },
  {
    value: "blank",
    label: "Blank Shell",
    description: "Just create the team and invite members. Everyone brings their own data — no merging.",
    icon: Users,
    color: "border-purple-400 bg-purple-50/50",
  },
];

export default function CreateTeamModal({ onClose, onCreate }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState("name"); // name | workspace | confirm
  const [teamName, setTeamName] = useState("");
  const [workspaceType, setWorkspaceType] = useState("fresh");
  const [creating, setCreating] = useState(false);

  // Creating a shared team workspace is a Team-plan feature. Anyone below it
  // gets a clear message and is taken straight to the plans page (which shows
  // every tier) — no confusing errors.
  const plan = getUserPlan(user);
  const needsTeamPlan = !isUserAdmin(user) && plan !== "team";
  const [redirecting, setRedirecting] = useState(false);
  useEffect(() => {
    if (!needsTeamPlan) return;
    const t = setTimeout(() => { setRedirecting(true); navigate("/pricing"); }, 3500);
    return () => clearTimeout(t);
  }, [needsTeamPlan, navigate]);

  const handleCreate = async () => {
    setCreating(true);
    await onCreate(teamName, workspaceType);
    setCreating(false);
  };

  if (needsTeamPlan) {
    return (
      <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
        <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border p-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-4"><CreditCard className="w-7 h-7 text-primary" /></div>
          <h2 className="text-lg font-syne font-bold">Team workspaces are a Team-plan feature</h2>
          <p className="text-sm text-muted-foreground mt-2">
            You're on the <span className="font-medium text-foreground">{getPlanDisplayName(plan)}</span> plan, so creating a team workspace isn't unlocked yet. The Team plan unlocks the shared workspace — up to 100 members, shared email/social/CRM, per-user tool access, and team chat.
          </p>
          <p className="text-[11px] text-muted-foreground mt-2 italic">{redirecting ? "Opening the plans page…" : "Taking you to the plans page in a few seconds…"}</p>
          <div className="flex gap-3 mt-5">
            <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Not now</button>
            <button onClick={() => navigate("/pricing")} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">See plans & upgrade</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center"><Users className="w-4 h-4 text-white" /></div>
            <h2 className="text-lg font-syne font-bold">Create Team</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        {/* Steps indicator */}
        <div className="flex items-center gap-2 px-5 py-2 border-b border-border bg-muted/30">
          {["name", "workspace", "confirm"].map((s, i) => (
            <div key={s} className="flex items-center gap-2 flex-1">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${step === s ? "bg-primary text-white" : (["name", "workspace", "confirm"].indexOf(step) > i ? "bg-green-500 text-white" : "bg-muted text-muted-foreground")}`}>{i + 1}</div>
              <span className={`text-xs ${step === s ? "font-semibold text-foreground" : "text-muted-foreground"}`}>{s === "name" ? "Name" : s === "workspace" ? "Workspace" : "Confirm"}</span>
              {i < 2 && <div className="flex-1 h-px bg-border" />}
            </div>
          ))}
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          {step === "name" && (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Team Name</label>
                <input value={teamName} onChange={e => setTeamName(e.target.value)} placeholder="e.g. Example Sales Team" className="w-full px-3 py-2.5 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" autoFocus onKeyDown={e => e.key === "Enter" && teamName.trim() && setStep("workspace")} />
              </div>
              <p className="text-xs text-muted-foreground">You'll be the Team Leader. A unique invite code will be generated for your team.</p>
            </div>
          )}

          {step === "workspace" && (
            <div className="space-y-3">
              <p className="text-sm font-semibold mb-2">Choose your workspace type:</p>
              {WORKSPACE_TYPES.map(wt => (
                <button key={wt.value} onClick={() => setWorkspaceType(wt.value)} className={`w-full text-left p-4 rounded-xl border-2 transition-all ${workspaceType === wt.value ? wt.color + " ring-2 ring-primary" : "border-border hover:bg-muted/50"}`}>
                  <div className="flex items-start gap-3">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 ${workspaceType === wt.value ? "bg-primary text-white" : "bg-muted text-muted-foreground"}`}>
                      <wt.icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1">
                      <p className="font-medium text-sm flex items-center gap-2">{wt.label} {workspaceType === wt.value && <Check className="w-3.5 h-3.5 text-primary" />}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{wt.description}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {step === "confirm" && (
            <div className="space-y-4">
              <div className="bg-muted rounded-xl p-4 space-y-2">
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Team Name</span><span className="font-medium">{teamName}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Workspace</span><span className="font-medium capitalize">{WORKSPACE_TYPES.find(w => w.value === workspaceType)?.label}</span></div>
                <div className="flex justify-between text-sm"><span className="text-muted-foreground">Your Role</span><span className="font-medium text-primary">Team Leader</span></div>
              </div>
              <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl p-3">
                <p className="text-xs text-amber-700 dark:text-amber-400">After creating your team, you can invite members by email or phone, and they'll join your shared workspace.</p>
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-3 p-6 border-t border-border bg-muted/30">
          {step !== "name" && (
            <button onClick={() => setStep(step === "confirm" ? "workspace" : "name")} className="px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Back</button>
          )}
          <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          {step === "name" && (
            <button onClick={() => setStep("workspace")} disabled={!teamName.trim()} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">Next <ArrowRight className="w-4 h-4" /></button>
          )}
          {step === "workspace" && (
            <button onClick={() => setStep("confirm")} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 flex items-center justify-center gap-2">Next <ArrowRight className="w-4 h-4" /></button>
          )}
          {step === "confirm" && (
            <button onClick={handleCreate} disabled={creating} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {creating ? <><Loader2 className="w-4 h-4 animate-spin" /> Creating...</> : <><Users className="w-4 h-4" /> Create Team</>}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}