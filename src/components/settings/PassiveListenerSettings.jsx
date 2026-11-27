import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { subscribeAmbientState, stopAmbientListener, ambientTodayStr } from "@/lib/ambientListener";
import { Ear, ShieldCheck, NotebookPen, RefreshCw, Loader2, Sunrise, MicOff, Check } from "lucide-react";

/**
 * Passive Listener (Scribe) settings — the safety architecture for the
 * always-on mic. Scribe is a restricted listener that can ONLY take notes:
 * overheard speech never reaches a tool-enabled AI. The full-power AI is
 * summoned on an explicit ask ("grab Naomi"). This section controls that
 * behavior and shows today's ambient notes.
 */
export default function PassiveListenerSettings() {
  const [status, setStatus] = useState("off");
  const [micError, setMicError] = useState("");
  const [enabled, setEnabled] = useState(() => { try { return localStorage.getItem("ambient_listening") === "1"; } catch { return false; } });
  const [briefing, setBriefing] = useState(() => { try { return localStorage.getItem("ambient_briefing_enabled") !== "0"; } catch { return true; } });
  const [note, setNote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savedAt, setSavedAt] = useState(0);
  const flashSaved = () => setSavedAt(Date.now());

  useEffect(() => subscribeAmbientState((s) => { setStatus(s.status); setMicError(s.error || ""); }), []);

  const loadNote = useCallback(async () => {
    setLoading(true);
    try {
      const r = await base44.entities.AmbientNote.filter({ date: ambientTodayStr() }, { sort: "-updated_date", limit: 1 });
      setNote((r?.items || r || [])[0] || null);
    } catch { setNote(null); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { loadNote(); }, [loadNote]);
  // Keep the preview fresh while Scribe is live.
  useEffect(() => {
    if (status !== "listening") return;
    const iv = setInterval(loadNote, 15000);
    return () => clearInterval(iv);
  }, [status, loadNote]);

  const changeEnabled = (v) => {
    setEnabled(v);
    try { localStorage.setItem("ambient_listening", v ? "1" : "0"); } catch {}
    if (!v && status === "listening") stopAmbientListener();
    flashSaved();
  };
  const changeBriefing = (v) => {
    setBriefing(v);
    try { localStorage.setItem("ambient_briefing_enabled", v ? "1" : "0"); } catch {}
    flashSaved();
  };

  const statusText = {
    listening: "Scribe is listening now — notes only, nothing it hears can change your data.",
    paused: "Another voice session has the mic — Scribe resumes when it ends.",
    suspended: "The summoned AI has the mic — Scribe resumes after the call ends.",
    off: "Off — Scribe only starts when you go ON AIR yourself. Nothing turns the mic on automatically.",
  }[status] || "Off";

  const selectCls = "w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm space-y-6">
      <div>
        <h2 className="font-syne font-bold text-lg flex items-center gap-2"><Ear className="w-5 h-5 text-amber-500" /> Passive Listener — Scribe</h2>
        <p className="text-sm text-muted-foreground mt-1">
          The always-on mic is handled by <span className="font-medium text-foreground">Scribe</span>, a restricted listener that can <span className="font-medium text-foreground">only take notes</span> — it has no ability to create, update, or delete anything, so nothing picked up by mistake can change your data. Say <span className="font-medium text-foreground">"grab Naomi"</span> (or "can I talk to Naomi") to bring the full AI on the line.
        </p>
        {savedAt > 0 && <p className="text-xs text-primary mt-1">Saved ✓</p>}
      </div>

      <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 px-3 py-2.5">
        <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
          <span className="font-semibold">How it stays safe:</span> overheard speech never reaches a tool-enabled AI. Phrases go straight into your private daily notes, and a tool-less summary model compiles them. Only an explicit ask summons the full AI — and she still confirms with you before acting.
        </p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">Mic ON starts with</label>
        <select value={enabled ? "scribe" : "naomi"} onChange={(e) => changeEnabled(e.target.value === "scribe")} className={selectCls}>
          <option value="scribe">Scribe (recommended) — notes-only passive listener; say "grab Naomi" for the full AI</option>
          <option value="naomi">Naomi directly — full-power AI listens right away (previous behavior)</option>
        </select>
        <p className="text-xs text-muted-foreground">With Scribe, the amber dot means the mic is listening in notes-only mode. "Hang up" or the mic dot turns all listening off.</p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"><Sunrise className="w-3.5 h-3.5" /> Morning briefing</label>
        <select value={briefing ? "include" : "exclude"} onChange={(e) => changeBriefing(e.target.value === "include")} className={selectCls}>
          <option value="include">Include my day's notes in the 7 AM briefing (summary, promises, to-dos I mentioned)</option>
          <option value="exclude">Keep my notes out of the briefing</option>
        </select>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"><NotebookPen className="w-3.5 h-3.5" /> Today's notes</label>
          <div className="flex items-center gap-2">
            <span className={`text-[11px] font-medium flex items-center gap-1 ${status === "listening" ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}>
              {status === "listening" && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />}
              {status === "listening" ? "Listening" : status === "off" ? "Not listening" : "Standing by"}
            </span>
            <button onClick={loadNote} className="p-1 text-muted-foreground hover:text-foreground" title="Refresh">
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-muted/30 p-3 space-y-2 min-h-[80px]">
          {loading ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…</p>
          ) : !note ? (
            <p className="text-xs text-muted-foreground italic">Nothing recorded today yet — Scribe fills this in as it listens.</p>
          ) : (
            <>
              <p className="text-[11px] text-muted-foreground">{(note.phrases || []).length} phrases captured · {note.status === "compiled" ? "compiled" : "recording"}</p>
              {note.summary && <p className="text-xs leading-relaxed">{note.summary}</p>}
              {(note.promises || []).length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Promises</p>
                  {note.promises.slice(0, 5).map((p, i) => <p key={i} className="text-xs text-foreground/90">• {p}</p>)}
                </div>
              )}
              {(note.action_items || []).length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">To-dos you mentioned</p>
                  {note.action_items.slice(0, 5).map((p, i) => <p key={i} className="text-xs text-foreground/90">• {p}</p>)}
                </div>
              )}
              {!(note.promises || []).length && !(note.action_items || []).length && !note.summary && (
                <p className="text-xs text-muted-foreground italic">{(note.phrases || []).slice(-3).map(p => "· " + p.text).join("\n") || "No meaningful notes yet."}</p>
              )}
            </>
          )}
        </div>
        {status === "listening" && (
          <button onClick={() => stopAmbientListener()} className="flex items-center gap-1.5 text-xs font-medium text-destructive hover:text-destructive/80">
            <MicOff className="w-3.5 h-3.5" /> Stop listening now
          </button>
        )}
      </div>

      <p className={`text-[11px] flex items-center gap-1.5 ${micError ? "text-destructive" : "text-muted-foreground"}`}>
        {micError ? <MicOff className="w-3 h-3 flex-shrink-0" /> : <Check className="w-3 h-3 text-ca-active flex-shrink-0" />}
        {micError || statusText}
      </p>
    </div>
  );
}