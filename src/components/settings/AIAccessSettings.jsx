import { useState, useEffect } from "react";
import { Sparkles, Check, Save, Brain, Zap } from "lucide-react";
import { AI_ACCESS_SERVICES, getAIAccess, saveAIAccess } from "@/lib/aiAccess";

export default function AIAccessSettings() {
  const [access, setAccess] = useState({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => { setAccess(getAIAccess()); }, []);

  const toggle = (key) => setAccess(prev => ({ ...prev, [key]: !prev[key] }));
  const toggleAll = (val) => {
    const next = {};
    AI_ACCESS_SERVICES.forEach(s => { next[s.key] = val; });
    setAccess(next);
  };

  const enabledCount = Object.values(access).filter(Boolean).length;

  const save = () => {
    setSaving(true);
    saveAIAccess(access);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  return (
    <div className="space-y-4">
      {/* Intro */}
      <div className="bg-gradient-to-r from-primary/5 to-purple-500/5 rounded-2xl p-5 border border-primary/20 space-y-2">
        <div className="flex items-center gap-2">
          <Brain className="w-5 h-5 text-primary" />
          <h3 className="font-syne font-bold">Naomi AI — Connected Account Access</h3>
        </div>
        <p className="text-sm text-muted-foreground">
          Choose which connected accounts Naomi can access and act on. When enabled, you can ask Naomi to create calendar events, send emails, make tasks, find contacts, post on social media, create Google Docs, and more — all through conversation.
        </p>
        <p className="text-xs text-primary flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5" />
          {enabledCount} service{enabledCount === 1 ? "" : "s"} enabled · Naomi learns your habits and gets better over time
        </p>
      </div>

      {/* Master toggles */}
      <div className="flex gap-2">
        <button onClick={() => toggleAll(true)} className="flex-1 px-3 py-2 rounded-xl text-xs font-medium border border-border hover:bg-muted transition-colors">
          Enable All
        </button>
        <button onClick={() => toggleAll(false)} className="flex-1 px-3 py-2 rounded-xl text-xs font-medium border border-border hover:bg-muted transition-colors">
          Disable All
        </button>
      </div>

      {/* Service toggles */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-1">
        {AI_ACCESS_SERVICES.map(service => (
          <label key={service.key} className="flex items-center gap-3 py-2 cursor-pointer border-b border-border/50 last:border-0">
            <span className="text-xl flex-shrink-0">{service.icon}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium">{service.label}</p>
              <p className="text-xs text-muted-foreground">{service.description}</p>
            </div>
            <button
              type="button"
              onClick={() => toggle(service.key)}
              className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${access[service.key] ? "bg-primary" : "bg-muted"}`}
            >
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${access[service.key] ? "translate-x-4" : ""}`} />
            </button>
          </label>
        ))}
      </div>

      {/* AI personality / learning info */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-primary" />
          <p className="text-sm font-semibold">How Naomi Learns</p>
        </div>
        <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside">
          <li>Every conversation is saved and analyzed for patterns, preferences, and habits</li>
          <li>Naomi remembers your communication style, frequent topics, and deals you're working on</li>
          <li>Over time, Naomi proactively suggests actions — follow-ups, deal opportunities, and areas where you could improve conversion rates</li>
          <li>The more you interact, the better Naomi knows you and the more targeted its recommendations become</li>
          <li>Naomi is your sales coach and expert — not just a helper, but a proactive partner invested in your success</li>
        </ul>
      </div>

      <button
        onClick={save}
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 bg-primary text-white px-4 py-3 rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
      >
        {saved ? <><Check className="w-4 h-4" /> Saved!</> : saving ? "Saving…" : <><Save className="w-4 h-4" /> Save AI Access Settings</>}
      </button>
    </div>
  );
}