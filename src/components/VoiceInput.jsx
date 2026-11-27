import { useState, useRef, useEffect } from "react";
import { Mic, ChevronUp, Check } from "lucide-react";
import { useToast } from "@/components/ui/use-toast";
import { formatVoiceNotes } from "@/lib/voiceFormat";

// Rotate the recognizer periodically — a long-running speech session slowly
// loses accuracy and starts truncating, so a fresh one every ~45 seconds
// keeps long dictations sharp. The rotation is invisible to the user: any
// finalized text is flushed BEFORE the switch and listening never stops.
const ROTATE_MS = 45000;

/**
 * VoiceInput — a reusable mic button that transcribes speech to text and
 * streams each finalized phrase to `onTranscript`.
 *
 * Reliability fixes baked in:
 *   - restart guard (no InvalidStateError dead-mic states)
 *   - hard failure detection — if the engine can't restart, the user is told
 *     instead of the bars animating over a dead mic
 *   - mic permission / no-mic / network errors surface as a toast
 *   - live interim text via `onInterim` so the user SEES it working as they talk
 *   - long-dictation session rotation (accuracy stays high past a minute)
 *
 * Two usage modes (pick from the little chevron on the button, remembered
 * across the app):
 *   tap  — click once to start, click again to stop (default)
 *   hold — press and hold the mic; it only listens while held down
 */
export default function VoiceInput({ onTranscript, onInterim, lang = "en-US", className = "", title = "Speak to type", smartFormat = false }) {
  const { toast } = useToast();
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(true);
  const [mode, setMode] = useState(() => {
    try { return localStorage.getItem("dictate_mode") === "hold" ? "hold" : "tap"; } catch { return "tap"; }
  });
  const [menuOpen, setMenuOpen] = useState(false);
  const recRef = useRef(null);
  const listeningRef = useRef(false);
  const startingRef = useRef(false);
  const failCountRef = useRef(0);
  const rotateRef = useRef(null);
  const onTranscriptRef = useRef(onTranscript);
  const onInterimRef = useRef(onInterim);
  const wrapRef = useRef(null);

  useEffect(() => { onTranscriptRef.current = onTranscript; }, [onTranscript]);
  useEffect(() => { onInterimRef.current = onInterim; }, [onInterim]);
  useEffect(() => { listeningRef.current = listening; }, [listening]);

  // Close the options menu when clicking anywhere else
  useEffect(() => {
    const h = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setMenuOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const stopRotate = () => { if (rotateRef.current) { clearInterval(rotateRef.current); rotateRef.current = null; } };
  const startRotate = () => {
    stopRotate();
    rotateRef.current = setInterval(() => {
      const rec = recRef.current;
      if (!rec || !listeningRef.current) return;
      try { rec.stop(); } catch {} // final text flushes first; onend restarts it
    }, ROTATE_MS);
  };

  const tryStart = () => {
    const rec = recRef.current;
    if (!rec || startingRef.current) return;
    startingRef.current = true;
    try { rec.start(); } catch { startingRef.current = false; }
  };

  useEffect(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setSupported(false); return; }
    const rec = new SR();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = lang;
    rec.onstart = () => { startingRef.current = false; failCountRef.current = 0; };
    rec.onresult = (e) => {
      let interimText = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const chunk = r[0].transcript;
        if (r.isFinal) {
          // When smartFormat is on, turn each finalized phrase into clean
          // bulleted, emoji-prefixed lines — great for notes fields.
          onTranscriptRef.current?.(smartFormat ? formatVoiceNotes(chunk) + "\n" : chunk + " ");
        } else {
          interimText += chunk;
        }
      }
      onInterimRef.current?.(interimText);
    };
    rec.onerror = (e) => {
      const err = e.error;
      if (err === "not-allowed" || err === "service-not-allowed") {
        listeningRef.current = false;
        setListening(false);
        stopRotate();
        onInterimRef.current?.("");
        toast({ title: "Microphone blocked", description: "Allow mic access for this site (padlock icon in your browser's address bar), then tap the mic again." });
      } else if (err === "audio-capture") {
        listeningRef.current = false;
        setListening(false);
        stopRotate();
        onInterimRef.current?.("");
        toast({ title: "No microphone found", description: "Connect a mic (or check your input device), then tap the mic again." });
      } else if (err === "network") {
        toast({ title: "Speech service unreachable", description: "Check your internet connection — the mic keeps trying." });
      }
      // 'no-speech' and 'aborted' are routine — the auto-restart handles them.
    };
    rec.onend = () => {
      startingRef.current = false;
      if (!listeningRef.current) return;
      failCountRef.current += 1;
      if (failCountRef.current > 4) {
        // The engine restarted itself 4+ times without ever starting cleanly —
        // it's dead. Stop pretending to listen and tell the user.
        listeningRef.current = false;
        setListening(false);
        stopRotate();
        onInterimRef.current?.("");
        toast({ title: "Mic stopped", description: "Tap the mic to start listening again." });
        return;
      }
      // Keep listening across the browser's auto-stop so long pauses don't
      // cut the mic off; the tiny delay avoids start/stop races.
      setTimeout(() => { if (listeningRef.current) tryStart(); }, 150);
    };
    recRef.current = rec;
    return () => { try { rec.abort(); } catch {} stopRotate(); };
  }, [lang]);

  // Stand down when a live voice session takes over the mic — prevents the
  // dictate button and a voice chat from both listening at once (echo/dupes).
  useEffect(() => {
    const h = () => {
      if (!listeningRef.current) return;
      listeningRef.current = false;
      setListening(false);
      stopRotate();
      onInterimRef.current?.("");
      try { recRef.current?.abort(); } catch {}
    };
    window.addEventListener("voice-mic-takeover", h);
    return () => window.removeEventListener("voice-mic-takeover", h);
  }, []);

  const startListening = () => {
    if (!supported) {
      toast({ title: "Voice input isn't supported", description: "Try Chrome or Edge on desktop or Android." });
      return;
    }
    listeningRef.current = true;
    setListening(true);
    failCountRef.current = 0;
    tryStart();
    startRotate();
  };

  const stopListening = () => {
    listeningRef.current = false;
    setListening(false);
    stopRotate();
    onInterimRef.current?.("");
    try { recRef.current?.stop(); } catch {}
  };

  const setModeAndSave = (m) => {
    if (listening && m !== mode) stopListening();
    setMode(m);
    try { localStorage.setItem("dictate_mode", m); } catch {}
    setMenuOpen(false);
  };

  const holdDown = (e) => { if (mode === "hold") { e.preventDefault(); startListening(); } };
  const holdUp = () => { if (mode === "hold" && listeningRef.current) stopListening(); };

  return (
    <span ref={wrapRef} className={`relative inline-flex items-center gap-0.5 ${className}`}>
      <button
        type="button"
        onClick={mode === "tap" ? (listening ? stopListening : startListening) : undefined}
        onPointerDown={holdDown}
        onPointerUp={holdUp}
        onPointerLeave={holdUp}
        onContextMenu={e => { if (mode === "hold") e.preventDefault(); }}
        title={mode === "hold" ? "Hold to talk — press and hold, release when done" : listening ? "Listening — click to stop" : title}
        aria-label={title}
        className={`flex items-center justify-center transition-colors ${listening ? "text-red-500" : "text-muted-foreground hover:text-primary"}`}
      >
        {listening ? (
          <span className="flex items-end gap-0.5 h-4 origin-bottom">
            <span className="w-0.5 bg-red-500 rounded-full origin-bottom animate-voice-wave" style={{ height: "100%", animationDelay: "0ms" }} />
            <span className="w-0.5 bg-red-500 rounded-full origin-bottom animate-voice-wave" style={{ height: "100%", animationDelay: "150ms" }} />
            <span className="w-0.5 bg-red-500 rounded-full origin-bottom animate-voice-wave" style={{ height: "100%", animationDelay: "300ms" }} />
            <span className="w-0.5 bg-red-500 rounded-full origin-bottom animate-voice-wave" style={{ height: "100%", animationDelay: "450ms" }} />
          </span>
        ) : (
          <Mic className="w-4 h-4" />
        )}
      </button>
      <button
        type="button"
        onClick={() => setMenuOpen(o => !o)}
        title="Mic options — tap or hold to talk"
        aria-label="Mic options"
        className="text-muted-foreground/60 hover:text-primary transition-colors"
      >
        <ChevronUp className="w-3 h-3" />
      </button>
      {menuOpen && (
        <div className="absolute bottom-full right-0 mb-1 z-50 w-64 bg-card border border-border rounded-xl shadow-xl py-1.5 text-left">
          <p className="px-3 py-1 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">How to use the mic</p>
          <button onClick={() => setModeAndSave("tap")} className="w-full flex items-start gap-2 px-3 py-1.5 text-[11px] hover:bg-muted text-left">
            <span className="flex-1">Tap to talk<span className="block text-[10px] text-muted-foreground">Click once — the mic stays on until you click it again.</span></span>
            {mode === "tap" && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
          </button>
          <button onClick={() => setModeAndSave("hold")} className="w-full flex items-start gap-2 px-3 py-1.5 text-[11px] hover:bg-muted text-left">
            <span className="flex-1">Hold to talk<span className="block text-[10px] text-muted-foreground">Press and hold the mic — it only listens while it's held down.</span></span>
            {mode === "hold" && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
          </button>
          {listening && (
            <>
              <div className="border-t border-border my-1" />
              <button onClick={() => { stopListening(); setMenuOpen(false); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-muted text-left text-red-500">
                <Mic className="w-3.5 h-3.5" /> Stop listening
              </button>
            </>
          )}
        </div>
      )}
    </span>
  );
}