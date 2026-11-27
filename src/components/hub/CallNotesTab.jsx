import { useState, useRef, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { Mic, Square, Loader2, Save, Search, User, CheckCircle2, AlertCircle, NotebookPen, Plus } from "lucide-react";
import { makeRecentCapture, rememberCapture, isLikelyRepeat } from "@/lib/speechDedupe";
import { setVoiceOnAir } from "@/lib/voiceSessionStore";

/**
 * CallNotesTab — the phone's live call-notes mode. The mic listens for the
 * WHOLE call (you + whoever it can hear — use speakerphone so it catches both
 * sides) and every phrase is captured as a transcript line. Nothing is sent to
 * the AI until you press Save, which turns the transcript into clean notes and
 * files them under the linked contact automatically. Repeated phrases from
 * noisy rooms are dropped so the transcript stays readable.
 */
export default function CallNotesTab() {
  const [listening, setListening] = useState(false);
  const [lines, setLines] = useState([]);
  const [manual, setManual] = useState("");
  const [contact, setContact] = useState(null);
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [micError, setMicError] = useState("");
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const recRef = useRef(null);
  const listeningRef = useRef(false);
  const genRef = useRef(0);
  const token = useRef("notes_" + Math.random().toString(36).slice(2));
  const recentRef = useRef(makeRecentCapture());
  const startedAtRef = useRef(null);
  const contactsRef = useRef(null);
  const scrollRef = useRef(null);

  const stop = () => {
    listeningRef.current = false;
    genRef.current += 1;
    if (recRef.current) { try { recRef.current.abort(); } catch {} }
    setListening(false);
    setVoiceOnAir(false); // the mic is off — the ON AIR button goes away
  };

  // Only one mic app-wide — stand down if the live voice chat or a dictate
  // button takes over, and stop when the sidebar ends the voice session.
  useEffect(() => {
    const takeover = (e) => { if (e.detail?.token && e.detail.token !== token.current) stop(); };
    const endAll = () => stop();
    window.addEventListener("voice-mic-takeover", takeover);
    window.addEventListener("voice-end-session", endAll);
    return () => {
      window.removeEventListener("voice-mic-takeover", takeover);
      window.removeEventListener("voice-end-session", endAll);
      stop();
    };
  }, []);

  // Auto-link the contact: a contact card's call button (open-call-notes)
  // leaves the contact in localStorage; opening notes from a contact page
  // (?id=) preselects it too.
  useEffect(() => {
    (async () => {
      let handoff = null;
      try {
        const s = localStorage.getItem("call_notes_contact");
        if (s) {
          localStorage.removeItem("call_notes_contact");
          const j = JSON.parse(s);
          if (j?.id && Date.now() - (j.at || 0) < 60000) handoff = j;
        }
      } catch {}
      if (!handoff) {
        const urlParams = new URLSearchParams(window.location.search);
        const id = urlParams.get("id") || urlParams.get("contactId") || urlParams.get("contact_id");
        if (id) handoff = { id };
      }
      if (!handoff?.id) return;
      try {
        const c = await base44.entities.Contact.get(handoff.id);
        if (c) setContact({ id: c.id, name: c.name });
      } catch {}
    })();
  }, []);

  useEffect(() => {
    if (!listening) return;
    const iv = setInterval(() => setElapsed(Math.floor((Date.now() - (startedAtRef.current || Date.now())) / 1000)), 1000);
    return () => clearInterval(iv);
  }, [listening]);

  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [lines, saving]);

  const start = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setMicError("Voice capture isn't supported in this browser — try Chrome or Edge on desktop or Android."); return; }
    window.dispatchEvent(new CustomEvent("voice-mic-takeover", { detail: { token: token.current } }));
    setVoiceOnAir(true); // listening — the global ON AIR button must show
    // NOTE: no extra getUserMedia stream here — holding a second mic capture
    // made Android's speech recognition stop hearing the user entirely.
    genRef.current += 1;
    const myGen = genRef.current;
    const r = new SR();
    r.continuous = true;
    r.interimResults = false;
    r.lang = "en-US";
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (!e.results[i].isFinal) continue;
        const t = (e.results[i][0].transcript || "").trim();
        if (!t) continue;
        // Noisy rooms / Wi-Fi switches make recognition re-issue the same
        // phrase or fragments of it — drop repeats.
        if (isLikelyRepeat(recentRef.current, t)) continue;
        rememberCapture(recentRef.current, t);
        setLines(prev => (prev[prev.length - 1] === t ? prev : [...prev, t]));
      }
    };
    r.onend = () => { if (listeningRef.current && genRef.current === myGen) { try { r.start(); } catch {} } };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        listeningRef.current = false;
        setListening(false);
        setVoiceOnAir(false); // nothing is listening anymore — no stuck ON AIR pill
        setMicError("Microphone access was blocked — allow mic permissions and try again.");
      }
    };
    recRef.current = r;
    try {
      r.start();
      listeningRef.current = true;
      setListening(true);
      setMicError("");
      startedAtRef.current = Date.now();
      setElapsed(0);
    } catch { setMicError("Couldn't start the microphone — try again."); }
  };

  const runSearch = async (q) => {
    setSearch(q);
    const t = q.trim().toLowerCase();
    if (t.length < 2) { setMatches([]); return; }
    try {
      if (!contactsRef.current) {
        const pool = await base44.entities.Contact.list("-updated_date", 200);
        contactsRef.current = pool || [];
      }
      const pool = contactsRef.current;
      setMatches(pool.filter(c => (c.name || "").toLowerCase().includes(t) || (c.company || "").toLowerCase().includes(t)).slice(0, 6));
    } catch {}
  };

  const pickContact = (c) => { setContact({ id: c.id, name: c.name }); setSearch(""); setMatches([]); setSaved(false); };

  const addManual = () => {
    const t = manual.trim();
    if (!t) return;
    setLines(prev => [...prev, t]);
    setManual("");
    setSaved(false);
  };

  // Turn the transcript into clean notes and file them: an Activity record
  // (Tasks & Activities) plus, when a contact is linked, the contact's own
  // activity log + call notes — so notes taken on a call made through the app
  // land on that profile automatically.
  const save = async () => {
    const transcript = lines.join("\n").trim();
    if (!transcript || saving) return;
    stop();
    setSaving(true);
    setError("");
    setSaved(false);
    try {
      let s = {};
      try {
        s = await invokeAi({
          prompt: `You turn live-call transcripts into clean, useful sales notes. Contact: ${contact?.name || "not specified"}. Write short, concrete lines — no fluff. Transcript (may be partial, noisy, or one-sided):\n${transcript.slice(0, 9000)}\n\nReturn a concise summary, action items (with owner if mentioned), and follow-ups.`,
          response_json_schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              actionItems: { type: "array", items: { type: "string" } },
              followUps: { type: "array", items: { type: "string" } },
            },
          },
        }) || {};
      } catch {}
      const noteLines = [`📞 Live call notes — ${new Date().toLocaleString()}`];
      if (s.summary) noteLines.push(s.summary);
      if (s.actionItems?.length) noteLines.push("Action items: " + s.actionItems.join("; "));
      if (s.followUps?.length) noteLines.push("Follow-ups: " + s.followUps.join("; "));
      noteLines.push("", "Transcript:", transcript);
      const note = noteLines.join("\n");
      const now = new Date().toISOString();
      await base44.entities.Activity.create({
        type: "call",
        subject: `Live Call Notes — ${contact?.name || "No contact linked"}`,
        description: note,
        status: "completed",
        ...(contact ? { contact_id: contact.id, contact_name: contact.name } : {}),
        owner: "me",
      }).catch(() => {});
      if (contact?.id) {
        const c = await base44.entities.Contact.get(contact.id);
        const log = [...(c.activity_log || []), { type: "call_note", timestamp: now, note, details: "Live AI call notes" }];
        await base44.entities.Contact.update(contact.id, {
          activity_log: log,
          call_notes: s.summary || transcript.slice(0, 300),
          call_count: (c.call_count || 0) + 1,
          last_call_date: now,
          last_activity: now,
        });
      }
      setSaved(true);
      setLines([]);
      setElapsed(0);
      startedAtRef.current = null;
    } catch (e) {
      setError("Save failed: " + (e?.message || ""));
    } finally {
      setSaving(false);
    }
  };

  const fmt = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

  return (
    <div className="h-full flex flex-col bg-background text-foreground">
      {/* Header: contact chip or picker */}
      <div className="px-3 py-2 border-b border-border flex-shrink-0 space-y-1.5">
        <p className="text-[10px] font-semibold uppercase text-muted-foreground flex items-center gap-1">
          <NotebookPen className="w-3 h-3 text-primary" /> Call Notes
          {listening && <span className="text-red-500 font-bold">· {fmt(elapsed)}</span>}
        </p>
        {contact ? (
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 px-2 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium max-w-[75%]">
              <User className="w-3 h-3 flex-shrink-0" /> <span className="truncate">{contact.name}</span>
            </span>
            <button onClick={() => { setContact(null); setSaved(false); }} className="text-[10px] text-muted-foreground hover:text-foreground underline">change</button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 px-2 py-1.5 border border-border rounded-lg">
            <Search className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
            <input value={search} onChange={(e) => runSearch(e.target.value)} placeholder="Log notes under a contact (optional)…" className="flex-1 min-w-0 bg-transparent text-xs focus:outline-none" />
          </div>
        )}
        {matches.length > 0 && !contact && (
          <div className="border border-border rounded-lg divide-y divide-border overflow-hidden">
            {matches.map(c => (
              <button key={c.id} onClick={() => pickContact(c)} className="w-full flex items-center gap-2 px-2 py-1.5 text-left hover:bg-muted">
                <User className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                <span className="text-xs font-medium truncate">{c.name}</span>
                {c.company && <span className="text-[10px] text-muted-foreground truncate">{c.company}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Transcript lines */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-1">
        {micError && <div className="flex items-center gap-1.5 text-[11px] text-destructive"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> {micError}</div>}
        {error && <div className="flex items-center gap-1.5 text-[11px] text-destructive"><AlertCircle className="w-3.5 h-3.5 flex-shrink-0" /> {error}</div>}
        {saved && <div className="flex items-center gap-1.5 text-xs text-green-600 font-medium"><CheckCircle2 className="w-4 h-4 flex-shrink-0" /> Saved{contact ? ` to ${contact.name}` : ""}</div>}
        {lines.length === 0 && !saved && (
          <p className="text-xs text-muted-foreground italic">
            Tap the mic, then make your call — everything it hears gets captured the whole time (use speakerphone so it catches both sides). Nothing goes to the AI until you press Save.
          </p>
        )}
        {lines.map((l, i) => (
          <p key={i} className="text-xs leading-relaxed border-b border-border/50 pb-1">{l}</p>
        ))}
        {saving && <div className="flex items-center gap-1.5 text-xs text-primary"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Summarizing the call…</div>}
      </div>

      {/* Footer: mic + manual add + save */}
      <div className="p-2.5 border-t border-border flex items-center gap-2 flex-shrink-0">
        <button onClick={listening ? stop : start} title={listening ? "Stop listening" : "Listen to the call"} className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 transition-colors text-white ${listening ? "bg-red-500 hover:bg-red-600" : "bg-primary hover:bg-primary/90"}`}>
          {listening ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
        </button>
        <input value={manual} onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addManual(); } }} placeholder="Type a note…" className="flex-1 min-w-0 px-2.5 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none" />
        <button onClick={addManual} disabled={!manual.trim()} className="p-2 text-primary hover:bg-primary/10 rounded-lg disabled:opacity-40 flex-shrink-0" title="Add note"><Plus className="w-4 h-4" /></button>
        <button onClick={save} disabled={!lines.length || saving} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90 disabled:opacity-40 flex-shrink-0">
          {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
        </button>
      </div>
    </div>
  );
}