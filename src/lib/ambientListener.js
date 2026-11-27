import { base44 } from "@/api/base44Client";
import { invokeAi, invokeAiTranscribe, invokeSignedUrl } from "@/lib/aiBackend";
import { setVoiceOnAir, claimMic, releaseMic } from "@/lib/voiceSessionStore";

// ── Scribe: the restricted PASSIVE LISTENER ─────────────────────────────────
//
// The safety architecture for the always-on mic:
//   • Turning the mic ON starts SCRIBE — a restricted listener whose ONLY
//     ability is to take notes. It has NO path to create, update, or delete
//     anything: overheard speech is never sent to a tool-enabled AI. The
//     phrases go straight into the user's private AmbientNote record, and a
//     plain (tool-less) LLM call compiles them into a daily summary.
//   • The user summons the FULL-POWER AI explicitly ("grab Naomi",
//     "can I talk to Naomi", just "Naomi"). Then Scribe hands the mic over:
//     the phone opens with the requested AI on a live voice call.
//   • Scribe NEVER comes back on by itself. When another surface takes the
//     mic, or a call ends, Scribe stays OFF until the user goes ON AIR again.
//     (The old auto-resume silently re-armed the mic after every call and
//     drained the workspace's integration credits.)
//   • "Hang up" / "stop listening" said while only Scribe is on, or one click
//     on the master mic dot, ends all listening.
//
// The mic engine mirrors VoiceChatMode: one persistent getUserMedia stream +
// energy VAD drives a MediaRecorder; each finished phrase is uploaded and
// transcribed (Whisper). Only ONE mic exists app-wide — Scribe claims it with
// its own token and stands down when another surface takes over. It never
// re-arms itself; only an explicit ON AIR does.

const TOKEN = "ambient_scribe_" + Math.random().toString(36).slice(2);

// Fuzzy word similarity (1 = identical) — Whisper never hears a name the same
// way twice ("Naomi" → "nayomi", "nomi", "know me").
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

const SUMMON_AGENTS = [
  { id: "naomi", variants: ["naomi", "nayomi", "nayome", "nayomee", "nomi", "nomy", "naomee", "naome", "nomey", "knowme"] },
  { id: "jarvis", variants: ["jarvis", "jervis", "javis", "jarvez", "jarvice"] },
];

// Explicit ways of asking for an AI — a name is only a SUMMON when one of
// these verbs is present, or the phrase is essentially just the name.
const SUMMON_VERB = /\b(?:grab|get|summon|wake|bring|call|talk|speak|need|want|see|wheres|where|can i)\b/i;

// Whisper hallucinations on background noise — a phrase that is ONLY one of
// these is noise, never real speech.
const HALLUCINATIONS = new Set([
  "thank you", "thanks", "thank you so much", "thank you very much", "thanks for watching",
  "thank you for watching", "subtitles by", "amara", "amara.org", "you", "bye", "okay", "ok",
  "mm", "mmm", "hmm", "uh huh", "you know", "like", "mmm hmm", "music", "la la",
]);

const normWords = (t) => (t || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);

const agentForWord = (w) => SUMMON_AGENTS.find(a => a.variants.some(v =>
  w === v || wordSimilarity(w, v) >= 0.8 || (v.length >= 5 && w.length >= 5 && (w.startsWith(v) || v.startsWith(w)))
)) || null;

/**
 * Does this phrase explicitly ask for a full-power AI? Returns the agent's
 * builtin id ("naomi" / "jarvis") or null. "grab Naomi", "can I talk to
 * Naomi", "wake up Naomi", and a bare hail ("Naomi?", "hey Naomi") summon;
 * a name mentioned in passing ("Naomi is a nice name") does not.
 */
export function detectSummon(raw) {
  const words = normWords(raw);
  if (!words.length) return null;
  for (let i = 0; i < words.length; i++) {
    let agent = agentForWord(words[i]);
    if (!agent && words[i + 1]) agent = agentForWord(words[i] + words[i + 1]); // "know" + "me"
    if (!agent) continue;
    if (SUMMON_VERB.test(raw) || words.length <= 3) return agent.id;
    return null; // name heard, but not an explicit ask
  }
  return null;
}

// ── State (subscribed to by the UI) ─────────────────────────────────────────
let state = { status: "off", error: "", phraseCount: 0, summary: "" };
const listeners = new Set();
const emit = () => listeners.forEach(l => l({ ...state }));

export const subscribeAmbientState = (l) => { listeners.add(l); l({ ...state }); return () => listeners.delete(l); };
export const getAmbientState = () => ({ ...state });

export const ambientTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// ── Engine internals ────────────────────────────────────────────────────────
let wired = false, explicitStop = false;
let streamRef = null, ctxRef = null, analyserRef = null, recRef = null;
let recActive = false, vadOn = false, noiseFloor = 0.003, recStart = 0;
let parts = [], buffer = [], recordId = null;
let compileTimer = null, persistQueued = false, persisting = false, compiling = false;
let onSummonRef = null;

function wireEvents() {
  if (wired) return;
  wired = true;
  // The master mic dot / "stop all listening" — a hard, explicit stop.
  window.addEventListener("ambient-stop", () => fullStop());
  // Another voice surface (phone call, notes mode, dictation) takes the mic —
  // Scribe stands down and STAYS down. No auto-resume on mic release or call
  // end: the mic only ever restarts when the user goes ON AIR again.
  window.addEventListener("voice-mic-takeover", (e) => {
    if (e.detail?.token && e.detail.token !== TOKEN && state.status === "listening") pause("paused");
  });
}

async function startCapture() {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    state.error = "Voice input isn't supported in this browser.";
    emit();
    return false;
  }
  window.dispatchEvent(new CustomEvent("voice-mic-takeover", { detail: { token: TOKEN } }));
  claimMic(TOKEN);
  try {
    streamRef = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch {
    releaseMic(TOKEN);
    state.error = "Microphone access was blocked — allow mic permissions and try again.";
    emit();
    return false;
  }
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") { try { ctx.resume(); } catch {} }
    ctxRef = ctx;
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    ctx.createMediaStreamSource(streamRef).connect(an);
    analyserRef = an;
  } catch {}
  vadOn = true;
  vadLoop();
  return true;
}

function teardownCapture() {
  vadOn = false;
  if (recActive) {
    const r = recRef; recRef = null; recActive = false;
    try { if (r) { r.onstop = null; r.stop(); } } catch {}
  }
  releaseMic(TOKEN);
  if (streamRef) { try { streamRef.getTracks().forEach(t => t.stop()); } catch {} streamRef = null; }
  if (ctxRef) { try { ctxRef.close(); } catch {} ctxRef = null; }
  analyserRef = null;
}

// Energy loop — starts a recording when speech begins, stops it once the
// speaker pauses. Adaptive threshold rides above the room's noise floor.
function vadLoop() {
  if (!vadOn) return;
  const an = analyserRef;
  if (an) {
    const buf = new Float32Array(an.fftSize);
    try { an.getFloatTimeDomainData(buf); } catch { setTimeout(vadLoop, 150); return; }
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const now = Date.now();
    const speakingNow = rms > Math.max(0.007, noiseFloor * 2.6);
    if (!speakingNow && !recActive) noiseFloor = Math.min(0.02, noiseFloor * 0.9 + rms * 0.1);
    if (speakingNow && !recActive) startRecorder();
    else if (!speakingNow && recActive && now - recStart > 1500) flushRecorder();
  }
  setTimeout(vadLoop, 70);
}

function startRecorder() {
  try {
    const mime = window.MediaRecorder.isTypeSupported?.("audio/webm") ? "audio/webm"
      : window.MediaRecorder.isTypeSupported?.("audio/mp4") ? "audio/mp4" : "";
    const rec = new MediaRecorder(streamRef, mime ? { mimeType: mime } : undefined);
    parts = [];
    rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    rec.onstop = () => transcribeChunk();
    rec.start();
    recRef = rec;
    recActive = true;
    recStart = Date.now();
  } catch { recActive = false; }
}

function flushRecorder() {
  const rec = recRef;
  recRef = null;
  recActive = false;
  if (!rec) return;
  // A very short blip is noise, not speech — discard it.
  if (Date.now() - (recStart || 0) < 500) { try { rec.onstop = null; rec.stop(); } catch {} return; }
  try { rec.stop(); } catch {}
}

async function transcribeChunk() {
  const chunks = parts;
  parts = [];
  if (!chunks.length) return;
  const blob = new Blob(chunks, { type: chunks[0]?.type || "audio/webm" });
  if (blob.size < 3000) return;
  // Credit-burn guard: every phrase costs a file upload + a transcription, so
  // a noisy room (TV, radio, background talk) can quietly spend thousands of
  // integration credits a day. Past the daily cap Scribe stops itself and
  // stays off — even when the user deliberately left it listening.
  try {
    const capKey = "ambient_phrase_count_" + ambientTodayStr();
    const used = Number(localStorage.getItem(capKey)) || 0;
    if (used >= 300) {
      state.error = "Daily listening limit reached (300 phrases). Scribe stopped itself to protect your credits — go ON AIR again tomorrow.";
      fullStop();
      emit();
      return;
    }
    localStorage.setItem(capKey, String(used + 1));
  } catch {}
  try {
    // Ambient audio is PRIVATE — uploaded to private storage and handed to the
    // transcriber through a short-lived signed link, never a public URL.
    const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file: new File([blob], "speech.webm", { type: blob.type }) });
    const signed = await invokeSignedUrl({ file_uri, expires_in: 300 });
    const res = await invokeAiTranscribe({ audio_url: signed?.signed_url || signed?.url });
    const text = (typeof res === "string" ? res : res?.text || "").trim();
    if (text) handlePhrase(text);
  } catch (e) { console.error("ambient transcribe failed:", e); }
}

function handlePhrase(t) {
  const plain = normWords(t).join(" ");
  if (plain.length < 2 || HALLUCINATIONS.has(plain)) return; // ASR noise, not speech
  // Verbal kill switch — "hang up" / "stop listening" ends ALL listening.
  if (/\bhang ?up\b|\bstop listening\b|\bturn (?:the )?mic(?:rophone)? off\b|\bmic off\b/.test(plain)) { fullStop(); return; }
  buffer.push({ text: t.trim().slice(0, 400), ts: new Date().toISOString() });
  state.phraseCount = buffer.length;
  emit();
  schedulePersist();
  // The ONE thing Scribe can do beyond notes: summon the requested full-power
  // AI on an EXPLICIT ask — then hand the mic over and stand down.
  const agent = detectSummon(t);
  if (agent) {
    pause("suspended");
    flushPersist();
    try { onSummonRef && onSummonRef(agent); } catch (e) { console.error(e); }
  }
}

// ── Persistence (the user's private AmbientNote record) ─────────────────────
function schedulePersist() {
  if (persistQueued) return;
  persistQueued = true;
  setTimeout(() => { persistQueued = false; flushPersist(); }, 4000);
}

async function flushPersist() {
  if (!buffer.length || persisting) return;
  persisting = true;
  try {
    const date = ambientTodayStr();
    const phrases = buffer.slice(-400);
    let brief = true;
    try { brief = localStorage.getItem("ambient_briefing_enabled") !== "0"; } catch {}
    if (!recordId) {
      const found = await base44.entities.AmbientNote.filter({ date }, { sort: "-updated_date", limit: 1 });
      const rec = (found?.items || found || [])[0];
      if (rec) {
        recordId = rec.id;
        await base44.entities.AmbientNote.update(rec.id, { phrases, include_in_briefing: brief });
      } else {
        const created = await base44.entities.AmbientNote.create({ date, phrases, include_in_briefing: brief, status: "recording" });
        recordId = created?.id;
      }
    } else {
      await base44.entities.AmbientNote.update(recordId, { phrases, include_in_briefing: brief });
    }
  } catch (e) { console.error("ambient note persist failed:", e); }
  finally { persisting = false; }
}

/**
 * Compile the day's phrases into structured notes — a plain, TOOL-LESS LLM
 * call: the model can only return text, so this can never create, update, or
 * delete anything on the site. Runs every 15 minutes while listening and once
 * more when listening stops.
 */
export async function compileNotes() {
  if (!buffer.length || compiling) return;
  compiling = true;
  try {
    const transcript = buffer.map(p => p.text).join("\n").slice(0, 14000);
    const res = await invokeAi({
      prompt: `You are Scribe, a RESTRICTED note-taking listener for one business owner. You only take notes — you have no tools and cannot change anything. Turn this transcript of their overheard day (noisy, partial, may include TV/radio/background talk) into notes.\n\nProduce:\n- summary: one short paragraph of what the day was about.\n- key_points: the main topics and facts worth remembering.\n- action_items: things the SPEAKER said they'd do ("I'll call the roofer").\n- promises: commitments made to specific people, with any dates/times mentioned.\n\nIgnore background noise, ads, and small talk. Only state what the transcript supports — never invent.\n\nTRANSCRIPT:\n${transcript}`,
      response_json_schema: { type: "object", properties: {
        summary: { type: "string" },
        key_points: { type: "array", items: { type: "string" } },
        action_items: { type: "array", items: { type: "string" } },
        promises: { type: "array", items: { type: "string" } },
      } },
    });
    const r = (res && typeof res === "object") ? res : {};
    if (r.summary) { state.summary = String(r.summary).slice(0, 300); emit(); }
    if (recordId) {
      await base44.entities.AmbientNote.update(recordId, {
        summary: String(r.summary || "").slice(0, 2000),
        key_points: (r.key_points || []).slice(0, 20),
        action_items: (r.action_items || []).slice(0, 20),
        promises: (r.promises || []).slice(0, 20),
        status: "compiled",
        last_compiled: new Date().toISOString(),
      });
    }
  } catch (e) { console.error("ambient compile failed:", e); }
  finally { compiling = false; }
}

// ── Public controls ─────────────────────────────────────────────────────────
function pause(status) {
  teardownCapture();
  state.status = status;
  setVoiceOnAir(false); // the surface taking the mic sets it live again
  emit();
}

function fullStop() {
  explicitStop = true;
  if (compileTimer) { clearInterval(compileTimer); compileTimer = null; }
  teardownCapture();
  state.status = "off";
  setVoiceOnAir(false);
  emit();
  flushPersist();
  compileNotes();
}

/**
 * Start Scribe — the restricted passive listener. Safe to call repeatedly;
 * it no-ops while already running or suspended (waiting for the mic back).
 * onSummon(agentId) fires when the user explicitly asks for a full-power AI.
 */
export async function startAmbientListener({ onSummon } = {}) {
  onSummonRef = onSummon || null;
  wireEvents();
  if (state.status === "listening") return true;
  // A parked Scribe (paused/suspended by another surface — with auto-resume
  // removed it stays parked) restarts cleanly through the normal mic-claim
  // handshake instead of silently no-opping while looking "on".
  state.status = "off";
  explicitStop = false;
  state.error = "";
  emit();
  // Pick up today's record so a mid-day restart keeps the whole day's notes.
  try {
    const found = await base44.entities.AmbientNote.filter({ date: ambientTodayStr() }, { sort: "-updated_date", limit: 1 });
    const rec = (found?.items || found || [])[0];
    if (rec) {
      recordId = rec.id;
      buffer = (rec.phrases || []).slice();
      state.phraseCount = buffer.length;
      if (rec.summary) state.summary = rec.summary;
    } else { recordId = null; buffer = []; state.phraseCount = 0; state.summary = ""; }
  } catch { recordId = null; buffer = []; state.phraseCount = 0; }
  const ok = await startCapture();
  if (!ok) { state.status = "off"; emit(); return false; }
  state.status = "listening";
  setVoiceOnAir(true);
  emit();
  if (compileTimer) clearInterval(compileTimer);
  compileTimer = setInterval(() => compileNotes(), 15 * 60 * 1000);
  return true;
}

/** Explicitly end passive listening (settings button). */
export function stopAmbientListener() { fullStop(); }