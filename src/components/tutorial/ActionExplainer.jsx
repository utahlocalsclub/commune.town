import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, X, Loader2, MapPin } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { dismissHelp, setTutorialMode } from "@/lib/tutorialMode";
import { Switch } from "@/components/ui/switch";

// Tutorial mode: when a click sets off something automatic, this box says what
// happened and why, lets you toggle the related workflow right here, and tells
// you where that setting lives.
export default function ActionExplainer() {
  const navigate = useNavigate();
  const [info, setInfo] = useState(null);
  const [autos, setAutos] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const h = async (e) => {
      const d = e.detail;
      setInfo(d); setAutos(null);
      if (d.trigger) setAutos(await base44.entities.Automation.filter({ trigger: d.trigger }).catch(() => []));
    };
    window.addEventListener("tutorial-explain", h);
    return () => window.removeEventListener("tutorial-explain", h);
  }, []);

  if (!info) return null;
  const close = () => setInfo(null);

  const toggle = async (a) => {
    const status = a.status === "active" ? "paused" : "active";
    setAutos(list => list.map(x => x.id === a.id ? { ...x, status } : x));
    await base44.entities.Automation.update(a.id, { status });
  };

  const create = async () => {
    setBusy(true);
    await base44.entities.Automation.create({ name: info.createName || info.title, trigger: info.trigger, status: "paused", review_status: "approved", category: "crm", steps: [{ id: "s1", type: "email", subject: "Following up", body: "<p>Hi {{first_name}},</p><p>[Write your email here]</p>", next_ids: [] }] });
    setBusy(false); close(); navigate("/automations");
  };

  return (
    <div data-no-help className="fixed bottom-4 right-4 z-[150] w-[360px] max-w-[calc(100vw-2rem)] bg-card border border-primary/40 shadow-2xl rounded-xl p-4">
      <div className="flex items-start gap-2">
        <Sparkles className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{info.title}</p>
          <p className="text-xs mt-1 leading-relaxed"><span className="font-medium">What happened: </span><span className="text-muted-foreground">{info.what}</span></p>
          {info.why && <p className="text-xs mt-1 leading-relaxed"><span className="font-medium">Why: </span><span className="text-muted-foreground">{info.why}</span></p>}
        </div>
        <button onClick={close} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
      </div>

      {info.trigger && (
        <div className="mt-3 border border-border rounded-lg p-2 space-y-1.5">
          {autos === null ? <p className="text-xs text-muted-foreground flex items-center gap-1"><Loader2 className="w-3 h-3 animate-spin" /> Checking your workflows…</p>
            : autos.length === 0 ? (
              <div>
                <p className="text-xs text-muted-foreground">You don't have a workflow for this yet. Want one?</p>
                <button onClick={create} disabled={busy} className="mt-1.5 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium disabled:opacity-50">{busy ? "Creating…" : info.createLabel || "Create workflow"}</button>
              </div>
            ) : autos.map(a => (
              <div key={a.id} className="flex items-center justify-between gap-2">
                <span className="text-xs truncate">{a.name} <span className={a.status === "active" ? "text-green-600" : "text-muted-foreground"}>· {a.status === "active" ? "On" : "Off"}</span></span>
                <Switch checked={a.status === "active"} onCheckedChange={() => toggle(a)} />
              </div>
            ))}
        </div>
      )}

      {info.where && (
        <button onClick={() => { close(); navigate(info.wherePath || "/automations"); }} className="mt-2 text-[11px] text-primary flex items-center gap-1 hover:underline">
          <MapPin className="w-3 h-3" /> This setting lives in: {info.where}
        </button>
      )}

      <div className="flex flex-wrap gap-2 mt-3">
        <button onClick={close} className="px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium">Got it</button>
        <button onClick={() => { dismissHelp(info.id); close(); }} className="px-3 py-1.5 border border-border rounded-lg text-xs text-muted-foreground hover:bg-muted">Don't show this again</button>
        <button onClick={() => { close(); setTutorialMode(false); }} className="px-3 py-1.5 border border-border rounded-lg text-xs text-muted-foreground hover:bg-muted">Turn off tutorial mode</button>
      </div>
    </div>
  );
}