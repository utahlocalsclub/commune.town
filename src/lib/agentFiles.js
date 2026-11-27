import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { resolveMediaUrl } from "@/lib/privateMedia";

// AI file library — the documents, audio clips, and videos uploaded to an AI's
// training. Users can ask an AI to READ a document aloud (page by page /
// paragraph by paragraph) or PLAY an audio/video clip (e.g. a video of the
// AI reading a book) during a voice call.

const VIDEO_RE = /\.(mp4|mov|mkv|avi|webm)(\?|$)/i;
const AUDIO_RE = /\.(mp3|wav|m4a|aac|ogg|oga|flac)(\?|$)/i;
const IMAGE_RE = /\.(jpe?g|png|gif|webp|bmp|svg)(\?|$)/i;

export function fileNameFromUrl(url) {
  try { return decodeURIComponent(String(url || "").split("/").pop().split("?")[0]); } catch { return "file"; }
}

export function mediaKind(url) {
  const u = String(url || "");
  if (VIDEO_RE.test(u)) return "video";
  if (AUDIO_RE.test(u)) return "audio";
  if (IMAGE_RE.test(u)) return "image";
  return "document";
}

/** Every file attached to an AI: training docs, shared docs, profile videos. */
export function getAgentFiles(agent = {}) {
  const out = [];
  const push = (url, source) => { if (url) out.push({ url, name: fileNameFromUrl(url), kind: mediaKind(url), source }); };
  (agent.training_file_urls || []).forEach(u => push(u, "training"));
  (agent.shared_file_urls || []).forEach(u => push(u, "shared"));
  (agent.profile_media || []).forEach(m => { if (m?.url && (m.type === "video" || m.type === "gif")) push(m.url, "media"); });
  if (agent.profile_video_url && agent.profile_media_type !== "image") push(agent.profile_video_url, "media");
  return out;
}

/** Prompt block listing the AI's readable/playable files ("" when none).
 *  Private files are listed through signed links the LLM can open. */
export async function buildFileManifest(agent) {
  const files = getAgentFiles(agent).filter(f => f.kind !== "image");
  if (!files.length) return "";
  const signed = await Promise.all(files.map(f => resolveMediaUrl(f.url)));
  return `\n\nFILES THE USER UPLOADED FOR YOU:\n${files.map((f, i) => `- ${f.name} (${f.kind}) [${signed[i]}]`).join("\n")}`;
}

function nameTokens(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(w => w.length > 2);
}

/**
 * Detect "read / play / list my files" spoken or typed requests.
 * Returns { kind: "read" | "play" | "list" | "continue", file?, files? } or
 * null when the message isn't about the AI's files. `hasReading` (a document
 * is currently being read aloud) enables "continue / next page" — otherwise
 * "continue" is left alone so normal conversation isn't hijacked.
 */
export function matchFileIntent(text, agent, hasReading = false) {
  const t = String(text || "").toLowerCase();
  const files = getAgentFiles(agent);
  if (!files.length) return null;

  if (/\bwhat (files|documents|books|docs)\b|\blist (your |all )?(files|documents|books)\b|\bwhich (files|books)\b/.test(t)) {
    const listable = files.filter(f => f.kind !== "image");
    if (listable.length) return { kind: "list", files: listable };
    return null;
  }
  if (hasReading && /\b(continue|keep going|go on|read more|next (page|paragraph|part|chapter))\b/.test(t)) {
    return { kind: "continue" };
  }
  const wantsRead = /\b(read|recite)\b/.test(t);
  const wantsPlay = /\b(play|watch|listen to|hear)\b/.test(t);
  if (!wantsRead && !wantsPlay) return null;

  // Fuzzy-match a file by name — every meaningful word of the filename should
  // appear in what the user said ("read think and grow rich" finds
  // "Think-and-Grow-Rich.pdf").
  let best = null, bestScore = 0;
  for (const f of files) {
    const toks = nameTokens(f.name);
    if (!toks.length) continue;
    const hits = toks.filter(w => t.includes(w)).length;
    const score = hits / toks.length;
    if (score > bestScore) { bestScore = score; best = f; }
  }
  if (!best || bestScore < 0.5) return null;
  if (best.kind === "video" || best.kind === "audio") return { kind: "play", file: best };
  if (best.kind === "image") return null;
  return { kind: "read", file: best };
}

/** The AI's pre-recorded media library (books, podcasts, vlogs recorded in
 *  its own voice) — separate from the training library. */
export function getAgentMediaLibrary(agent = {}) {
  return (agent.shared_media || []).filter(m => m?.url);
}

/** Voice-match a pre-recorded library clip: "read me that book", "play that
 *  podcast about nature and the human mind". Scores the spoken words against
 *  the clip's NAME, description, and tags — needs a read/play/listen/watch
 *  verb so normal chat isn't hijacked. Returns the match or null. */
export function matchLibraryMedia(text, agent) {
  const t = String(text || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (t.length < 3) return null;
  const lib = getAgentMediaLibrary(agent);
  if (!lib.length) return null;
  const hasVerb = /\b(read|play|listen|watch|hear|put on)\b/.test(t);
  const tWords = t.split(" ");
  let best = null, bestScore = 0;
  for (const m of lib) {
    const nameToks = nameTokens(m.name);
    const metaWords = [...new Set([...nameToks, ...nameTokens(m.description), ...(m.tags || []).flatMap(tg => nameTokens(tg))])];
    const nameHits = nameToks.filter(w => tWords.includes(w)).length;
    const metaHits = metaWords.filter(w => tWords.includes(w)).length;
    const nameScore = nameToks.length ? nameHits / nameToks.length : 0;
    const metaScore = metaWords.length ? metaHits / metaWords.length : 0;
    const score = Math.max(nameScore, metaScore * 0.9);
    if (score > bestScore) { bestScore = score; best = m; }
  }
  return hasVerb && bestScore >= 0.34 ? best : null;
}

/** Saying the NAME of one of the AI's shared audio/video files plays it —
 *  no "play" verb needed. Strict: every meaningful word of the file name must
 *  be spoken, so normal chat isn't hijacked. Returns the file or null. */
export function matchMediaByName(text, agent) {
  const t = String(text || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  if (t.length < 3) return null;
  const media = getAgentFiles(agent).filter(f => f.kind === "video" || f.kind === "audio");
  let best = null, bestScore = 0;
  for (const f of media) {
    const toks = nameTokens(f.name);
    if (!toks.length) continue;
    const words = t.split(" ");
    const hits = toks.filter(w => words.includes(w)).length;
    const score = hits / toks.length;
    if (score > bestScore) { bestScore = score; best = f; }
  }
  return bestScore >= 0.99 ? best : null; // the full name, spoken
}

/** Pull the full plain text out of an uploaded document (via the vision LLM). */
export async function extractDocumentText(url) {
  const res = await invokeAi({
    prompt: `Extract the complete plain text content of this document, preserving the paragraph breaks. Return ONLY the text itself — no summaries, no commentary, no markdown. If the document is very long, return as much as you can (up to about 5000 words).`,
    file_urls: [await resolveMediaUrl(url)],
  });
  const text = typeof res === "string" ? res : (res?.text || "");
  return String(text || "").trim();
}

/** Split extracted text into spoken-size chunks (paragraphs, then sentences). */
export function splitIntoChunks(text, maxChars = 900) {
  const paras = String(text || "").split(/\n{2,}/).map(p => p.trim()).filter(Boolean);
  const chunks = [];
  let cur = "";
  for (const p of paras) {
    if ((cur + "\n\n" + p).length > maxChars && cur) { chunks.push(cur); cur = p; }
    else cur = cur ? `${cur}\n\n${p}` : p;
  }
  if (cur) chunks.push(cur);
  const out = [];
  for (const c of chunks) {
    if (c.length <= maxChars * 1.5) { out.push(c); continue; }
    let s = "";
    for (const part of c.split(/(?<=[.!?])\s+/)) {
      if ((s + " " + part).length > maxChars && s) { out.push(s); s = part; }
      else s = s ? `${s} ${part}` : part;
    }
    if (s) out.push(s);
  }
  return out;
}