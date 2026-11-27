import { useState, useEffect } from "react";
import { Mail, Clock, Shuffle, Check, Save, CalendarClock } from "lucide-react";
import { getEmailLimits, saveEmailLimits, calculateSendTimes, DEFAULT_EMAIL_LIMITS } from "@/lib/emailSendLimits";

export default function EmailSettingsSection() {
  const [limits, setLimits] = useState(DEFAULT_EMAIL_LIMITS);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => { setLimits(getEmailLimits()); }, []);

  const update = (k, v) => setLimits(prev => ({ ...prev, [k]: v }));

  const save = () => {
    setSaving(true);
    saveEmailLimits(limits);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    setSaving(false);
  };

  // Preview today's schedule
  const previewTimes = calculateSendTimes(Math.min(limits.daily_limit, 8), limits);

  return (
    <div className="space-y-4">
      {/* Daily limit */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Mail className="w-5 h-5 text-primary" />
          <h3 className="font-syne font-bold">Daily Email Limit</h3>
        </div>
        <p className="text-xs text-muted-foreground">Maximum number of automated emails sent per day. Helps avoid spam filters and keeps your sending reputation healthy.</p>
        <div className="flex items-center gap-4">
          <input
            type="range"
            min="1"
            max="200"
            value={limits.daily_limit}
            onChange={e => update("daily_limit", parseInt(e.target.value))}
            className="flex-1 accent-primary"
          />
          <div className="w-20 text-center">
            <span className="text-2xl font-bold text-primary">{limits.daily_limit}</span>
            <p className="text-[10px] text-muted-foreground">emails/day</p>
          </div>
        </div>
      </div>

      {/* Time window */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Clock className="w-5 h-5 text-primary" />
          <h3 className="font-syne font-bold">Sending Time Window</h3>
        </div>
        <p className="text-xs text-muted-foreground">Automated emails are only sent within this window. Outside these hours, emails are held until the next window opens.</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">Start time</label>
            <input
              type="time"
              value={limits.start_time}
              onChange={e => update("start_time", e.target.value)}
              className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground block mb-1">End time</label>
            <input
              type="time"
              value={limits.end_time}
              onChange={e => update("end_time", e.target.value)}
              className="w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
          </div>
        </div>
      </div>

      {/* Spread out + random */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Shuffle className="w-5 h-5 text-primary" />
          <h3 className="font-syne font-bold">Send Spacing</h3>
        </div>
        <p className="text-xs text-muted-foreground">Spread emails throughout the day instead of sending them all at once. This looks natural and avoids triggering spam filters.</p>

        <ToggleRow
          label="Spread emails throughout the day"
          description="Evenly distribute sends across your time window instead of batch-sending"
          checked={limits.spread_out}
          onChange={v => update("spread_out", v)}
        />

        <ToggleRow
          label="Random times each day"
          description="Vary send times daily so the schedule is never identical — more natural and harder to flag as automated"
          checked={limits.random_times}
          onChange={v => update("random_times", v)}
        />

        <div>
          <label className="text-xs font-medium text-muted-foreground block mb-1">Minimum gap between sends</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="120"
              value={limits.min_gap_minutes}
              onChange={e => update("min_gap_minutes", parseInt(e.target.value) || 5)}
              className="w-20 px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            />
            <span className="text-sm text-muted-foreground">minutes between emails</span>
          </div>
        </div>
      </div>

      {/* Preview */}
      <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-primary" />
          <h3 className="font-syne font-bold">Today's Preview</h3>
        </div>
        <p className="text-xs text-muted-foreground">Sample send times for {Math.min(limits.daily_limit, 8)} emails{limits.daily_limit > 8 ? ` (showing first 8 of ${limits.daily_limit})` : ""}:</p>
        <div className="flex flex-wrap gap-2">
          {previewTimes.map((t, i) => (
            <span key={i} className="px-2.5 py-1 bg-primary/10 text-primary rounded-lg text-xs font-mono font-medium">
              {t}
            </span>
          ))}
          {limits.daily_limit > 8 && (
            <span className="px-2.5 py-1 bg-muted text-muted-foreground rounded-lg text-xs">
              +{limits.daily_limit - 8} more…
            </span>
          )}
        </div>
      </div>

      <button
        onClick={save}
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 bg-primary text-white px-4 py-3 rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
      >
        {saved ? <><Check className="w-4 h-4" /> Saved!</> : saving ? "Saving…" : <><Save className="w-4 h-4" /> Save Email Settings</>}
      </button>
    </div>
  );
}

function ToggleRow({ label, description, checked, onChange }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-9 h-5 rounded-full transition-colors flex-shrink-0 ${checked ? "bg-primary" : "bg-muted"}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${checked ? "translate-x-4" : ""}`} />
      </button>
    </label>
  );
}