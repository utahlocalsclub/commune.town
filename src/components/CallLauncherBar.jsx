import { useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { setVoiceOnAir } from "@/lib/voiceSessionStore";
import { Phone, X, Mic, Square, Loader2, CheckCircle2 } from "lucide-react";

/**
 * CallLauncherBar — an AI voice directive places a call with no mouse click,
 * and browsers block tel: handoffs without a user gesture, so this bar puts
 * the call ON SCREEN with a real Call-now button. It can also RECORD the live
 * call (the mic picks up both sides on speakerphone), turn the transcript into
 * AI bullet-point notes, and save them to the called contact's notes — then it
 * opens the contact card so the user SEES it was done.
 */
export default function CallLauncherBar() {
  const [call, setCall] = useState(null);
  const [contactName, setContactName] = useState(null);
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const recRef = useRef(null);
  const recordingRef = useRef(false);
  const transcriptRef = useRef("");
  const timerRef = useRef(null);

  const clearTimer = () => { if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; } };
  const dismissLater = (ms) => { clearTimer(); timerRef.current = setTimeout(() => setCall(null), ms); };

  useEffect(() => {
    const h = (e) => {
      const phone = e.detail?.phone;
      if (!phone) return;
      clearTimer();
      setCall({ phone, contactId: e.detail?.contactId || null });
      setContactName(null);
      setRecording(false); recordingRef.current = false;
      setTranscript(""); transcriptRef.current = "";
      setSaving(false); setSaved(false);
      dismissLater(20000);
      if (e.detail?.contactId) {
        base44.entities.Contact.get(e.detail.contactId).then(c => setContactName(c?.name || null)).catch(() => {});
      }
    };
    window.addEventListener("agent-call", h);
    // The global ON AIR button (or "hang up") stops call recording too.
    const endAll = () => { try { recRef.current?.abort(); } catch {} recordingRef.current = false; setRecording(false); setVoiceOnAir(false); };
    window.addEventListener("voice-end-session", endAll);
    return () => {
      window.removeEventListener("agent-call", h);
      window.removeEventListener("voice-end-session", endAll);
      clearTimer();
      try { recRef.current?.abort(); } catch {}
      setVoiceOnAir(false);
    };
  }, []);

  const startRecording = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Call recording isn't supported in this browser. Try Chrome or Edge on desktop or Android."); return; }
    clearTimer();
    // Stand down any live voice session so the call gets the mic.
    window.dispatchEvent(new CustomEvent("voice-mic-takeover", { detail: { token: "call-capture" } }));
    setVoiceOnAir(true); // recording — the global ON AIR button must show
    const r = new SR();
    r.continuous = true;
    r.interimResults = false;
    r.lang = "en-US";
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          transcriptRef.current += e.results[i][0].transcript + " ";
          setTranscript(transcriptRef.current);
        }
      }
    };
    r.onend = () => { if (recordingRef.current && recRef.current === r) { try { r.start(); } catch {} } };
    recRef.current = r;
    recordingRef.current = true;
    setRecording(true);
    try { r.start(); } catch {}
  };

  const stopRecordingAndSave = async () => {
    recordingRef.current = false;
    try { recRef.current?.abort(); } catch {}
    setRecording(false);
    setVoiceOnAir(false); // recording over — the ON AIR button goes away
    const text = transcriptRef.current.trim();
    // Hand the mic back to the live voice session, if one is running.
    window.dispatchEvent(new CustomEvent("voice-mic-release"));
    if (!text || text.length < 15) { setCall(null); return; }
    if (!call?.contactId) { setCall(null); return; }
    setSaving(true);
    try {
      const res = await invokeAi({
        prompt: `Turn this phone-call transcript into concise bullet-point notes on everything pertinent — who was spoken to, what they wanted, key points, next steps, dates/times, and any commitments made. Use "- " bullets, no headers, max 8 bullets. Ignore filler and anything not pertinent. Transcript:\n\n${text.slice(0, 6000)}`,
      });
      const bullets = (typeof res === "string" ? res : (res?.text || res?.response || "")).trim();
      await base44.entities.Activity.create({
        type: "note",
        subject: `📞 Call notes — ${contactName || call.phone}`,
        description: (bullets || `Call transcript:\n${text}`).slice(0, 5000),
        contact_id: call.contactId,
        status: "completed",
        channel: "phone",
      });
      setSaving(false);
      setSaved(true);
      // Show the user it landed — open the contact card.
      window.dispatchEvent(new CustomEvent("agent-navigate", { detail: { path: `/add-lead?id=${call.contactId}` } }));
      dismissLater(5000);
    } catch (e) {
      console.error("Call notes save failed:", e);
      setSaving(false);
      setCall(null);
    }
  };

  if (!call) return null;
  const digits = String(call.phone).replace(/[^\d+]/g, "");
  const pretty = digits.replace(/^\+?1?(\d{3})(\d{3})(\d{4})$/, "($1) $2-$3") || digits;
  const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] flex items-center gap-3 pl-4 pr-2 py-2 rounded-full bg-card border-2 border-primary/50 shadow-2xl max-w-[94vw]">
      {saving ? (
        <>
          <Loader2 className="w-5 h-5 text-primary animate-spin flex-shrink-0" />
          <p className="text-sm font-medium">Writing AI call notes…</p>
        </>
      ) : saved ? (
        <>
          <div className="w-9 h-9 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-4 h-4 text-white" />
          </div>
          <p className="text-sm font-medium truncate">Notes saved to {contactName || "contact"} — opening their card</p>
        </>
      ) : recording ? (
        <>
          <div className="w-9 h-9 rounded-full bg-red-500 flex items-center justify-center flex-shrink-0 animate-pulse">
            <Mic className="w-4 h-4 text-white" />
          </div>
          <div className="text-left min-w-0">
            <p className="text-sm font-semibold leading-tight">Recording call — {words} words</p>
            <p className="text-[10px] text-muted-foreground">Speakerphone works best — I&apos;ll write the notes when you stop</p>
          </div>
          <button onClick={stopRecordingAndSave} className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-primary text-white text-xs font-semibold hover:bg-primary/90 flex-shrink-0">
            <Square className="w-3 h-3" /> Stop &amp; save notes
          </button>
        </>
      ) : (
        <>
          <div className="w-9 h-9 rounded-full bg-green-500 flex items-center justify-center flex-shrink-0">
            <Phone className="w-4 h-4 text-white" />
          </div>
          <div className="text-left min-w-0">
            <p className="text-sm font-semibold leading-tight">Calling {contactName || pretty}</p>
            <p className="text-[10px] text-muted-foreground">Tap if your phone didn&apos;t ring</p>
          </div>
          <button onClick={() => {
            clearTimer();
            window.open(`tel:${digits}`, "_blank");
            // Auto notes mode: the phone opens on the Call Notes tab for this
            // contact — the AI listens to the whole call and takes the notes.
            if (call.contactId) window.dispatchEvent(new CustomEvent("open-call-notes", { detail: { contactId: call.contactId, contactName } }));
          }} className="px-3 py-1.5 rounded-full bg-primary text-white text-xs font-semibold hover:bg-primary/90 flex-shrink-0">
            Call now
          </button>
          {call.contactId && (
            <button onClick={startRecording} className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full bg-red-500 text-white text-xs font-semibold hover:bg-red-600 flex-shrink-0">
              <Mic className="w-3 h-3" /> Record
            </button>
          )}
          <button onClick={() => setCall(null)} className="p-1.5 text-muted-foreground hover:text-foreground rounded-full hover:bg-muted flex-shrink-0" title="Dismiss">
            <X className="w-3.5 h-3.5" />
          </button>
        </>
      )}
    </div>
  );
}