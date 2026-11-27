import { useState } from "react";
import { MicVocal, MoonStar, Power, Ear } from "lucide-react";

/**
 * Live Voice Chat settings — how the voice phone behaves during hands-free
 * calls. Everything saves instantly to localStorage, which the voice chat
 * reads when a call starts.
 */
export default function LiveVoiceChatSettings() {
  const [standby, setStandby] = useState(() => { try { return localStorage.getItem("voice_standby_minutes") || "1"; } catch { return "1"; } });
  const [autoOnAir, setAutoOnAir] = useState(() => { try { return localStorage.getItem("voice_auto_on_air") === "1"; } catch { return false; } });
  const [wakeWord, setWakeWord] = useState(() => { try { return localStorage.getItem("voice_wake_word") === "1"; } catch { return false; } });
  const [msgMode, setMsgMode] = useState(() => { const m = localStorage.getItem("voice_msg_mode"); return ["always", "fade", "hidden"].includes(m) ? m : "always"; });
  const [savedAt, setSavedAt] = useState(0);

  const flashSaved = () => { setSavedAt(Date.now()); };

  const changeStandby = (v) => {
    setStandby(v);
    try { localStorage.setItem("voice_standby_minutes", v); } catch {}
    flashSaved();
  };
  const changeAutoOnAir = (v) => {
    setAutoOnAir(v);
    try { localStorage.setItem("voice_auto_on_air", v ? "1" : "0"); } catch {}
    flashSaved();
  };
  const changeWakeWord = (v) => {
    setWakeWord(v);
    try { localStorage.setItem("voice_wake_word", v ? "1" : "0"); } catch {}
    flashSaved();
  };
  const changeMsgMode = (v) => {
    setMsgMode(v);
    try { localStorage.setItem("voice_msg_mode", v); } catch {}
    flashSaved();
  };

  const selectCls = "w-full px-3 py-2.5 bg-background border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="bg-card rounded-2xl p-6 border border-border shadow-sm space-y-6">
      <div>
        <h2 className="font-syne font-bold text-lg flex items-center gap-2"><MicVocal className="w-5 h-5 text-primary" /> Live Voice Chat</h2>
        <p className="text-sm text-muted-foreground mt-1">How the AI voice phone behaves during hands-free calls. Changes save instantly and apply to your next voice call.</p>
        {savedAt > 0 && <p className="text-xs text-primary mt-1">Saved ✓</p>}
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"><Power className="w-3.5 h-3.5" /> Mic when a voice call opens</label>
        <select value={autoOnAir ? "on" : "off"} onChange={(e) => changeAutoOnAir(e.target.value === "on")} className={selectCls}>
          <option value="on">Auto ON AIR — the mic starts listening the moment the voice call opens</option>
          <option value="off">Start muted — tap the mic button to go ON AIR yourself</option>
        </select>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"><Ear className="w-3.5 h-3.5" /> Wake-up word</label>
        <select value={wakeWord ? "required" : "off"} onChange={(e) => changeWakeWord(e.target.value === "required")} className={selectCls}>
          <option value="off">Off — always listening, responds to everything you say</option>
          <option value="required">Required — she only responds after hearing her name, "question", or "hello"</option>
        </select>
        <p className="text-xs text-muted-foreground">With it off, the AI listens the entire time the call is live — no name needed. With it on, background talk (TV, passengers) can't trigger her.</p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground flex items-center gap-1.5"><MoonStar className="w-3.5 h-3.5" /> Quiet mode after</label>
        <select value={standby} onChange={(e) => changeStandby(e.target.value)} className={selectCls}>
          <option value="1">1 minute of silence (default)</option>
          <option value="5">5 minutes</option>
          <option value="15">15 minutes</option>
          <option value="60">1 hour</option>
          <option value="240">4 hours</option>
          <option value="0">Never — fully listening all day</option>
        </select>
        <p className="text-xs text-muted-foreground">After this much silence she dozes into standby — the mic stays open, but only a wake-up word (her name, "question", "hello") brings her back. "Never" keeps her fully listening for hours.</p>
      </div>

      <div className="space-y-2">
        <label className="text-xs font-medium text-muted-foreground">On-screen messages during calls</label>
        <select value={msgMode} onChange={(e) => changeMsgMode(e.target.value)} className={selectCls}>
          <option value="always">Always shown on screen</option>
          <option value="fade">Fade away a few seconds after each reply</option>
          <option value="hidden">Voice only — no text pops on screen</option>
        </select>
      </div>
    </div>
  );
}