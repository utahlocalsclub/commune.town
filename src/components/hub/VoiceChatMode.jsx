import { useState, useRef, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi, invokeAiSpeak, invokeAiTranscribe } from "@/lib/aiBackend";
import { getPlanGateContext } from "@/lib/planGate";
import { useAuth } from "@/lib/AuthContext";
import { Mic, X, Volume2, VolumeX, Loader2, Send, ArrowRight, AudioLines, Maximize2, Minimize2, Check, ChevronDown, ChevronUp, BookOpen, Phone, Video, Minus, Square, NotebookPen, Save, Copy, MicOff } from "lucide-react";
import AgentAvatar from "./AgentAvatar";
import { getOrCreateAgentConversation, leaveAgentVoicemail } from "@/lib/agentConversations";
import { parseDirectives, executeDirectives } from "@/lib/agentDirectives";
import { APP_ACTIONS_PROMPT } from "@/lib/agentActionPrompt";
import { setVoiceOnAir, claimMic, releaseMic, ownsMic } from "@/lib/voiceSessionStore";
import { makeRecentCapture, rememberCapture, isLikelyRepeat } from "@/lib/speechDedupe";
import { matchFileIntent, matchMediaByName, matchLibraryMedia, extractDocumentText, splitIntoChunks, fileNameFromUrl, mediaKind, buildFileManifest } from "@/lib/agentFiles";
import { loadVideoActions, matchVideoIntent, kindOfUrl } from "@/lib/videoActions";
import { useSignedUrl, resolveMediaUrl } from "@/lib/privateMedia";
import CallParticipants from "./CallParticipants";
import AwayCallScreen from "./AwayCallScreen";
import NotesOptionsModal from "./NotesOptionsModal";
import RecapModal from "./RecapModal";
import { saveVoiceTranscript } from "@/lib/voiceArchive";

// Wake-word gate: with the wake word on (user toggle or auto-standby), only
// speech addressed to the AI ("Naomi, pull up my calendar") becomes a command —
// TV, traffic, music, or other people talking are heard but never sent. Every
// AI wakes on hearing their OWN name, and they all also answer to the generic
// wake words "question" and "hello". The wake word itself is stripped; a bare
// wake word counts as a ping that wakes her without sending any text.
// Fuzzy word similarity (1 = identical, 0 = totally different). Whisper never
// hears a name the same way twice ("Naomi" -> "nayomi", "nomi", "know me"),
// so an exact-match gate dropped EVERY command and she looked deaf.
function wordSimilarity(a, b) {
  const m = a.length, n = b.length;
  if (!m || !n) return 0;
  if (a === b) return 1;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++)
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

// Common ways Whisper mishears wake names/words.
const WAKE_VARIANTS = {
  naomi: ["naomi", "nayomi", "nayome", "nayomee", "nomi", "nomy", "naomee", "naome", "nomey", "knowme"],
  question: ["question", "questions", "questioning", "quest"],
  hello: ["hello", "helo", "helloo", "yellow"],
  // Secret universal wake words — every AI also answers to these: "Computer",
  // "Hey Computer" (heard as the joined pair), "thank you" and "perfect".
  computer: ["computer", "computers", "compute", "heycomputer"],
  thankyou: ["thankyou", "thankyouu", "thanku"],
  perfect: ["perfect", "prefect", "perfectly", "prefectly"],
};

function wakeWordList(wakeNames = []) {
  const names = (wakeNames || [])
    .map(n => String(n || "").trim().split(/\s+/)[0].replace(/[^a-z0-9]/gi, "").toLowerCase())
    .filter(n => n.length > 1);
  const list = [...names];
  [...names, "question", "hello", "computer", "thankyou", "perfect"].forEach(w => (WAKE_VARIANTS[w] || []).forEach(v => { if (!list.includes(v)) list.push(v); }));
  return list;
}

// A transcript word counts as the wake word when it's exact, close enough
// (typo-level similarity), or a prefix of the name (clipped first take).
function wordMatchesWake(word, names) {
  if (word.length < 3) return false;
  return names.some(n =>
    word === n ||
    wordSimilarity(word, n) >= 0.65 ||
    (n.length >= 4 && word.length >= 4 && (n.startsWith(word) || word.startsWith(n)))
  );
}

function extractCommand(raw, wakeOn, wakeNames = []) {
  const t = (raw || "").trim();
  if (t.length < 2) return "";
  if (!wakeOn) return t;
  const names = wakeWordList(wakeNames);
  if (!names.length) return "";
  const words = t.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().split(" ");
  // Leading fillers ("hey", "ok", "okay") don't count as the wake word itself.
  const start = (words[0] === "hey" || words[0] === "ok" || words[0] === "okay") ? 1 : 0;
  for (let i = start; i < words.length; i++) {
    let endIdx = -1;
    if (wordMatchesWake(words[i], names)) endIdx = i;
    // A name heard as TWO words ("know" + "me") matches the joined pair.
    else if (i + 1 < words.length && wordMatchesWake(words[i] + words[i + 1], names)) endIdx = i + 1;
    if (endIdx >= 0) {
      const rest = words.slice(endIdx + 1).join(" ");
      return rest || " "; // bare wake word = a ping: she wakes without sending text
    }
  }
  return "";
}

// Does this AI have anything to show on video? (Video Chat Media studio
// clips are checked separately once loaded — this covers profile media.)
function hasVideo(a) {
  return !!((a?.profile_media || []).some(m => m.type === "video" || m.type === "gif") || a?.profile_video_url);
}

// "Call Naomi" / "call the Chief Strategy Officer" — match the spoken target
// against each AI's name, job title, or description, fuzzily (Whisper never
// hears a name the same way twice). Returns { agent, video } or null.
// Fuzzy agent-matching core — scores a spoken/typed target against each AI's
// name, job title, role, and description (Whisper never hears a name the same
// way twice). Returns the best agent scoring >= 0.45, or null.
function bestAgentMatch(target, candidates) {
  let best = null, bestScore = 0;
  for (const a of (candidates || []).filter(Boolean)) {
    let score = 0;
    for (const f of [a.name, a.job_title, a.role, a.description]) {
      if (!f) continue;
      const s = String(f).toLowerCase();
      if (s === target || s.includes(target) || target.includes(s)) score = Math.max(score, 0.95);
      else score = Math.max(score, wordSimilarity(target, s));
    }
    // Multiword names heard across words ("call chief strategy officer")
    const nameWords = String(a.name || "").toLowerCase().split(" ").filter(w => w.length > 2);
    const tWords = target.split(" ");
    if (nameWords.length > 1 && nameWords.filter(w => tWords.includes(w)).length >= 2) score = Math.max(score, 0.85);
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return bestScore >= 0.45 ? best : null;
}

// "Call Naomi" / "call the Chief Strategy Officer" — match the spoken target
// against each AI's name, job title, or description, fuzzily. Returns
// { agent, video } or null.
function matchAgentForCall(text, candidates) {
  const t = (text || "").toLowerCase();
  const m = t.match(/\b(?:call|phone|ring|dial)\s+(.+)/);
  const wantsVideo = /\bvideo\b/.test(m ? m[1] : t);
  const list = (candidates || []).filter(Boolean);
  if (!m) return /\b(?:call|dial|phone)\b/.test(t) && list.length ? { agent: list[0], video: wantsVideo } : null;
  const target = m[1].replace(/\b(?:on video|video|please|now|for me)\b/g, "").trim();
  if (!target) return list.length ? { agent: list[0], video: wantsVideo } : null;
  const best = bestAgentMatch(target, list);
  return best ? { agent: best, video: wantsVideo } : null;
}

// "Bring in <name>" / "get <name> on the call" / "add <name>" — match the
// named AI to JOIN the current call (vs. "call <name>", which transfers to
// them, or "team chat", which joins everyone).
function matchAgentToJoin(text, candidates) {
  const t = (text || "").toLowerCase();
  const m = t.match(/\b(?:bring|add|get|put|pull|invite)\s+(?:in\s+)?(.+)/);
  if (!m) return null;
  const target = m[1]
    .replace(/\b(?:the call|the line|call|video|on|onto|into|in|to|with us|over here|please|now)\b/g, " ")
    .replace(/\s+/g, " ").trim();
  if (!target || target.length < 2) return null;
  return bestAgentMatch(target, candidates);
}

// Quiet-mode delay: how long she listens silently before dozing into standby
// (minutes, set in the phone settings; 0 = never doze — fully listening all day).
const getStandbyMs = () => {
  const mins = Number(localStorage.getItem("voice_standby_minutes"));
  if (mins === 0) return 0;
  return (mins > 0 ? mins : 1) * 60000;
};

/**
 * VoiceChatMode — a continuous, hands-free voice conversation with an agent.
 *
 * The conversation transcript is the heart of the screen. The mic stays live
 * across the browser's auto-stop, speech auto-submits after a pause, the
 * agent's reply is spoken aloud (say "Naomi" to cut her off mid-sentence), any
 * app directives run automatically, and after ~60 seconds of silence the
 * session dozes into standby — it keeps the mic open but only wakes when the
 * user says "Naomi", so TV/music/passengers can't trigger it while the user
 * is driving or watching something. Every exchange is recorded and learned
 * from. Built-in agents use the SHARED conversation, so voice carries into the
 * text chats too.
 */
export default function VoiceChatMode({ activeAgent, onClose, agents = [], onSwitchAgent, wallpaper, stretched, onToggleStretch }) {
  // Spoken confirmations for the quick toggles — instant feedback the moment
  // a button is pressed, using the browser's built-in voice (no credits).
  const announce = (text) => { try { window.speechSynthesis?.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.1; window.speechSynthesis?.speak(u); } catch {} };
  const { user } = useAuth();
  // On-screen messages: always visible, fade out a few seconds after each
  // exchange, or voice-only with no text popping on screen at all.
  const setMsgModeSafe = (m) => {
    setMsgMode(m);
    try { localStorage.setItem("voice_msg_mode", m); } catch {}
    announce(m === "always" ? "Messages always shown." : m === "fade" ? "Messages fade away a few seconds after I reply." : "Voice only mode. No text on screen.");
  };
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  // Read-aloud + media: the document currently being read (progress lives in a
  // ref so "continue" resumes), and the video/audio panel over the call.
  const readingRef = useRef(null); // { name, chunks: [], idx, done }
  const [readingLabel, setReadingLabel] = useState(null);
  const [mediaOverlay, setMediaOverlay] = useState(null); // { url, name, playlist? }
  // Video-chat media engine — this AI's looping actions, keyword-triggered
  // clips, and transition videos (AI Hub → Edit → Video Chat Media).
  const [vcActions, setVcActions] = useState([]);
  const [vcTransitions, setVcTransitions] = useState([]);
  const [vcPlay, setVcPlay] = useState(null); // { action, videoIdx } — null = default idle scene
  const vcPendingRef = useRef(null); // action queued after a transition finishes
  const [processing, setProcessing] = useState(false);
  const [muted, setMuted] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [conversation, setConversation] = useState([]);
  // The AI whose voice is speaking right now — their face/video shows while
  // they talk, and their tile lights up.
  const [speakingId, setSpeakingId] = useState(null);
  const [active, setActive] = useState(false);
  const [lastAction, setLastAction] = useState(null);
  const [standby, setStandby] = useState(false);
  // Phone-call flow: dialer (say or tap who to call) → ringing → connected.
  // The mic in the dialer ONLY listens for "call <name>" — TV, passengers,
  // and anything else are heard but never act.
  const [callState, setCallState] = useState("dialer");
  const [ringing, setRinging] = useState(null); // { agent, video }
  // Away (voicemail) — calling an AI that's away: their away message plays
  // and the caller can leave a message for when they're back.
  const [awayAgent, setAwayAgent] = useState(null);
  const [awayInput, setAwayInput] = useState("");
  const [awayLeft, setAwayLeft] = useState(false); // confirmation shown once a message is left
  const [videoOn, setVideoOn] = useState(false);
  // Notes mode — the AI listens to the whole conversation and takes notes
  // WITHOUT talking back. Press the Notes button again to compile everything
  // it heard into clean notes you can copy or save to a contact.
  const [notesMode, setNotesMode] = useState(false);
  const notesModeRef = useRef(false);
  const notesRef = useRef([]);
  const [notesLines, setNotesLines] = useState([]);
  const [notesCompiling, setNotesCompiling] = useState(false);
  const [notesResult, setNotesResult] = useState(null); // { note }
  const [notesSaving, setNotesSaving] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [notesSearch, setNotesSearch] = useState("");
  const [notesMatches, setNotesMatches] = useState([]);
  const [notesContact, setNotesContact] = useState(null);
  // Notes 2.0 — options popup (transcript / audio / video), the compiled
  // recap, and the recording engines behind them.
  const [notesOptionsOpen, setNotesOptionsOpen] = useState(false);
  const [notesRecap, setNotesRecap] = useState(null); // { recap, transcript, media }
  const [notesRecording, setNotesRecording] = useState(null); // { transcript, audio, video, camera }
  const [notesRecSecs, setNotesRecSecs] = useState(0);
  const [notesCamStream, setNotesCamStream] = useState(null);
  const notesMediaRef = useRef([]);    // finished uploads: [{ kind, uri, name }]
  const notesUploadsRef = useRef([]);  // in-flight upload promises
  const notesAudioRecRef = useRef(null);
  const notesVideoRecRef = useRef(null);
  const notesVideoStreamRef = useRef(null);
  const notesTimerRef = useRef(null);
  const callStateRef = useRef("dialer");
  const ringTimerRef = useRef(null);

  const audioRef = useRef(null);
  // Mic engine — works where the Web Speech API hears nothing (many Android
  // phones, all of iOS): one persistent getUserMedia stream + an energy VAD
  // drives a MediaRecorder; each finished phrase is uploaded and transcribed
  // (Whisper), then flows through the same gating/dedupe/submit pipeline.
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const analyserRef = useRef(null);
  const micRecRef = useRef(null);
  const recActiveRef = useRef(false);
  const recStartRef = useRef(0);
  const vadOnRef = useRef(false);
  const partsRef = useRef([]);
  const [transcribing, setTranscribing] = useState(false);
  const convsRef = useRef({});        // per-agent conversation objects (group calls)
  const audioStopRef = useRef(null);  // resolver for the audio currently playing (barge-in)
  const queueStopRef = useRef(false); // stops the speaking queue on interrupt
  const activeRef = useRef(false);
  const listeningRef = useRef(false);
  const bufferRef = useRef("");      // finalized speech since last send
  const speakMutedRef = useRef(false);
  const speakingRef = useRef(false);
  const processLock = useRef(false);
  const lastSpeechRef = useRef(0);   // last time speech arrived — auto-send + standby
  const recentCaptureRef = useRef(makeRecentCapture());  // recently heard phrases — repeat suppression
  const lastSubmittedRef = useRef({ text: "", at: 0 });  // last thing sent — echo suppression
  const sessionToken = useRef(Math.random().toString(36).slice(2)); // one mic app-wide
  // Voice archive — everything said in this session (the user + the AIs) is
  // saved to the user's private, searchable transcript archive, so they can
  // ask Naomi to recall anything from past conversations. Flushed in chunks
  // as the conversation grows and once more when the call ends.
  const archiveIdRef = useRef(null);  // this session's VoiceTranscript record
  const archiveIdxRef = useRef(0);    // conversation entries already archived
  const flushArchive = async () => {
    const entries = conversation.slice(archiveIdxRef.current);
    if (!entries.length) return;
    archiveIdxRef.current = conversation.length;
    try {
      archiveIdRef.current = await saveVoiceTranscript({
        recordId: archiveIdRef.current, agent: activeAgent,
        entries, sessionId: sessionToken.current,
      });
    } catch (e) { console.error("voice archive save failed:", e); }
  };
  useEffect(() => {
    if (conversation.length - archiveIdxRef.current >= 25) flushArchive();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversation]);
  const standbyRef = useRef(false);
  const noiseFloorRef = useRef(0.003); // room noise baseline — the VAD rides above it
  const scrollRef = useRef(null);
  const [wakeWord, setWakeWord] = useState(() => localStorage.getItem("voice_wake_word") === "1");
  const [msgMode, setMsgMode] = useState(() => { const m = localStorage.getItem("voice_msg_mode"); return ["always", "fade", "hidden"].includes(m) ? m : "always"; });
  const [lastConvAt, setLastConvAt] = useState(0);
  const [, setFadeTick] = useState(0);
  const wakeWordRef = useRef(wakeWord);
  const [micError, setMicError] = useState(""); // shown in the footer instead of a blocking alert
  // Mic usage modes: tap (click once on, click again off) or hold (push-to-talk).
  const [micMode, setMicMode] = useState(() => localStorage.getItem("voice_mic_mode") === "hold" ? "hold" : "tap");
  const [micMenuOpen, setMicMenuOpen] = useState(false);
  const micMenuRef = useRef(null);
  const holdingRef = useRef(false);
  // Voice settings menu (header) — the AI voice, its mute, and the wake word
  // live together in ONE box so the top bar stays clean.
  const [voiceMenuOpen, setVoiceMenuOpen] = useState(false);
  const voiceMenuRef = useRef(null);
  const [gatedNote, setGatedNote] = useState(""); // wake-word gate dropped a phrase — say so instead of looking deaf
  const gateTimerRef = useRef(null);
  // Group voice calls — Naomi stays the primary AI; other AI employees can join.
  const [joined, setJoined] = useState([]);
  const joinedRef = useRef([]);
  useEffect(() => { joinedRef.current = joined; }, [joined]);
  // Wake words for the gate — every AI on the call wakes on their own name,
  // plus the generic "question" and "hello".
  const wakeNamesRef = useRef([]);
  useEffect(() => { wakeNamesRef.current = [activeAgent?.name, ...joined.map(a => a.name)]; }, [activeAgent?.name, joined]);
  useEffect(() => { wakeWordRef.current = wakeWord; }, [wakeWord]);
  useEffect(() => {
    const h = (e) => {
      if (micMenuRef.current && !micMenuRef.current.contains(e.target)) setMicMenuOpen(false);
      if (voiceMenuRef.current && !voiceMenuRef.current.contains(e.target)) setVoiceMenuOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  useEffect(() => { standbyRef.current = standby; }, [standby]);
  useEffect(() => { callStateRef.current = callState; }, [callState]);
  // "Turn on your video" — the AI can flip its video on/off mid-call
  // (video_on / video_off directives).
  useEffect(() => {
    const on = () => setVideoOn(true);
    const off = () => setVideoOn(false);
    window.addEventListener("voice-video-on", on);
    window.addEventListener("voice-video-off", off);
    return () => { window.removeEventListener("voice-video-on", on); window.removeEventListener("voice-video-off", off); };
  }, []);
  // Fade mode: bubbles clear ~6s after the last exchange — track when the
  // conversation last changed and tick once a second so the fade expiry
  // re-renders even when nothing else is happening.
  useEffect(() => { if (conversation.length) setLastConvAt(Date.now()); }, [conversation.length]);
  useEffect(() => { if (msgMode !== "fade") return; const iv = setInterval(() => setFadeTick(t => t + 1), 1000); return () => clearInterval(iv); }, [msgMode]);

  const isBuiltin = activeAgent?.builtin || activeAgent?.is_builtin;

  // Load this AI's video-chat actions (idle scene loops, keyword clips,
  // transition videos).
  useEffect(() => {
    let dead = false;
    setVcPlay(null);
    vcPendingRef.current = null;
    loadVideoActions(activeAgent?.id).then(({ actions, transitions }) => {
      if (dead) return;
      setVcActions(actions);
      setVcTransitions(transitions);
      // Idle = the default action, opening on a random video so each call can
      // show a different one of her clips.
      const def = actions.find(a => a.is_default) || actions[0];
      if (def && (def.videos || []).length) setVcPlay({ action: def, videoIdx: Math.floor(Math.random() * def.videos.length) });
    });
    return () => { dead = true; };
  }, [activeAgent?.id]);

  // Naomi (or whoever is primary) can pull another AI employee into the call
  // ("add_agent" directive), so the user can talk to both at once.
  useEffect(() => {
    const addH = (e) => {
      const id = e.detail?.agent;
      if (!id || id === activeAgent?.id) return;
      const a = agents.find(x => x.id === id);
      if (!a) return;
      setJoined(j => (j.some(x => x.id === id) ? j : [...j, a]));
    };
    const removeH = (e) => { const id = e.detail?.agent; setJoined(j => j.filter(x => x.id !== id)); };
    window.addEventListener("voice-add-agent", addH);
    window.addEventListener("voice-remove-agent", removeH);
    return () => { window.removeEventListener("voice-add-agent", addH); window.removeEventListener("voice-remove-agent", removeH); };
  }, [agents, activeAgent?.id]);

  useEffect(() => { activeRef.current = active; }, [active]);
  useEffect(() => { listeningRef.current = listening; }, [listening]);
  useEffect(() => { speakMutedRef.current = muted; }, [muted]);
  useEffect(() => { speakingRef.current = speaking; }, [speaking]);

  // Entering the voice view opens the PHONE: a dialer that listens for
  // "call <name>" (or taps). The mic never opens into a full conversation
  // until an AI "answers". With "start muted" set in Settings the dialer's
  // mic waits too. Leaving the view stops the mic fully (OFF AIR).
  useEffect(() => {
    let auto = false;
    try { auto = localStorage.getItem("voice_auto_on_air") === "1"; } catch {}
    // Intercom: opening the phone rings straight through to the AI (short
    // ring, video on for the official site AI) — like they're in the next
    // office — so the user is talking to their assistant within a second.
    let intercom = true;
    try { intercom = localStorage.getItem("voice_auto_intercom") !== "0"; } catch {}
    if (intercom && activeAgent) {
      startDialer().then(() => startCall(activeAgent, (activeAgent?.builtin_id || activeAgent?.id) === "naomi", 900));
      return () => stopAll();
    }
    if (auto) startDialer();
    return () => stopAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The sidebar ON AIR button can end the live session from anywhere.
  useEffect(() => {
    const h = () => stopSession();
    window.addEventListener("voice-end-session", h);
    return () => window.removeEventListener("voice-end-session", h);
  }, []);

  // Only one mic app-wide: when another voice surface starts listening, pause
  // this one instead of both capturing at once (double text + echo).
  useEffect(() => {
    const h = (e) => { if (e.detail?.token && e.detail.token !== sessionToken.current) stopRecognition(); };
    window.addEventListener("voice-mic-takeover", h);
    return () => window.removeEventListener("voice-mic-takeover", h);
  }, []);

  // When the call recorder finishes (Stop & save notes), it hands the mic
  // back — resume the live voice session automatically. (startRecognition is
  // declared below with useCallback and is stable — referenced at run time.)
  useEffect(() => {
    const h = () => { if (activeRef.current && !listeningRef.current && !processLock.current && !speakingRef.current) resumeRecognition(); };
    window.addEventListener("voice-mic-release", h);
    return () => window.removeEventListener("voice-mic-release", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [conversation, transcript, processing, speaking]);

  // Pause the mic engine — stop any in-flight recording and halt the VAD
  // loop. The stream stays open so resuming is instant.
  const stopRecognition = () => {
    vadOnRef.current = false;
    if (recActiveRef.current) flushRecorder();
    listeningRef.current = false;
    setListening(false);
  };

  // Resume from a pause (AI finished speaking / call notes released the mic).
  // Only the surface that OWNS the mic may resume — if another AI's session
  // (or dictation) claimed it, this one stays paused: ONE AI listens at a time.
  const resumeRecognition = () => {
    if (!ownsMic(sessionToken.current)) return;
    if (!activeRef.current || vadOnRef.current || callStateRef.current === "ringing") return;
    if (!streamRef.current) { startCapture(); return; }
    vadOnRef.current = true;
    listeningRef.current = true;
    setListening(true);
    vadLoop();
  };

  const stopAll = () => {
    if (ringTimerRef.current) { clearTimeout(ringTimerRef.current); ringTimerRef.current = null; }
    try { stopNotesRecorders(); } catch {} // a hung-up call stops notes recording too
    releaseMic(sessionToken.current); // the mic is free for another surface again
    activeRef.current = false;
    queueStopRef.current = true;
    setVoiceOnAir(false); // the sidebar badge follows the real mic state
    if (audioStopRef.current) audioStopRef.current();
    setActive(false);
    setStandby(false);
    standbyRef.current = false;
    stopRecognition();
    // Release the mic stream + audio context fully on session end.
    if (streamRef.current) { try { streamRef.current.getTracks().forEach(t => t.stop()); } catch {} streamRef.current = null; }
    if (audioCtxRef.current) { try { audioCtxRef.current.close(); } catch {} audioCtxRef.current = null; }
    analyserRef.current = null;
    if (audioRef.current) { try { audioRef.current.pause(); } catch {} }
    setSpeaking(false);
    setTranscribing(false);
  };

  // ===== The mic engine =====
  // One persistent getUserMedia stream + energy VAD drives a MediaRecorder;
  // every finished phrase is uploaded and transcribed (Whisper). Unlike the
  // Web Speech API, this hears the user on Android and iOS, and follows
  // Bluetooth headsets automatically (they're the system's default input).
  const startCapture = async () => {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setMicError("Voice input isn't supported in this browser.");
      return false;
    }
    if (!activeRef.current) return false;
    // Only ONE mic at a time across the whole app — tell dictation buttons
    // and any other voice session to stand down before this one starts.
    window.dispatchEvent(new CustomEvent("voice-mic-takeover", { detail: { token: sessionToken.current } }));
    claimMic(sessionToken.current); // this session owns the mic from here on
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      releaseMic(sessionToken.current);
      activeRef.current = false; setActive(false);
      setMicError("Microphone access was blocked — allow mic permissions and try again.");
      return false;
    }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") { try { ctx.resume(); } catch {} }
      audioCtxRef.current = ctx;
      const an = ctx.createAnalyser();
      an.fftSize = 1024;
      ctx.createMediaStreamSource(streamRef.current).connect(an);
      analyserRef.current = an;
    } catch {}
    vadOnRef.current = true;
    listeningRef.current = true;
    setListening(true);
    setMicError("");
    vadLoop();
    return true;
  };

  // Energy loop — starts a recording when speech begins, stops it once the
  // user pauses, and hands the finished phrase to transcription.
  const vadLoop = () => {
    if (!vadOnRef.current) return;
    const an = analyserRef.current;
    if (an && !speakingRef.current) {
      const buf = new Float32Array(an.fftSize);
      try { an.getFloatTimeDomainData(buf); } catch { setTimeout(vadLoop, 150); return; }
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      const now = Date.now();
      // Adaptive threshold: rides above the room's noise floor so traffic/TV
      // never trips the recorder, while quiet talkers still register. Polling
      // fast (70ms) so the recorder starts before the first word is half-said.
      const speakingNow = rms > Math.max(0.007, noiseFloorRef.current * 2.6);
      if (speakingNow) lastSpeechRef.current = now;
      else if (!recActiveRef.current) noiseFloorRef.current = Math.min(0.02, noiseFloorRef.current * 0.9 + rms * 0.1);
      if (speakingNow && !recActiveRef.current && !processLock.current) startRecorder();
      else if (!speakingNow && recActiveRef.current && now - lastSpeechRef.current > 1500) flushRecorder();
    }
    setTimeout(vadLoop, 70);
  };

  const startRecorder = () => {
    try {
      const mime = window.MediaRecorder.isTypeSupported?.("audio/webm") ? "audio/webm"
        : window.MediaRecorder.isTypeSupported?.("audio/mp4") ? "audio/mp4" : "";
      const rec = new MediaRecorder(streamRef.current, mime ? { mimeType: mime } : undefined);
      partsRef.current = [];
      rec.ondataavailable = (e) => { if (e.data?.size) partsRef.current.push(e.data); };
      rec.onstop = () => transcribeChunk();
      rec.start();
      micRecRef.current = rec;
      recActiveRef.current = true;
      recStartRef.current = Date.now();
    } catch { recActiveRef.current = false; }
  };

  const flushRecorder = () => {
    const rec = micRecRef.current;
    micRecRef.current = null;
    recActiveRef.current = false;
    if (!rec) return;
    // A very short blip is noise, not speech — discard it.
    if (Date.now() - (recStartRef.current || 0) < 500) { try { rec.onstop = null; rec.stop(); } catch {} return; }
    try { rec.stop(); } catch {}
  };

  const transcribeChunk = async () => {
    const parts = partsRef.current;
    partsRef.current = [];
    if (!parts.length) return;
    const blob = new Blob(parts, { type: parts[0]?.type || "audio/webm" });
    if (blob.size < 3000) return;
    setTranscribing(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadPublicFile({ file: new File([blob], "speech.webm", { type: blob.type }) });
      const res = await invokeAiTranscribe({ audio_url: file_url });
      const text = (typeof res === "string" ? res : res?.text || "").trim();
      if (text) handleTranscript(text);
    } catch {} finally { setTranscribing(false); }
  };

  // A freshly transcribed phrase flows through the wake-word gate, repeat
  // suppression, and the pending buffer — same pipeline as before.
  // Whisper hallucinations on background noise — a phrase that is ONLY one of
  // these is noise, never a real command (random words she used to answer).
  const HALLUCINATIONS = new Set([
    "thank you", "thanks", "thank you so much", "thank you very much", "thanks for watching",
    "thank you for watching", "subtitles by", "amara", "amara.org", "you", "bye", "okay", "ok",
    "mm", "mmm", "hmm", "uh huh", "you know", "like", "mmm hmm", "music", "la la",
  ]);

  const handleTranscript = (t) => {
    lastSpeechRef.current = Date.now();
    const plain = (t || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    if (plain.length < 2 || HALLUCINATIONS.has(plain)) return; // ASR noise, not speech
    // "Hang up" — the universal verbal kill switch: ends the call, stops the
    // mic, and silences the AI instantly, in any phone state.
    if (/\bhang ?up\b/.test(plain)) { endCall(); return; }
    // Notes mode — she listens silently and writes down everything heard;
    // nothing goes to the AI and she never talks back.
    if (notesModeRef.current) {
      const line = (t || "").trim();
      if (line) { notesRef.current = [...notesRef.current, line]; setNotesLines(notesRef.current); }
      return;
    }
    // DIALER / RINGING: the phone is a phone — the only thing it acts on is
    // "call <name>". Everything else (TV, passengers, background talk) is
    // heard but never triggers anything.
    const isTeamCall = /\bteam (?:voice |video )?chat\b|\bteam call\b|\bcall everyone\b|\bconference call\b|\bget (?:everyone|the team) (?:on|in)\b/.test(plain);
    if (callStateRef.current !== "connected") {
      // Away (voicemail): everything the caller says becomes their message,
      // except hang-up words.
      if (callStateRef.current === "away") {
        if (/\b(?:hang up|end (?:the )?call|cancel(?: that| the call)?|never ?mind|goodbye)\b/.test(plain)) { endAway(); return; }
        leaveMessage(plain);
        return;
      }
      if (/\b(?:hang up|end (?:the )?call|cancel(?: that| the call)?|never ?mind|goodbye)\b/.test(plain)) { endCall(); return; }
      // "Team voice chat" / "team video chat" — the whole roster joins one call.
      if (isTeamCall) { startTeamCall(/\bvideo\b/.test(plain)); return; }
      // "Bring in <name>" — dial the current AI and bring the named AI on too.
      const jd = matchAgentToJoin(t, agents.filter(a => a.id !== activeAgent?.id));
      if (jd) { setJoined([jd]); startCall(activeAgent, /\bvideo\b/.test(plain)); return; }
      const m = matchAgentForCall(t, [activeAgent, ...agents.filter(a => a.id !== activeAgent?.id)]);
      if (m) { startCall(m.agent, m.video); return; }
      if (callStateRef.current === "dialer") {
        setGatedNote(`Heard "${plain.length > 26 ? plain.slice(0, 26) + "…" : plain}" — say "call ${activeAgent.name}" or tap a name`);
        clearTimeout(gateTimerRef.current);
        gateTimerRef.current = setTimeout(() => setGatedNote(""), 6000);
      }
      return;
    }
    // Connected: "team voice/video chat" pulls everyone onto the call (an
    // explicit group request). "call <name>" TRANSFERS the call instead — one
    // AI at a time, never two voices answering the user at once.
    if (isTeamCall) { joinAllAgents(/\bvideo\b/.test(plain)); return; }
    // "Bring in <name>" / "get <name> on the call" — ONE named AI joins the call.
    const jm = matchAgentToJoin(t, agents.filter(a => a.id !== activeAgent?.id));
    if (jm) { joinAgent(jm, /\bvideo\b/.test(plain)); return; }
    const cm = matchAgentForCall(t, [activeAgent, ...agents.filter(a => a.id !== activeAgent?.id)]);
    if (cm && cm.agent.id !== activeAgent?.id) { transferCall(cm.agent); return; }
    const gate = wakeWordRef.current || standbyRef.current;
    const command = extractCommand(t, gate, wakeNamesRef.current);
    if (command) {
      // Noisy rooms make recognition re-issue the same phrase — anything
      // matching what was just captured is dropped.
      if (!isLikelyRepeat(recentCaptureRef.current, command)) {
        bufferRef.current += command + " ";
        rememberCapture(recentCaptureRef.current, command);
      }
      if (standbyRef.current) { standbyRef.current = false; setStandby(false); }
      setGatedNote("");
    } else if (gate) {
      // The wake word was on and the phrase didn't contain it — tell the user
      // what was heard instead of silently ignoring them.
      setGatedNote(`Heard "${plain.length > 34 ? plain.slice(0, 34) + "…" : plain}" — say my name, 'question', or 'hello' to command`);
      clearTimeout(gateTimerRef.current);
      gateTimerRef.current = setTimeout(() => setGatedNote(""), 6000);
    }
    setTranscript(bufferRef.current.trim());
  };

  const startSession = async () => {
    activeRef.current = true;
    setActive(true);
    standbyRef.current = false;
    setStandby(false);
    setMicError("");
    lastSpeechRef.current = Date.now();
    // ONE persistent mic stream powers everything — it hears the user where
    // the Web Speech API hears nothing, and follows Bluetooth automatically.
    if (await startCapture()) setVoiceOnAir(true); // ON AIR = mic really listening
    else { activeRef.current = false; setActive(false); }
  };

  const stopSession = () => stopAll();

  // ── The phone-call flow ──────────────────────────────────────────────────
  // Dialer → ringing → connected. "Call Naomi" (or tapping a name) rings the
  // AI like a real call; when they "answer" it opens into a normal hands-free
  // conversation — automatically on VIDEO when the AI has video chat media
  // or a profile video, and the Video Chat Media studio's clips take priority
  // over any photo/video set in Edit AI.
  const startDialer = async () => {
    callStateRef.current = "dialer";
    setCallState("dialer");
    setRinging(null);
    activeRef.current = true;
    setActive(true);
    standbyRef.current = false;
    setStandby(false);
    setMicError("");
    lastSpeechRef.current = Date.now();
    // The dialer listens for "call <name>" — with "start muted" set in
    // Settings the mic waits and the user taps a name instead.
    if (await startCapture()) setVoiceOnAir(true);
  };

  const startCall = (agent, forceVideo, ringMs = 2200) => {
    if (ringTimerRef.current) return; // already ringing someone
    const target = agent || activeAgent;
    if (!target) return;
    // An away AI never picks up — the call goes straight to their away
    // message (video/audio/text) with an option to leave a message.
    if (target.away) { startAwayCall(target); return; }
    if (target.id !== activeAgent?.id) onSwitchAgent?.(target.id);
    const video = !!forceVideo || hasVideo(target);
    setRinging({ agent: target, video });
    callStateRef.current = "ringing";
    setCallState("ringing");
    stopRecognition(); // mic pauses while it "rings"
    clearTimeout(gateTimerRef.current);
    setGatedNote("");
    ringTimerRef.current = setTimeout(() => {
      ringTimerRef.current = null;
      connectCall(target, video);
    }, ringMs);
  };

  const connectCall = async (target, video) => {
    callStateRef.current = "connected";
    setCallState("connected");
    setRinging(null);
    setVideoOn(!!video);
    standbyRef.current = false;
    setStandby(false);
    lastSpeechRef.current = Date.now();
    setConversation(prev => [...prev, { role: "assistant", content: `${(target || activeAgent).name} here — go ahead, I'm listening.`, agentName: (target || activeAgent).name }]);
    if (!streamRef.current) { const ok = await startCapture(); setVoiceOnAir(!!ok); }
    else resumeRecognition();
  };

  const cancelRinging = () => {
    if (ringTimerRef.current) { clearTimeout(ringTimerRef.current); ringTimerRef.current = null; }
    setRinging(null);
    callStateRef.current = "dialer";
    setCallState("dialer");
    if (activeRef.current && !listeningRef.current) resumeRecognition();
  };

  // ── Away (voicemail) ────────────────────────────────────────────────────
  // The away call: play their away video/audio, show their away text, and
  // keep the mic open so the caller can leave a spoken (or typed) message.
  const startAwayCall = async (target) => {
    if (ringTimerRef.current) { clearTimeout(ringTimerRef.current); ringTimerRef.current = null; }
    callStateRef.current = "away";
    setCallState("away");
    setRinging(null);
    setAwayAgent(target);
    setAwayInput("");
    setAwayLeft(false);
    stopRecognition(); // paused while the away message plays
    clearTimeout(gateTimerRef.current);
    setGatedNote("");
    const url = target.away_media_url ? await resolveMediaUrl(target.away_media_url) : null;
    if (url) {
      const isVideo = target.away_media_type === "video" || mediaKind(url) === "video";
      if (isVideo) {
        setMediaOverlay({ url, name: `${target.name} — away message` });
      } else {
        setSpeaking(true); speakingRef.current = true; queueStopRef.current = false; setSpeakingId(target.id);
        try { await playAudio(url); } catch {}
        setSpeaking(false); speakingRef.current = false; setSpeakingId(null);
      }
    }
    // Back to listening — whatever the caller says becomes their message.
    if (activeRef.current) resumeRecognition();
  };

  const endAway = () => {
    stopAllPlayback();
    setAwayAgent(null);
    setAwayInput("");
    setAwayLeft(false);
    callStateRef.current = "dialer";
    setCallState("dialer");
    if (activeRef.current && !listeningRef.current) resumeRecognition();
  };

  const leaveMessage = (raw) => {
    const t = (raw || "").trim();
    if (!t || !awayAgent) return;
    setConversation(prev => [...prev,
      { role: "user", content: t },
      { role: "assistant", content: `Got it — I'll make sure ${awayAgent.name} gets this. They'll get back to you as soon as they can.`, agentName: awayAgent.name },
    ]);
    try { window.speechSynthesis?.cancel(); const u = new SpeechSynthesisUtterance("Message left. They'll get back to you as soon as they can."); u.rate = 1.1; window.speechSynthesis?.speak(u); } catch {}
    leaveAgentVoicemail(awayAgent, t).catch(() => {});
    setAwayInput("");
    setAwayLeft(true);
  };

  // Saying "call <name>" mid-call TRANSFERS the call: that AI becomes the one
  // and only voice on the line (anyone previously on the call drops off).
  // The old behavior added them as a SECOND voice — and then both AIs heard
  // and answered every command at the same time.
  const transferCall = (agent) => {
    if (!agent || agent.id === activeAgent?.id) return;
    if (agent.away) {
      setConversation(prev => [...prev, { role: "assistant", content: `${agent.name} is away right now — call them to leave a message instead.`, agentName: agent.name }]);
      return;
    }
    interruptSpeaking();
    joinedRef.current = [];
    setJoined([]);
    setSpeakingId(null);
    onSwitchAgent?.(agent.id);
    setConversation(prev => [...prev, { role: "assistant", content: `Transferring you — ${agent.name} has the call.`, agentName: agent.name }]);
  };

  // "Team voice chat" / "team video chat" — everyone on the roster (up to 8
  // tiles) joins the call together.
  const joinAllAgents = (video) => {
    const others = agents.filter(a => a.id !== activeAgent?.id && !joinedRef.current.some(j => j.id === a.id)).slice(0, 7);
    if (!others.length) return;
    setJoined(j => [...j, ...others]);
    if (video) setVideoOn(true);
    setConversation(prev => [...prev, { role: "assistant", content: `Everyone's on the call — ${[activeAgent.name, ...others.map(a => a.name)].join(", ")}.`, agentName: activeAgent.name }]);
  };

  const startTeamCall = (video) => {
    if (ringTimerRef.current) return; // already ringing someone
    setJoined(agents.filter(a => a.id !== activeAgent?.id).slice(0, 7));
    startCall(activeAgent, video);
  };

  // "Bring in <name>" — pull ONE named AI onto the current call. They hear and
  // answer together with the primary AI (both reply to what the user says).
  const joinAgent = (agent, video) => {
    if (!agent || agent.id === activeAgent?.id) return;
    if (joinedRef.current.some(x => x.id === agent.id)) {
      setConversation(prev => [...prev, { role: "assistant", content: `${agent.name} is already on the call with us.`, agentName: activeAgent.name }]);
      return;
    }
    if (agent.away) {
      setConversation(prev => [...prev, { role: "assistant", content: `${agent.name} is away right now — they can't join, but you can call them to leave a message.`, agentName: activeAgent.name }]);
      return;
    }
    setJoined(j => [...j, agent]);
    if (video) setVideoOn(true);
    setConversation(prev => [...prev, { role: "assistant", content: `${agent.name} joined the call.`, agentName: agent.name }]);
  };

  // End the call — and this is also the HARD KILL for AI listening: "hang up"
  // must stop EVERY listening surface (a second voice session, notes mode,
  // call recording, dictation) even if the call UI itself fails to close.
  const endCall = () => {
    if (ringTimerRef.current) { clearTimeout(ringTimerRef.current); ringTimerRef.current = null; }
    setRinging(null);
    setAwayAgent(null);
    window.dispatchEvent(new CustomEvent("voice-end-session")); // all sessions + notes/recording stop
    window.dispatchEvent(new CustomEvent("voice-mic-takeover", { detail: { token: "call-ended" } })); // dictation stands down
    stopAll();
    callStateRef.current = "dialer";
    setCallState("dialer");
    flushArchive(); // save the whole session to the searchable voice archive
    onClose?.(true);
  };

  // ── Notes mode ────────────────────────────────────────────────────────────
  // Press Notes: choose what to capture (word-for-word transcript, audio
  // recording, and — for Gold / team / admin — a front/back camera video
  // recording). The mic keeps listening, every phrase becomes a note line,
  // and the AI stays silent. Press Notes again: everything heard is compiled
  // into a full recap you can save to a contact, email to multiple people,
  // copy, or download the recordings from.
  const stopNotesRecorders = () => {
    if (notesTimerRef.current) { clearInterval(notesTimerRef.current); notesTimerRef.current = null; }
    try { if (notesAudioRecRef.current && notesAudioRecRef.current.state !== "inactive") notesAudioRecRef.current.stop(); } catch {}
    notesAudioRecRef.current = null;
    try { if (notesVideoRecRef.current && notesVideoRecRef.current.state !== "inactive") notesVideoRecRef.current.stop(); } catch {}
    notesVideoRecRef.current = null;
    if (notesVideoStreamRef.current) { try { notesVideoStreamRef.current.getTracks().forEach(t => t.stop()); } catch {} notesVideoStreamRef.current = null; }
    setNotesCamStream(null);
  };

  const startNotesCamera = async (facing = "environment") => {
    try {
      const vs = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
      notesVideoStreamRef.current = vs;
      setNotesCamStream(vs);
      // Video preferred: the camera's picture + the mic's audio in ONE
      // recording (no second audio getUserMedia — that clashes with the
      // transcription engine on some phones).
      const tracks = [...vs.getVideoTracks(), ...(streamRef.current?.getAudioTracks() || [])];
      const mime = window.MediaRecorder.isTypeSupported?.("video/webm") ? "video/webm" : "";
      const rec = new MediaRecorder(new MediaStream(tracks), mime ? { mimeType: mime } : undefined);
      const chunks = [];
      rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
      rec.onstop = () => {
        if (!chunks.length) return;
        notesUploadsRef.current.push((async () => {
          try {
            const blob = new Blob(chunks, { type: chunks[0].type || "video/webm" });
            const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: new File([blob], "notes-video.webm", { type: blob.type }) });
            notesMediaRef.current = [...notesMediaRef.current, { kind: "video", uri: file_uri, name: `Notes video — ${new Date().toLocaleString()}.webm` }];
          } catch {}
        })());
      };
      rec.start(1000);
      notesVideoRecRef.current = rec;
    } catch {
      // No camera available (or blocked) — audio keeps recording alone.
      setNotesRecording(r => (r ? { ...r, video: false } : r));
    }
  };

  const startNotesMode = (opts) => {
    setNotesOptionsOpen(false);
    notesModeRef.current = true;
    setNotesMode(true);
    setNotesResult(null);
    setNotesRecap(null);
    setNotesSaved(false);
    setNotesRecording(opts);
    notesMediaRef.current = [];
    notesUploadsRef.current = [];
    setNotesRecSecs(0);
    interruptSpeaking(); // silence her if she's mid-speech
    // Audio recording — a SECOND MediaRecorder on the SAME mic stream (no new
    // getUserMedia, so it can't clash with the transcription engine).
    if (opts?.audio && streamRef.current?.getAudioTracks().length) {
      try {
        const mime = window.MediaRecorder.isTypeSupported?.("audio/webm") ? "audio/webm" : "";
        const rec = new MediaRecorder(new MediaStream(streamRef.current.getAudioTracks()), mime ? { mimeType: mime } : undefined);
        const chunks = [];
        rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
        rec.onstop = () => {
          if (!chunks.length) return;
          notesUploadsRef.current.push((async () => {
            try {
              const blob = new Blob(chunks, { type: chunks[0].type || "audio/webm" });
              const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: new File([blob], "notes-audio.webm", { type: blob.type }) });
              notesMediaRef.current = [...notesMediaRef.current, { kind: "audio", uri: file_uri, name: `Notes audio — ${new Date().toLocaleString()}.webm` }];
            } catch {}
          })());
        };
        rec.start(1000);
        notesAudioRecRef.current = rec;
      } catch {}
    }
    if (opts?.video) startNotesCamera(opts.camera);
    if (notesTimerRef.current) clearInterval(notesTimerRef.current);
    notesTimerRef.current = setInterval(() => setNotesRecSecs(s => s + 1), 1000);
  };

  const endNotesMode = async () => {
    notesModeRef.current = false;
    setNotesMode(false);
    const transcript = notesRef.current.join("\n").trim();
    stopNotesRecorders(); // finalizes the recordings and uploads them
    if (!transcript && !notesMediaRef.current.length && !notesUploadsRef.current.length) { setNotesLines([]); setNotesRecording(null); return; }
    setNotesCompiling(true);
    try {
      let recap = {};
      try {
        recap = await invokeAi({
          prompt: `You turn a live call or meeting transcript into a structured recap. Break down EVERYTHING that was said: a summary, the main points each person made, action items (who said they'd do what), anything put on a to-do list or said they'd do eventually, anything scheduled or booked on a calendar, any dates or deadlines mentioned that need to get done, things that were clearly important to the people speaking, and short notable quotes. Transcript (may be partial, noisy, or one-sided):\n${transcript.slice(0, 12000)}`,
          response_json_schema: { type: "object", properties: {
            summary: { type: "string" },
            keyPoints: { type: "array", items: { type: "string" } },
            actionItems: { type: "array", items: { type: "string" } },
            todos: { type: "array", items: { type: "string" } },
            scheduled: { type: "array", items: { type: "string" } },
            dates: { type: "array", items: { type: "string" } },
            importantNotes: { type: "array", items: { type: "string" } },
            quotes: { type: "array", items: { type: "string" } },
          } },
        }) || {};
      } catch {}
      // Wait for the audio/video uploads to land, then show the recap.
      try { await Promise.all(notesUploadsRef.current); } catch {}
      setNotesRecap({ recap, transcript, media: [...notesMediaRef.current] });
    } finally { setNotesCompiling(false); setNotesRecording(null); }
  };

  const runNotesSearch = async (q) => {
    setNotesSearch(q);
    const t = q.trim().toLowerCase();
    if (t.length < 2) { setNotesMatches([]); return; }
    try {
      const pool = await base44.entities.Contact.filter({ name: { $regex: t, $options: "i" } }, { limit: 6 });
      setNotesMatches((pool.items || []).map(c => ({ id: c.id, name: c.name })));
    } catch { setNotesMatches([]); }
  };

  const saveNotes = async () => {
    if (!notesRecap || notesSaving) return;
    setNotesSaving(true);
    setNotesSaved(false);
    try {
      const now = new Date().toISOString();
      const r = notesRecap.recap || {};
      const text = [
        `📋 Meeting Recap — ${new Date().toLocaleString()}`,
        r.summary ? `Summary: ${r.summary}` : "",
        r.keyPoints?.length ? `Key points:\n${r.keyPoints.map(p => "- " + p).join("\n")}` : "",
        r.actionItems?.length ? `Action items:\n${r.actionItems.map(p => "- " + p).join("\n")}` : "",
        r.todos?.length ? `To-dos:\n${r.todos.map(p => "- " + p).join("\n")}` : "",
        r.scheduled?.length ? `Scheduled:\n${r.scheduled.map(p => "- " + p).join("\n")}` : "",
        r.dates?.length ? `Dates & deadlines:\n${r.dates.map(p => "- " + p).join("\n")}` : "",
        r.importantNotes?.length ? `Important to them:\n${r.importantNotes.map(p => "- " + p).join("\n")}` : "",
        r.quotes?.length ? `Notable quotes:\n${r.quotes.map(p => "- " + p).join("\n")}` : "",
        notesRecap.media?.length ? `Recordings (stored privately):\n${notesRecap.media.map(m => `- ${m.name} (${m.uri})`).join("\n")}` : "",
        notesRecap.transcript ? `Word-for-word transcript:\n${notesRecap.transcript}` : "",
      ].filter(Boolean).join("\n\n");
      await base44.entities.Activity.create({
        type: "call",
        subject: `Live Call Notes — ${notesContact?.name || "No contact linked"}`,
        description: text,
        status: "completed",
        ...(notesContact ? { contact_id: notesContact.id, contact_name: notesContact.name } : {}),
        owner: "me",
      }).catch(() => {});
      if (notesContact?.id) {
        const c = await base44.entities.Contact.get(notesContact.id);
        await base44.entities.Contact.update(notesContact.id, {
          activity_log: [...(c.activity_log || []), { type: "call_note", timestamp: now, note: text.slice(0, 4000), details: "AI voice notes" }],
          last_activity: now,
        });
      }
      setNotesSaved(true);
      setTimeout(() => { closeNotes(); }, 1800);
    } catch (e) {
      console.error("Save notes failed:", e);
    } finally { setNotesSaving(false); }
  };

  const closeNotes = () => {
    setNotesMode(false); notesModeRef.current = false;
    setNotesResult(null); setNotesRecap(null); setNotesLines([]); notesRef.current = [];
    setNotesRecording(null); setNotesOptionsOpen(false);
    try { stopNotesRecorders(); } catch {}
    setNotesContact(null); setNotesSearch(""); setNotesMatches([]); setNotesSaved(false);
  };

  // Tap-to-interrupt — one tap while she's talking cuts her audio and puts
  // the mic straight back on. On phones the spoken "Naomi" barge-in was
  // unreliable (noise + speaker echo), so this is the dependable path.
  const interruptSpeaking = () => {
    queueStopRef.current = true;
    if (audioStopRef.current) audioStopRef.current();
    try { window.speechSynthesis?.cancel(); } catch {}
    setSpeaking(false);
    speakingRef.current = false;
    setSpeakingId(null);
    if (activeRef.current) resumeRecognition();
  };

  // One tap stops EVERYTHING playing — her voice, a story reading, and any
  // audio/video clip — and hands the mic straight back.
  const stopAllPlayback = () => {
    queueStopRef.current = true;
    if (audioStopRef.current) audioStopRef.current();
    try { window.speechSynthesis?.cancel(); } catch {}
    readingRef.current = null;
    setReadingLabel(null);
    setMediaOverlay(null);
    setSpeaking(false);
    speakingRef.current = false;
    setSpeakingId(null);
    if (activeRef.current) resumeRecognition();
  };

  // Ask one agent for a spoken reply. Built-in agents answer through their
  // shared conversation (so voice carries into their text chats); custom
  // agents answer through a direct LLM call.
  const getReply = async (agent, text) => {
    const isB = agent.is_builtin || agent.builtin;
    if (isB) {
      if (!convsRef.current[agent.id]) convsRef.current[agent.id] = await getOrCreateAgentConversation(agent.id, agent.name);
      const conv = convsRef.current[agent.id];
      const before = (await base44.agents.getConversation(conv.id).catch(() => null))?.messages?.length || 0;
      // The agents API takes the conversation OBJECT, not its id — passing
      // the id string fails with "Invalid id value -> Object not found".
      await base44.agents.addMessage(conv, { role: "user", content: text + getPlanGateContext(user) });
      let reply = null;
      for (let i = 0; i < 25; i++) {
        await new Promise(r => setTimeout(r, 1200));
        const data = await base44.agents.getConversation(conv.id).catch(() => null);
        const msgs = data?.messages || [];
        const last = msgs[msgs.length - 1];
        if (msgs.length > before && last && last.role === "assistant" && last.content) { reply = last; break; }
      }
      const { cleanText, directives } = parseDirectives(reply?.content || "");
      return { cleanText: cleanText || "Hmm — I'm still working on that. Give me a moment and ask again.", directives };
    }
    // The AI knows its uploaded files — it can ask the app to read one aloud
    // or play an audio/video clip via read_file / play_media directives.
    const manifest = await buildFileManifest(agent);
    const res = await invokeAi({
      prompt: `You are ${agent.name}. ${agent.instructions || ""}${APP_ACTIONS_PROMPT}${manifest}\n\nUser said: "${text}"\n\nRespond conversationally (this will be spoken aloud, so keep it concise and natural). If the user asks you to turn your video on (show yourself, video chat, let me see you), end your reply with [[NAOMI:{"action":"video_on"}]]; to turn it off, [[NAOMI:{"action":"video_off"}]].${manifest ? `\n\nIf the user wants you to READ one of the files listed above aloud, or PLAY one of the audio/video files, end your reply with a directive on its own line: [[NAOMI:{"action":"read_file","url":"<the file url>"}]] or [[NAOMI:{"action":"play_media","url":"<the file url>"}]] — and keep the spoken part to one short sentence.` : ""}`,
    });
    return { cleanText: typeof res === "string" ? res : res?.text || res?.response || "I didn't catch that.", directives: [] };
  };

  // Text-to-speech — each AI speaks with the voice configured in their
  // settings (AI Hub → Edit): their cloned WaveSpeed voice when one is set,
  // otherwise the built-in platform voice.
  const speakUrl = async (agent, text) => {
    if (agent?.custom_voice_id) {
      try {
        const res = await base44.functions.invoke("waveSpeedTTS", { text: text.slice(0, 5000), voice_id: agent.custom_voice_id, model: agent.voice_clone_model });
        const url = res?.data?.url || res?.url;
        if (url) return url;
      } catch (e) { console.error("WaveSpeed voice failed, using built-in voice", e); }
    }
    const speechRes = await invokeAiSpeak({ text: text.slice(0, 5000), voice: agent?.voice || "river", language_code: "en" });
    return speechRes?.url || null;
  };

  // Play one audio clip; resolvable early by a barge-in ("Naomi"/"stop").
  // The whole clip is downloaded FIRST and played from a local copy —
  // streaming a remote URL plays in fits and starts on a slow mobile
  // connection (a split second of audio, then silence while it buffers).
  const playAudio = async (url) => {
    let src = url;
    try {
      const res = await fetch(url);
      if (res.ok) src = URL.createObjectURL(await res.blob());
    } catch {}
    return new Promise((resolve) => {
      const audio = new Audio(src);
      audio.preload = "auto";
      audioRef.current = audio;
      const finish = () => { clearTimeout(stall); try { if (src !== url) URL.revokeObjectURL(src); } catch {} audioStopRef.current = null; resolve(); };
      audioStopRef.current = () => { try { audio.pause(); } catch {} finish(); };
      audio.onended = finish;
      audio.onerror = finish;
      // Never play half-starved audio — wait until the browser has the whole
      // clip (instant for the local blob; real buffering otherwise).
      const begin = () => { if (audioStopRef.current) audio.play().catch(finish); };
      if (audio.readyState >= 3) begin();
      else audio.addEventListener("canplaythrough", begin, { once: true });
      // If buffering stalls badly (dead Wi-Fi), give up so the chat can move on.
      const stall = setTimeout(() => { try { if (audio.paused && !audio.ended) finish(); } catch {} }, 25000);
    });
  };

  // ── Read aloud & media playback ─────────────────────────────────────────
  // "Read this book to me" → the document's text is extracted once, split into
  // paragraph-sized chunks, and spoken chunk by chunk; "continue" resumes where
  // she left off. Audio/video files play as-is — a video pops up in a panel
  // over the call (e.g. a video of the AI reading the book).
  const startReading = async (file) => {
    const label = file.name || "that document";
    setConversation(prev => [...prev, { role: "assistant", content: `Opening ${label} — one moment.`, agentName: activeAgent.name }]);
    setProcessing(true);
    try {
      const text = await extractDocumentText(file.url);
      const chunks = splitIntoChunks(text);
      if (!chunks.length) {
        setConversation(prev => [...prev, { role: "assistant", content: "I couldn't pull any text out of that file — it may be empty, an image, or an unsupported format.", agentName: activeAgent.name }]);
        return;
      }
      readingRef.current = { name: label, chunks, idx: 0, done: false };
      await speakChunks();
    } catch (e) {
      console.error("Read aloud error:", e);
      setConversation(prev => [...prev, { role: "assistant", content: "I had trouble opening that file. Try again in a moment.", agentName: activeAgent.name }]);
    } finally {
      setProcessing(false);
    }
  };

  // Speak the remaining chunks of the current reading, one by one. Tap-to-
  // interrupt stops mid-chunk; "continue" picks up at the next chunk.
  const speakChunks = async () => {
    const r = readingRef.current;
    if (!r || r.done || r.idx >= r.chunks.length) return;
    setSpeaking(true); speakingRef.current = true; queueStopRef.current = false;
    setReadingLabel(`Reading ${r.name} — part ${r.idx + 1} of ${r.chunks.length}`);
    while (r.idx < r.chunks.length) {
      if (queueStopRef.current || !activeRef.current) break;
      try {
        const url = await speakUrl(activeAgent, r.chunks[r.idx]);
        if (queueStopRef.current || !activeRef.current) break;
        if (url) await playAudio(url);
        else {
          const u = new SpeechSynthesisUtterance(r.chunks[r.idx]);
          const done = new Promise(res => { u.onend = res; u.onerror = res; });
          window.speechSynthesis.speak(u);
          await done;
        }
      } catch { break; }
      r.idx++;
      setReadingLabel(`Reading ${r.name} — part ${Math.min(r.idx + 1, r.chunks.length)} of ${r.chunks.length}`);
    }
    if (r.idx >= r.chunks.length) {
      r.done = true;
      setConversation(prev => [...prev, { role: "assistant", content: `That's the end of ${r.name}.`, agentName: activeAgent.name }]);
    }
    setReadingLabel(null);
    setSpeaking(false); speakingRef.current = false;
    if (activeRef.current) resumeRecognition();
  };

  // Audio plays through the call; video pops up in a panel so the user SEES
  // it while the voice call continues.
  const playMediaFile = async (d) => {
    const url = await resolveMediaUrl(d.url); // private files play via signed link
    const name = fileNameFromUrl(d.url);
    if (mediaKind(d.url) === "video" || mediaKind(url) === "video") {
      setMediaOverlay({ url, name });
      stopRecognition(); // the video's sound would echo into the mic
      return;
    }
    setConversation(prev => [...prev, { role: "assistant", content: `Playing ${name || "the audio"}.`, agentName: activeAgent.name }]);
    setSpeaking(true); speakingRef.current = true; queueStopRef.current = false;
    setSpeakingId(activeAgent.id);
    await playAudio(url);
    setSpeaking(false); speakingRef.current = false;
    setSpeakingId(null);
    if (activeRef.current) resumeRecognition();
  };

  // ── Video-chat actions & transitions (AI Hub → Edit → Video Chat Media) ──
  // The AI's looping "action" clip IS the live video backdrop; a spoken
  // keyword ("read me chapter 3", "can I microwave that?") plays the matching
  // recorded clip — a transition video first when she moves between scenes —
  // in her own voice, with no LLM, no credits, and no character break.
  const vcEngineOn = !!(vcPlay?.action && (vcPlay.action.videos || []).length);
  const vcCur = vcPlay?.action || null;
  const vcCurVideo = vcEngineOn ? ((vcPlay.action.videos || [])[vcPlay.videoIdx] || null) : null;

  // The muted backdrop advanced through its action's videos per the loop mode.
  const handleBackdropEnded = () => {
    const act = vcPlay?.action;
    if (!act) return;
    const vids = act.videos || [];
    if (vcPlay.videoIdx + 1 < vids.length) { setVcPlay({ action: act, videoIdx: vcPlay.videoIdx + 1 }); return; }
    if (act.kind === "transition") {
      const next = vcPendingRef.current;
      vcPendingRef.current = null;
      if (next) setVcPlay({ action: next.action, videoIdx: next.videoIdx || 0 });
      else setVcPlay(null);
      return;
    }
    if (act.loop_mode === "loop_all") { setVcPlay({ action: act, videoIdx: 0 }); return; }
    if (act.loop_mode === "sequence") { setVcPlay(null); return; }
    setVcPlay({ action: act, videoIdx: vids.length - 1 }); // loop_last — usually the loop attribute covers this
  };

  // A "with sound" clip plays full-screen over the call (mic paused so her
  // recorded voice doesn't echo) and chains through the action's videos.
  const handleOverlayEnded = () => {
    const pl = mediaOverlay?.playlist;
    if (!pl) return;
    const vids = pl.action.videos || [];
    if (pl.videoIdx + 1 < vids.length) {
      const next = vids[pl.videoIdx + 1];
      setMediaOverlay({ url: next.signed_url || next.url, name: next.name || "", playlist: { ...pl, videoIdx: pl.videoIdx + 1 } });
      return;
    }
    if ((pl.action.loop_mode || "loop_last") === "loop_all") {
      setMediaOverlay({ url: vids[0].signed_url || vids[0].url, name: vids[0].name || "", playlist: { ...pl, videoIdx: 0 } });
      return;
    }
    // Done — back to the idle scene backdrop and the mic.
    setMediaOverlay(null);
    setVcPlay(null);
    if (activeRef.current && !speakingRef.current && !processLock.current) resumeRecognition();
  };

  // Play a keyword-matched clip. Returns true when the mic can resume right
  // away (silent scene switch / finished audio), false when the overlay clip
  // keeps the mic paused until it ends or is closed.
  const runVideoIntent = async (m) => {
    const v = m.video || {};
    const src = v.signed_url || v.url; // signed by the loader for private clips
    const withSound = !!v.with_sound || kindOfUrl(src) === "audio";
    if (withSound && kindOfUrl(src) === "audio") {
      // A pre-recorded story in her own voice — plays exactly like she's speaking.
      setSpeaking(true); speakingRef.current = true; queueStopRef.current = false;
      setSpeakingId(activeAgent.id);
      try { await playAudio(src); } catch {}
      setSpeaking(false); speakingRef.current = false;
      setSpeakingId(null);
      return true;
    }
    if (withSound) {
      setMediaOverlay({ url: src, name: v.name || "", playlist: { action: m.action, videoIdx: m.videoIdx } });
      return false;
    }
    // A silent scene clip — plays as the muted live-video backdrop, with the
    // transition video first when she's moving from a different action.
    const from = vcPlay?.action?.kind === "action" ? vcPlay.action : (vcActions.find(a => a.is_default) || vcActions[0] || null);
    const trans = from && from.id !== m.action.id
      ? vcTransitions.find(t => t.from_action_id === from.id && t.to_action_id === m.action.id)
      : null;
    if (trans && (trans.videos || []).length) {
      vcPendingRef.current = { action: m.action, videoIdx: m.videoIdx };
      setVcPlay({ action: trans, videoIdx: 0 });
    } else {
      setVcPlay({ action: m.action, videoIdx: m.videoIdx });
    }
    return true;
  };

  // Read / play / list / continue — from the spoken intent matcher.
  const handleFileIntent = async (intent) => {
    if (intent.kind === "continue") {
      const r = readingRef.current;
      if (!r) {
        const content = "I'm not reading anything right now — tell me which file to read.";
        setConversation(prev => [...prev, { role: "assistant", content, agentName: activeAgent.name }]);
        if (activeRef.current) resumeRecognition();
        return;
      }
      if (r.done) {
        setConversation(prev => [...prev, { role: "assistant", content: "That was the end of the document.", agentName: activeAgent.name }]);
        if (activeRef.current) resumeRecognition();
        return;
      }
      await speakChunks();
      return;
    }
    if (intent.kind === "list") {
      const content = `Here's what I have: ${intent.files.map(f => f.name).join(", ")}.`;
      setConversation(prev => [...prev, { role: "assistant", content, agentName: activeAgent.name }]);
      if (!speakMutedRef.current) {
        setSpeaking(true); speakingRef.current = true; queueStopRef.current = false;
        try {
          const url = await speakUrl(activeAgent, content);
          if (url) await playAudio(url);
          else { const u = new SpeechSynthesisUtterance(content); const done = new Promise(res => { u.onend = res; u.onerror = res; }); window.speechSynthesis.speak(u); await done; }
        } finally { setSpeaking(false); speakingRef.current = false; }
      }
      if (activeRef.current) resumeRecognition();
      return;
    }
    if (intent.kind === "read") { await startReading(intent.file); return; }
    if (intent.kind === "play") { await playMediaFile({ url: intent.file.url }); return; }
  };

  // Submit whatever has been captured so far to everyone on the call, speak the
  // replies (Naomi first, then any joined AI), run any app directives, then
  // resume listening if still active.
  const submitTranscript = async () => {
    const text = bufferRef.current.trim();
    if (!text || processLock.current) return;
    // A sentence identical to the one just sent, within 20s, is recognition
    // echoing itself (speaker echo / background noise) — drop it.
    if (text === lastSubmittedRef.current.text && Date.now() - lastSubmittedRef.current.at < 20000) {
      bufferRef.current = "";
      setTranscript("");
      return;
    }
    lastSubmittedRef.current = { text, at: Date.now() };
    processLock.current = true;
    bufferRef.current = "";
    setTranscript("");
    // Pause recognition while the AIs think + speak so we don't capture our own TTS
    stopRecognition();
    setProcessing(true);
    setLastAction(null);
    try {
      // A pre-recorded clip matches what was asked ("read me chapter 3",
      // "can I microwave that?") — play it as if the AI is doing it live, in
      // her own recorded voice: no LLM, no credits, no character break.
      const vcMatch = matchVideoIntent(text, vcActions);
      if (vcMatch) {
        setConversation(prev => [...prev, { role: "user", content: text }, { role: "assistant", content: `▶ ${vcMatch.video.name || vcMatch.action.label || "Playing clip"}`, agentName: activeAgent.name }]);
        setProcessing(false);
        const resumeMic = await runVideoIntent(vcMatch);
        if (resumeMic && activeRef.current) resumeRecognition();
        return; // the finally block releases the lock
      }
      // The AI's pre-recorded media library — "read me that book" / "play that
      // podcast about nature and the human mind" plays the matching recording
      // like it's really them talking (no credits, their own voice).
      const libHit = matchLibraryMedia(text, activeAgent);
      if (libHit) {
        setConversation(prev => [...prev, { role: "user", content: text }]);
        setProcessing(false);
        await playMediaFile({ url: libHit.url, name: libHit.name });
        return;
      }
      // Saying the NAME of one of the AI's shared audio/video files plays it
      // right in the phone — no "play" verb needed.
      const mediaHit = matchMediaByName(text, activeAgent);
      if (mediaHit) {
        setConversation(prev => [...prev, { role: "user", content: text }]);
        setProcessing(false);
        await playMediaFile({ url: mediaHit.url, name: mediaHit.name });
        return;
      }
      // "Read <book> to me" / "play that video" / "what files do you have" —
      // handled directly from the AI's uploaded files, works for every AI.
      const intent = matchFileIntent(text, activeAgent, !!readingRef.current);
      if (intent) {
        setConversation(prev => [...prev, { role: "user", content: text }]);
        setProcessing(false);
        await handleFileIntent(intent);
        return;
      }
      // Everyone on the call hears the user and answers — the primary AI first.
      const participants = [activeAgent, ...joinedRef.current];
      const results = await Promise.all(participants.map(p => getReply(p, text)));
      // Every voice conversation is recorded and learned from — just like the
      // text chats.
      try {
        const isPref = /\b(remember|note that|keep in mind|my name is|i (like|prefer|work|am)|call me|i'm|my (name|company|role|job)|always|never|i want|i need)\b/i.test(text);
        await base44.functions.invoke("teamManagement", { action: "save_ai_learning", agent_name: activeAgent.id, agent_id: activeAgent.id, message_text: text, is_preference: isPref, topic: isPref ? "preference" : "general", note: isPref ? text.slice(0, 500) : null });
      } catch {}
      setConversation(prev => [
        ...prev,
        { role: "user", content: text },
        ...results.map((r, i) => ({ role: "assistant", content: r.cleanText, agentName: participants[i].name })),
      ]);
      setProcessing(false);

      const allDirectives = results.flatMap(r => r.directives || []);
      if (allDirectives.length) {
        const labels = executeDirectives(allDirectives);
        setLastAction(labels.filter(Boolean).join(" · "));
      }

      // Voice command log (AI Tools → Voice Log) — every command and exactly
      // what the AIs did with it, so misunderstandings are auditable.
      try {
        await base44.entities.VoiceCommandLog.create({
          agent_id: activeAgent.id,
          agent_name: activeAgent.name,
          command: text,
          response_summary: results.map((r, i) => `${participants[i].name}: ${r.cleanText}`).join(" | ").slice(0, 4000),
          joined_agents: participants.slice(1).map(p => p.name),
          directives: allDirectives.map(d => JSON.stringify(d)).slice(0, 10),
          status: "completed",
        });
      } catch {}

      const resume = () => { if (activeRef.current) resumeRecognition(); };
      if (speakMutedRef.current) {
        resume();
      } else {
        setSpeaking(true);
        speakingRef.current = true;
        queueStopRef.current = false;
        // The mic stays PAUSED while she speaks — on a phone her speaker would
        // feed her own voice back into recognition (echo loops, repeated
        // text). Tap the speaking bubble (or the mic button) to cut in.
        for (let i = 0; i < participants.length; i++) {
          if (queueStopRef.current || !activeRef.current) break;
          try {
            setSpeakingId(participants[i].id); // their face shows while they talk
            const url = await speakUrl(participants[i], results[i].cleanText);
            if (queueStopRef.current || !activeRef.current) break;
            if (url) {
              await playAudio(url);
            } else {
              const u = new SpeechSynthesisUtterance(results[i].cleanText);
              const done = new Promise(res => { u.onend = res; u.onerror = res; });
              window.speechSynthesis.speak(u);
              await done;
            }
          } catch { break; }
        }
        // The agent asked to read a file aloud or play a video (read_file /
        // play_media directives) — do it right after the spoken intro.
        const readD = allDirectives.find(d => d.action === "read_file" && d.url);
        const mediaD = allDirectives.find(d => d.action === "play_media" && d.url);
        if (readD) await startReading({ url: readD.url, name: fileNameFromUrl(readD.url) });
        if (mediaD) await playMediaFile({ url: mediaD.url });
        setSpeaking(false);
        speakingRef.current = false;
        setSpeakingId(null);
        resume();
      }
    } catch (err) {
      setProcessing(false);
      setConversation(prev => [...prev, { role: "user", content: text }, { role: "assistant", content: "Sorry, something went wrong. " + (err.message || "") }]);
      try {
        await base44.entities.VoiceCommandLog.create({
          agent_id: activeAgent.id,
          agent_name: activeAgent.name,
          command: text,
          response_summary: "Error: " + (err.message || ""),
          directives: [],
          status: "failed",
        });
      } catch {}
    } finally {
      processLock.current = false;
    }
  };

  // Hands-free: when the user pauses mid-thought, auto-submit whatever is
  // buffered (no Send tap needed). Manual Send still works for full control.
  useEffect(() => {
    if (!active) return;
    const iv = setInterval(() => {
      if (activeRef.current && !processLock.current && bufferRef.current.trim() && Date.now() - lastSpeechRef.current > 2400) {
        submitTranscript();
      }
    }, 600);
    return () => clearInterval(iv);
  }, [active]);

  // Quiet mode: after a configurable silence window (default 1 minute —
  // change it in the phone settings, or "Never" to stay fully listening for
  // hours) the session dozes into standby: the mic stays open, but only a
  // wake word (the AI's name, "question", or "hello") wakes it — TV, music,
  // or passengers can't trigger it. The moment she hears a wake word she's
  // fully listening again.
  useEffect(() => {
    if (!active) return;
    const iv = setInterval(() => {
      const ms = getStandbyMs();
      if (activeRef.current && listeningRef.current && !processLock.current && !standbyRef.current && callStateRef.current === "connected" && ms > 0 && Date.now() - lastSpeechRef.current > ms) {
        standbyRef.current = true;
        setStandby(true);
      }
    }, 5000);
    return () => clearInterval(iv);
  }, [active]);

  const changeMicMode = (m) => { setMicMode(m); try { localStorage.setItem("voice_mic_mode", m); } catch {} setMicMenuOpen(false); };
  // Push-to-talk: hold the mic to listen, release to stop — whatever was
  // captured auto-submits a moment later once transcription lands.
  const micHoldDown = () => {
    if (micMode !== "hold") return;
    holdingRef.current = true;
    if (speaking) interruptSpeaking();
    else if (!active) startSession();
    else if (!listening) resumeRecognition();
  };
  const micHoldUp = () => {
    if (micMode !== "hold" || !holdingRef.current) return;
    holdingRef.current = false;
    stopRecognition();
  };

  const statusLine = micError ? micError
    : callState === "away" ? `${awayAgent?.name || "They're"} away — leave a message`
    : callState === "ringing" ? "Ringing…"
    : callState === "dialer" ? (transcribing ? `Heard you — say "call ${activeAgent.name}" or "team chat"` : `Say "call ${activeAgent.name}" or "team chat" — or tap a name`)
    : gatedNote ? gatedNote
    : notesMode ? `Notes — listening & taking notes (${notesLines.length})${(notesRecording?.audio || notesRecording?.video) ? ` · REC ${Math.floor(notesRecSecs / 60)}:${String(notesRecSecs % 60).padStart(2, "0")}` : ""}`
    : processing ? "Thinking…"
    : transcribing ? "Heard you — transcribing…"
    : speaking ? "Speaking — tap to interrupt"
    : !active ? "Tap the mic to go ON AIR"
    : standby ? "Sleeping — say my name, 'question', or 'hello'"
    : listening ? (wakeWord ? "Listening — say my name, 'question', or 'hello' first" : "Listening — talk whenever you're ready")
    : micMode === "hold" ? "Hold the mic to talk — release when done" : "Mic paused — it resumes automatically";

  // Video-call backdrop — the agent's profile video (or headshot) plays
  // full-bleed behind the conversation, so a voice session looks like a
  // video call on a phone with her messages overlaid on the video.
  // Uploaded profile media (from the AI workforce editor) wins — the first
  // video/GIF entry is the video-call backdrop; then the legacy video field.
  const mediaVideo = (activeAgent?.profile_media || []).find(m => m.type === "video" || m.type === "gif");
  const agentBackdrop = mediaVideo
    ? { type: mediaVideo.type, url: mediaVideo.url }
    : activeAgent?.profile_video_url && activeAgent?.profile_media_type !== "image"
      ? { type: "video", url: activeAgent.profile_video_url }
      : activeAgent?.headshot_url
        ? { type: "image", url: activeAgent.headshot_url }
        : null;
  // Phone wallpaper mode: idle = your wallpaper; the moment the AI speaks
  // their photo/video pops on like a call, and when they're done it goes
  // back to the wallpaper. Without a wallpaper the agent's media shows as before.
  // Video-chat action engine — when this AI has actions configured, the
  // current action's clip IS the live video backdrop (idle loop, keyword
  // scene clips, transition videos). Wallpaper only takes over when idle
  // and no actions are set up.
  const vcUrl = (v) => v?.signed_url || v?.url;
  const vcBackdrop = vcEngineOn && vcCurVideo && kindOfUrl(vcUrl(vcCurVideo)) !== "audio" ? { type: "video", url: vcUrl(vcCurVideo), engine: true } : null;
  // A voice call shows their photo (like a real call screen); with video on,
  // the Video Chat Media studio's clips come first, then profile videos.
  const stillPhoto = activeAgent?.headshot_url
    || (activeAgent?.profile_media || []).find(m => m.type === "image")?.url
    || (activeAgent?.profile_media || [])[0]?.url
    || null;
  const agentStill = stillPhoto ? { type: "image", url: stillPhoto } : agentBackdrop;
  // Everyone on the call — the primary AI plus anyone who joined.
  const participants = [activeAgent, ...joined];
  // While someone else on the call talks, THEIR photo or video shows on
  // screen, so it's always obvious exactly who is speaking — the call
  // returns to the primary view the moment they finish.
  const speaker = speakingId && speakingId !== activeAgent?.id ? participants.find(p => p.id === speakingId) : null;
  const speakerEntry = speaker
    ? (((speaker.profile_media || []).find(m => m.type === "video" || m.type === "gif")
        || (speaker.profile_video_url && speaker.profile_media_type !== "image" ? { type: "video", url: speaker.profile_video_url } : null))
      || (speaker.headshot_url
        ? { type: "image", url: speaker.headshot_url }
        : ((speaker.profile_media || [])[0] ? { type: "image", url: speaker.profile_media[0].url } : null)))
    : null;
  const backdrop = speakerEntry
    ? speakerEntry // whoever is talking shows on screen
    : callState !== "connected"
      ? agentStill // dialer / ringing: the call screen shows their photo
      : videoOn
        ? (vcBackdrop || agentBackdrop || agentStill)
        : (agentStill || (wallpaper ? { type: "image", url: wallpaper } : null));
  const backdropSrc = useSignedUrl(backdrop?.url); // private media via signed link
  const overlaySrc = useSignedUrl(mediaOverlay?.url);
  const onVideo = !!backdrop;

  return (
    <div className="relative flex flex-col h-full bg-gradient-to-br from-background to-muted/20 overflow-hidden">
      {backdrop && backdropSrc && (
        <div className="absolute inset-0 z-0">
          {backdrop.type === "video" ? (
            <video
              key={backdrop.engine ? `${vcCur.id}-${vcPlay.videoIdx}` : "static"}
              src={backdropSrc}
              className="w-full h-full object-cover"
              autoPlay
              loop={!backdrop.engine || !!vcCurVideo?.loop || (vcCur.loop_mode || "loop_last") === "loop_last"}
              muted
              playsInline
              onEnded={backdrop.engine ? handleBackdropEnded : undefined}
            />
          ) : (
            <img src={backdrop.url} className="w-full h-full object-cover" alt="" />
          )}
          {/* Scrim keeps the overlaid messages readable over the video */}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/30 to-black/70" />
        </div>
      )}
      <div className="relative z-10 flex flex-col h-full">
      {/* Header — one compact row: who you're talking to + quick controls */}
      <div className={`relative z-40 flex items-center justify-between gap-2 px-3 py-2 border-b flex-shrink-0 ${onVideo ? "bg-black/40 backdrop-blur-sm border-white/10" : "border-border"}`}>
        {/* The AI's photo IS the menu — tap it to switch AIs or change the
            voice settings (wake word, on-screen messages). It pulses live
            whenever the mic is listening. */}
        <div className="relative flex items-center gap-2.5 min-w-0" ref={voiceMenuRef}>
          <button onClick={() => setVoiceMenuOpen(o => !o)} title="Switch AI · voice settings"
            className="relative flex-shrink-0 rounded-lg">
            {listening && <span className="absolute -inset-1 rounded-xl bg-red-500/60 animate-ping" />}
            <AgentAvatar agent={activeAgent} className="relative w-9 h-9 rounded-lg overflow-hidden" iconSize="w-5 h-5" />
            <ChevronDown className="absolute -bottom-1 -right-1 w-3 h-3 text-white bg-black/70 rounded-full p-0.5" />
          </button>
          <div className="min-w-0">
            <p className={`text-sm font-semibold truncate ${onVideo ? "text-white" : ""}`}>{activeAgent.name}</p>
            <p className={`text-[10px] truncate ${standby ? "text-amber-400" : onVideo ? "text-white/70" : "text-muted-foreground"}`}>{statusLine}</p>
          </div>
          {joined.length > 0 && (
            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full flex-shrink-0 ${onVideo ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"}`}>+{joined.length} on the call</span>
          )}
          {voiceMenuOpen && (
            <div className={`absolute top-full left-0 mt-1 z-50 w-60 max-h-[70vh] overflow-y-auto overscroll-contain rounded-xl border shadow-2xl py-1.5 text-left ${onVideo ? "bg-black/85 backdrop-blur-md border-white/15 text-white" : "bg-card border-border"}`}>
              {agents.length > 1 && (
                <>
                  <p className="px-3 py-1 text-[9px] font-bold uppercase tracking-wide opacity-60">Switch AI</p>
                  {agents.map(a => (
                    <button key={a.id} onClick={() => { onSwitchAgent?.(a.id); setVoiceMenuOpen(false); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-black/10 dark:hover:bg-white/10">
                      <AgentAvatar agent={a} className="w-6 h-6 rounded-full overflow-hidden flex-shrink-0" iconSize="w-3.5 h-3.5" />
                      <span className="flex-1 truncate text-left">{a.name}{a.away ? " (away)" : ""}</span>
                      {a.id === activeAgent?.id && <Check className="w-3 h-3 text-primary flex-shrink-0" />}
                    </button>
                  ))}
                  <div className={`my-1 border-t ${onVideo ? "border-white/15" : "border-border"}`} />
                </>
              )}
              <button onClick={() => { const n = !wakeWord; setWakeWord(n); localStorage.setItem("voice_wake_word", n ? "1" : "0"); announce(n ? "Wake word on. I only respond when you say my name." : "Wake word off. I respond to any speech."); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-black/10 dark:hover:bg-white/10">
                <AudioLines className={`w-3.5 h-3.5 ${wakeWord ? "text-primary" : ""}`} />
                <span className="flex-1">Wake word {wakeWord ? "required" : "off"}</span>
                <span className={`w-7 h-4 rounded-full flex items-center px-0.5 transition-colors ${wakeWord ? "bg-primary justify-end" : "bg-muted justify-start"}`}><span className="w-3 h-3 rounded-full bg-white" /></span>
              </button>
              <div className={`my-1 border-t ${onVideo ? "border-white/15" : "border-border"}`} />
              <p className="px-3 py-1 text-[9px] font-bold uppercase tracking-wide opacity-60">On-screen messages</p>
              <button onClick={() => setMsgModeSafe("always")} className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-black/10 dark:hover:bg-white/10">
                <span className="flex-1">Always shown<span className="block text-[10px] opacity-60">Messages stay on screen</span></span>
                {msgMode === "always" && <Check className="w-3 h-3 text-primary flex-shrink-0" />}
              </button>
              <button onClick={() => setMsgModeSafe("fade")} className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-black/10 dark:hover:bg-white/10">
                <span className="flex-1">Fade after a few seconds<span className="block text-[10px] opacity-60">Bubbles clear ~6s after each reply</span></span>
                {msgMode === "fade" && <Check className="w-3 h-3 text-primary flex-shrink-0" />}
              </button>
              <button onClick={() => setMsgModeSafe("hidden")} className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-black/10 dark:hover:bg-white/10">
                <span className="flex-1">Voice only<span className="block text-[10px] opacity-60">No text pops on screen</span></span>
                {msgMode === "hidden" && <Check className="w-3 h-3 text-primary flex-shrink-0" />}
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 flex-shrink-0">
          {onToggleStretch && (
            <button onClick={onToggleStretch} title={stretched ? "Shrink phone" : "Stretch phone bigger"}
              className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted flex-shrink-0">
              {stretched ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
          )}
          <button onClick={() => { const n = !muted; setMuted(n); announce(n ? "AI voice muted. I'll still answer on screen." : "AI voice on."); }}
            title={muted ? "AI voice is muted — tap to unmute (replies keep coming as text)" : "Mute the AI's voice — replies stay on screen as text"}
            className={`p-1.5 rounded-lg transition-colors ${muted ? "text-amber-400 hover:bg-amber-400/10" : onVideo ? "text-white hover:bg-white/20" : "text-muted-foreground hover:text-foreground hover:bg-muted"}`}>
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button onClick={() => window.dispatchEvent(new CustomEvent("phone-request-minimize"))} title="Minimize — the call keeps running with the mic on"
            className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg hover:bg-muted"><Minus className="w-4 h-4" /></button>
          <button onClick={() => endCall()} title="End call — stops the mic and exits the call"
            className="p-1.5 text-red-500 hover:text-red-400 rounded-lg hover:bg-red-500/10"><X className="w-4 h-4" /></button>
        </div>
      </div>

      {/* Everyone on the call — one tile per AI (up to 8): photo or looping
          video, with the speaker highlighted while they talk. */}
      {callState === "connected" && joined.length > 0 && (
        <CallParticipants participants={[activeAgent, ...joined]} speakingId={speakingId} videoOn={videoOn} onRemove={(id) => setJoined(j => j.filter(x => x.id !== id))} />
      )}

      {/* Dialer / ringing — the phone-call experience before connecting.
          Say "call <name or job title>" or tap a name; it rings like a real
          call, and connects on video automatically when the AI has video. */}
      {callState !== "connected" ? (
        callState === "away" && awayAgent ? (
          <AwayCallScreen agent={awayAgent} value={awayInput} onChange={setAwayInput} onSend={() => leaveMessage(awayInput)} onEnd={endAway} onVideo={onVideo} messageLeft={awayLeft} />
        ) : ringing ? (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-6">
            <div className="relative mb-4">
              <span className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />
              <AgentAvatar agent={ringing.agent || activeAgent} className="relative w-28 h-28 rounded-full ring-4 ring-primary/60 overflow-hidden" iconSize="w-12 h-12" />
            </div>
            <p className={`text-lg font-semibold ${onVideo ? "text-white" : ""}`}>Calling {ringing.agent?.name || activeAgent.name}…</p>
            <p className={`text-xs mt-1 ${onVideo ? "text-white/70" : "text-muted-foreground"}`}>{ringing.video ? "Video call" : "Voice call"}</p>
            <button onClick={cancelRinging}
              className="mt-6 flex items-center gap-2 px-5 py-2.5 rounded-full bg-destructive text-white text-sm font-medium hover:bg-destructive/90">
              <X className="w-4 h-4" /> Cancel
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col items-center justify-center text-center px-4 py-2 overflow-y-auto">
            <AgentAvatar agent={activeAgent} className="w-24 h-24 rounded-full mb-3 ring-2 ring-border overflow-hidden" iconSize="w-10 h-10" />
            <p className={`text-base font-semibold ${onVideo ? "text-white" : ""}`}>{activeAgent.name}</p>
            <p className={`text-[11px] mt-0.5 ${onVideo ? "text-white/70" : "text-muted-foreground"}`}>{activeAgent.job_title || activeAgent.role || "Your AI"}</p>
            <p className={`text-xs mt-3 max-w-[240px] ${onVideo ? "text-white/80" : "text-muted-foreground"}`}>
              {micError ? "The mic is off — tap a name below to call." : `Say "call ${activeAgent.name}" (or their job title) — or tap a name below.`}
            </p>
            <button onClick={() => startCall(activeAgent)} title={`Call ${activeAgent.name}`}
              className={`mt-4 w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-105 ${onVideo ? "bg-white/20 backdrop-blur-sm ring-1 ring-white/30" : "bg-primary"}`}>
              <Phone className="w-6 h-6 text-white" />
            </button>
            {agents.filter(a => a.id !== activeAgent?.id).length > 0 && (
              <div className="mt-5 w-full max-h-36 overflow-y-auto space-y-1">
                {agents.filter(a => a.id !== activeAgent?.id).map(a => (
                  <button key={a.id} onClick={() => startCall(a)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left transition-colors ${onVideo ? "bg-white/10 hover:bg-white/20" : "bg-muted/60 hover:bg-muted"}`}>
                    <AgentAvatar agent={a} className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0" iconSize="w-4 h-4" />
                    <span className={`text-sm font-medium truncate ${onVideo ? "text-white" : ""}`}>{a.name}</span>
                    <span className={`text-[10px] truncate flex-1 text-right ${onVideo ? "text-white/60" : "text-muted-foreground"}`}>{a.away ? "Away" : (a.job_title || a.role || "")}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )
      ) : (
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
        {conversation.length === 0 && !transcript && !processing && !speaking && (
          <div className="h-full flex flex-col items-center justify-center text-center px-2">
            <AgentAvatar agent={activeAgent} className="w-16 h-16 rounded-full mb-3" iconSize="w-8 h-8" />
            <p className={`text-base font-semibold ${onVideo ? "text-white" : ""}`}>{activeAgent.name}</p>
            <p className={`text-sm mt-2 max-w-[260px] ${onVideo ? "text-white/80" : "text-muted-foreground"}`}>Just talk — no button needed. Tap anything I'm saying to cut me off, and if I go quiet I'll sleep until you say my name, <span className={`font-medium ${onVideo ? "text-white" : "text-foreground"}`}>"Question"</span> or <span className={`font-medium ${onVideo ? "text-white" : "text-foreground"}`}>"Hello"</span>.</p>
          </div>
        )}
        {msgMode !== "hidden" && (msgMode === "always" || Date.now() - lastConvAt < 6000) && conversation.slice(-12).map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${m.role === "user" ? "bg-primary text-white rounded-br-md" : onVideo ? "bg-black/55 text-white backdrop-blur-sm rounded-bl-md" : "bg-muted border border-border rounded-bl-md"}`}>
              {m.role === "assistant" && m.agentName && (
                <p className="text-[10px] font-semibold mb-0.5 opacity-80">{m.agentName}</p>
              )}
              {m.content}
            </div>
          </div>
        ))}
        {transcript && msgMode !== "hidden" && (
          <div className="flex justify-end">
            <div className="max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-sm bg-primary/15 border border-primary/30 italic">{transcript}</div>
          </div>
        )}
        {msgMode === "hidden" && conversation.length > 0 && (
          <p className={`text-center text-[11px] ${onVideo ? "text-white/60" : "text-muted-foreground"}`}>Voice-only — no text on screen (change it in voice settings)</p>
        )}
        {(processing || speaking) && (
          <div className="flex justify-start">
            {speaking ? (
              <button onClick={interruptSpeaking} title="Tap to stop her and talk" className={`rounded-2xl rounded-bl-md px-3.5 py-2.5 flex items-center gap-2 text-sm cursor-pointer hover:ring-2 hover:ring-primary/40 ${onVideo ? "bg-black/55 text-white backdrop-blur-sm" : "bg-muted border border-border"}`}>
                <Volume2 className="w-4 h-4 text-primary animate-pulse" />
                Speaking — tap to interrupt
              </button>
            ) : (
              <div className={`rounded-2xl rounded-bl-md px-3.5 py-2.5 flex items-center gap-2 text-sm ${onVideo ? "bg-black/55 text-white backdrop-blur-sm" : "bg-muted border border-border"}`}>
                <Loader2 className="w-4 h-4 animate-spin text-primary" /> Thinking…
              </div>
            )}
          </div>
        )}
        {lastAction && (
          <p className="text-xs text-primary flex items-center justify-center gap-1 font-medium">
            <ArrowRight className="w-3 h-3" /> {lastAction}
          </p>
        )}
      </div>
      )}

      {/* Reading progress — which part of the document she's on */}
      {readingLabel && (
        <p className={`px-4 pb-1 text-[10px] flex items-center gap-1 flex-shrink-0 ${onVideo ? "text-white/80" : "text-muted-foreground"}`}>
          <BookOpen className="w-3 h-3 text-primary" /> {readingLabel} — tap my bubble to interrupt, say "continue" for the next part
        </p>
      )}

      {/* Media popup — a video the AI plays during the call pops up here */}
      {mediaOverlay && overlaySrc && (
        <div className="absolute inset-3 z-30 flex flex-col bg-black rounded-2xl overflow-hidden ring-2 ring-primary/60 shadow-2xl">
          <div className="flex items-center justify-between px-3 py-2 bg-black/80 flex-shrink-0">
            <p className="text-xs text-white font-medium truncate">{mediaOverlay.name || "Video"}</p>
            <button onClick={() => { setMediaOverlay(null); if (activeRef.current && !speakingRef.current && !processLock.current) resumeRecognition(); }} className="p-1 text-white/80 hover:text-white" title="Close video"><X className="w-4 h-4" /></button>
          </div>
          <video
            src={overlaySrc}
            className="flex-1 min-h-0 w-full object-contain"
            controls
            autoPlay
            playsInline
            loop={mediaOverlay.playlist ? (!!mediaOverlay.playlist.action.videos?.[mediaOverlay.playlist.videoIdx]?.loop || (mediaOverlay.playlist.videoIdx === mediaOverlay.playlist.action.videos.length - 1 && (mediaOverlay.playlist.action.loop_mode || "loop_last") === "loop_last")) : false}
            onEnded={mediaOverlay.playlist ? handleOverlayEnded : undefined}
          />
        </div>
      )}

      {/* Notes options popup — choose transcript / audio / video before the
          AI starts listening */}
      {notesOptionsOpen && (
        <NotesOptionsModal notesCount={notesLines.length} onClose={() => setNotesOptionsOpen(false)} onStart={startNotesMode} />
      )}

      {/* Notes panel — live note lines while listening, with the REC timer */}
      {(notesMode || notesCompiling) && (
        <div className={`absolute inset-x-3 bottom-20 z-40 flex flex-col rounded-2xl overflow-hidden ring-2 shadow-2xl ${onVideo ? "ring-amber-400 bg-black/85 text-white backdrop-blur-md" : "ring-amber-500/50 bg-card text-foreground border border-border"}`} style={{ maxHeight: "55%" }}>
          <div className="flex items-center justify-between px-3 py-2 flex-shrink-0">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <NotebookPen className="w-3.5 h-3.5 text-amber-500" />
              {notesCompiling ? "Compiling recap…" : `Notes — listening (${notesLines.length})`}
              {(notesRecording?.audio || notesRecording?.video) && (
                <span className="flex items-center gap-1 text-[10px] font-bold text-red-400">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" /> REC {Math.floor(notesRecSecs / 60)}:{String(notesRecSecs % 60).padStart(2, "0")}{notesRecording?.video ? " · video" : " · audio"}
                </span>
              )}
            </p>
            <button onClick={closeNotes} title="Close notes" className="p-1 opacity-70 hover:opacity-100"><X className="w-3.5 h-3.5" /></button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto px-3 pb-2 text-[11px] leading-relaxed">
            {notesCompiling ? (
              <p className="flex items-center gap-1.5 opacity-80"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Turning everything I heard into your recap…</p>
            ) : (
              notesLines.map((l, i) => (
                <p key={i} className="border-b border-white/10 dark:border-border pb-1 mb-1">{l}</p>
              ))
            )}
            {notesMode && !notesCompiling && notesLines.length === 0 && <p className="italic opacity-70">Listening — everything you say is being written down{notesRecording?.audio || notesRecording?.video ? " and recorded" : ""}. Press Notes again for the recap.</p>}
          </div>
        </div>
      )}

      {/* Camera preview while video-recording the notes session */}
      {notesCamStream && (
        <div className="absolute top-14 right-3 z-40 w-24 h-32 rounded-xl overflow-hidden ring-2 ring-red-500 shadow-2xl bg-black pointer-events-none">
          <video ref={(el) => { if (el && notesCamStream) { try { el.srcObject = notesCamStream; } catch {} } }} autoPlay muted playsInline className="w-full h-full object-cover" />
          <span className="absolute bottom-1 left-1 text-[9px] font-bold text-white bg-red-600 px-1 rounded">REC</span>
        </div>
      )}

      {/* The compiled recap — full breakdown with save to contact (searchable
          by name/email/business, changeable anytime), email to multiple
          people, copy, and downloads of the recordings */}
      {notesRecap && (
        <RecapModal recap={notesRecap.recap} transcript={notesRecap.transcript} media={notesRecap.media}
          contact={notesContact} onPickContact={setNotesContact}
          onClose={closeNotes} onSave={saveNotes} saving={notesSaving} saved={notesSaved} />
      )}

      {/* Video toggle — one tap turns the call into a video call (Video Chat
          Media studio clips first, then profile media) and back to voice. */}
      {callState === "connected" && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2">
          <button onClick={() => setVideoOn(v => !v)}
            title={videoOn ? "Turn off video — voice only" : "Turn on video — switch to a video call"}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium backdrop-blur-sm transition-colors ${videoOn ? "bg-primary text-white" : "bg-black/60 text-white hover:bg-black/80"}`}>
            <Video className="w-3.5 h-3.5" /> {videoOn ? "Video on" : "Video off"}
          </button>
          {/* Small ON AIR stop icon — the big fixed bottom pill used to cover
              the notes and call buttons on mobile. Tap = stop ALL listening. */}
          {active && (
            <button onClick={() => { window.dispatchEvent(new CustomEvent("voice-end-session")); window.dispatchEvent(new CustomEvent("voice-mic-takeover", { detail: { token: "global-stop" } })); }}
              title="ON AIR — the mic is listening. Tap to stop ALL AI listening."
              className="relative w-9 h-9 rounded-full bg-red-500 text-white flex items-center justify-center shadow-lg hover:bg-red-600 transition-colors">
              <span className="absolute inset-0 rounded-full border-2 border-red-400/50 animate-ping" />
              <MicOff className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Footer — big mic + hands-free status */}
      <div className={`relative z-40 px-4 py-3 border-t flex items-center gap-3 flex-shrink-0 ${onVideo ? "bg-black/40 backdrop-blur-sm border-white/10" : "border-border"}`}>
        <div className="relative flex items-stretch flex-shrink-0" ref={micMenuRef}>
          <button
            onClick={micMode === "hold" ? undefined : (speaking ? interruptSpeaking : active ? stopSession : startSession)}
            onPointerDown={micHoldDown}
            onPointerUp={micHoldUp}
            onPointerLeave={micHoldUp}
            onContextMenu={e => { if (micMode === "hold") e.preventDefault(); }}
            title={micMode === "hold" ? "Hold to talk — press and hold the mic, release when done" : speaking ? "Tap to cut her off and talk" : active ? "Tap to go OFF AIR — stops the mic" : "Tap to go ON AIR — the mic starts listening"}
            className="w-14 h-14 rounded-l-full flex items-center justify-center transition-all shadow-lg bg-primary hover:bg-primary/90 flex-shrink-0 relative">
            {listening && <span className="absolute inset-0 rounded-l-full border-4 border-primary/30 animate-ping" />}
            {processing ? <Loader2 className="w-6 h-6 text-white animate-spin" /> :
              speaking ? <Volume2 className="w-6 h-6 text-white animate-pulse" /> :
              listening ? (
                <span className="flex items-end gap-1 h-6 origin-bottom">
                  {[0, 1, 2, 3, 4].map(i => (
                    <span key={i} className="w-1.5 bg-white rounded-full origin-bottom animate-voice-wave" style={{ height: "100%", animationDelay: `${i * 120}ms` }} />
                  ))}
                </span>
              ) :
              <Mic className="w-6 h-6 text-white" />}
          </button>
          <button onClick={() => setMicMenuOpen(o => !o)} title="Mic options — tap to talk or hold to talk" className="w-5 rounded-r-full bg-primary/80 hover:bg-primary flex items-center justify-center flex-shrink-0">
            <ChevronUp className="w-3 h-3 text-white" />
          </button>
          {micMenuOpen && (
            <div className="absolute bottom-full left-0 mb-2 z-50 w-64 bg-card border border-border rounded-xl shadow-2xl py-1.5 text-left">
              <p className="px-3 py-1 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">How to use the mic</p>
              <button onClick={() => changeMicMode("tap")} className="w-full flex items-start gap-2 px-3 py-1.5 text-[11px] hover:bg-muted text-left">
                <span className="flex-1">Tap to talk<span className="block text-[10px] text-muted-foreground">Click once — the mic stays on. Click it again to turn it off.</span></span>
                {micMode === "tap" && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
              </button>
              <button onClick={() => changeMicMode("hold")} className="w-full flex items-start gap-2 px-3 py-1.5 text-[11px] hover:bg-muted text-left">
                <span className="flex-1">Hold to talk<span className="block text-[10px] text-muted-foreground">Press and hold the mic — it only listens while it's held down.</span></span>
                {micMode === "hold" && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
              </button>
              <div className="border-t border-border my-1" />
              <button onClick={() => { const n = !wakeWord; setWakeWord(n); try { localStorage.setItem("voice_wake_word", n ? "1" : "0"); } catch {} announce(n ? "Wake word on. I only respond when you say my name." : "Wake word off. Talk freely — I'll answer anything you say."); setMicMenuOpen(false); }} className="w-full flex items-start gap-2 px-3 py-1.5 text-[11px] hover:bg-muted text-left">
                <AudioLines className="w-3.5 h-3.5 mt-0.5 text-primary" />
                <span className="flex-1">{wakeWord ? "Talk freely — no wake word" : "Require my name first"}<span className="block text-[10px] text-muted-foreground">{wakeWord ? "Turn this on and I'll answer whatever you say — you never need my name." : "Only speech that starts with my name counts as a command. Tap to switch back."}</span></span>
              </button>
              <div className="border-t border-border my-1" />
              <button onClick={() => { setMicMenuOpen(false); if (active) stopSession(); else startSession(); }} className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-muted text-left">
                <Mic className="w-3.5 h-3.5 text-primary" />
                <span>{active ? "Turn mic OFF AIR now" : "Turn mic ON AIR now"}</span>
              </button>
            </div>
          )}
        </div>
        {callState === "connected" && (
          <button onClick={() => { if (notesMode) endNotesMode(); else setNotesOptionsOpen(true); }}
            title={notesMode ? "Finish notes — compile everything I heard into a full recap with your recordings" : "Notes mode — I'll listen and take notes of your call without talking; choose transcript / audio / video first"}
            className={`flex items-center gap-1.5 px-3 h-11 rounded-full text-[11px] font-bold shadow-lg flex-shrink-0 transition-colors ${notesMode ? "bg-amber-500 text-white hover:bg-amber-600" : "bg-muted text-foreground border border-border hover:bg-muted/70"}`}>
            <NotebookPen className="w-3.5 h-3.5" /> Notes{notesMode ? ` (${notesLines.length})` : ""}
          </button>
        )}
        {(speaking || mediaOverlay || readingLabel) && (
          <button onClick={stopAllPlayback} title="Stop — silence the AI, close any playing video, and end the reading"
            className="flex items-center gap-1.5 px-3 h-11 rounded-full bg-destructive text-white text-[11px] font-bold shadow-lg hover:bg-destructive/90 flex-shrink-0">
            <Square className="w-3.5 h-3.5" fill="currentColor" /> Stop
          </button>
        )}
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-medium truncate ${onVideo ? "text-white" : ""}`}>{statusLine}</p>
          <p className={`text-[10px] truncate ${onVideo ? "text-white/70" : "text-muted-foreground"}`}>
            {standby ? "Dozing — say my name, 'question', or 'hello'" : micMode === "hold" ? "Hold the mic to talk · release when done · the mic pauses while she talks — tap to cut in" : wakeWord ? "Wake word on — say my name, 'question', or 'hello' first · keep me on all day" : "Always listening · the mic pauses while she talks — tap to cut in · keep me on all day"}
          </p>
        </div>
        {active ? (
          <button onClick={submitTranscript} disabled={!transcript.trim() || processing} className="flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-medium hover:bg-primary/90 disabled:opacity-40 flex-shrink-0">
            {processing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Send
          </button>
        ) : (
          <p className={`text-[11px] text-right flex-shrink-0 max-w-[45%] ${onVideo ? "text-white/70" : "text-muted-foreground"}`}>
            Always listening once ON AIR · tap to cut in while she talks · wake from quiet mode with a name, 'question', or 'hello' · keep it on all day
          </p>
        )}
      </div>
      </div>
    </div>
  );
}