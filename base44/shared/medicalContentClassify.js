// Deterministic medical screen for social captions, hashtags, and media text.
// Term lists live in medicalContentTerms.js. This file only applies them.
//
// Fail closed: a missing payload or a throw becomes medical. An empty caption
// is not medical — there is nothing to publish a claim about — but a draft
// with no stored classification is still treated as medical by publishDecision.

import {
  MEDICAL_REGEX,
  MEDICAL_TERMS,
  WELLNESS_TERMS,
} from "./medicalContentTerms.js";

export const CLASSIFIER_VERSION = "2026-11-27.1";

const MAX_REASONS = 12;

export function normalizeSocialText(raw) {
  return String(raw || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function looseText(raw) {
  return String(raw || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function pushPart(chunks, value) {
  if (value == null) return;
  if (typeof value === "string") {
    if (value.trim()) chunks.push(value);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => pushPart(chunks, item));
    return;
  }
  if (typeof value === "object") {
    pushPart(chunks, value.caption);
    pushPart(chunks, value.body);
    pushPart(chunks, value.subject);
    pushPart(chunks, value.text);
    pushPart(chunks, value.alt);
    pushPart(chunks, value.name);
    pushPart(chunks, value.hashtags);
    pushPart(chunks, value.mediaText);
    pushPart(chunks, value.media_text);
    pushPart(chunks, value.mediaAlt);
    pushPart(chunks, value.media_alt);
    pushPart(chunks, value.message);
    pushPart(chunks, value.link);
  }
}

export function textFromParts(input) {
  if (typeof input === "string") return input;
  if (!input || typeof input !== "object") return "";
  const chunks = [];
  if (Array.isArray(input)) {
    input.forEach((item) => pushPart(chunks, item));
    return chunks.join("\n");
  }
  pushPart(chunks, input.caption);
  pushPart(chunks, input.body);
  pushPart(chunks, input.subject);
  pushPart(chunks, input.hashtags);
  pushPart(chunks, input.mediaText);
  pushPart(chunks, input.media_text);
  pushPart(chunks, input.mediaAlt);
  pushPart(chunks, input.media_alt);
  pushPart(chunks, input.message);
  pushPart(chunks, input.link);
  pushPart(chunks, input.text);
  pushPart(chunks, input.attachments);
  pushPart(chunks, input.extra);
  return chunks.join("\n");
}

export function contentFingerprint(input) {
  const text = normalizeSocialText(typeof input === "string" ? input : textFromParts(input || {}));
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${(h >>> 0).toString(16).padStart(8, "0")}:${text.length}`;
}

function uniqueReasons(list) {
  const out = [];
  const seen = new Set();
  for (const item of list) {
    const label = String(item || "").trim().slice(0, 180);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= MAX_REASONS) break;
  }
  return out;
}

function result({ medical, reasons, hash }) {
  return {
    medical_flag: medical,
    review_required: medical,
    medical_reasons: reasons,
    classifier_version: CLASSIFIER_VERSION,
    classified_at: new Date().toISOString(),
    content_hash: hash || "",
  };
}

export function failClosed(reason) {
  return result({
    medical: true,
    reasons: [reason || "classification_error"],
    hash: "",
  });
}

function termHits(normalized, terms) {
  const hay = ` ${normalized} `;
  const hits = [];
  for (const entry of terms) {
    const folded = normalizeSocialText(entry.term || entry.label || "");
    if (!folded) continue;
    if (hay.includes(` ${folded} `)) hits.push(entry.label || folded);
  }
  return hits;
}

function regexHits(raw, loose) {
  const hits = [];
  for (const entry of MEDICAL_REGEX) {
    const source = entry.source === "raw" ? raw : loose;
    if (entry.re.test(source)) hits.push(entry.label);
  }
  return hits;
}

// Pure screen. Never throws. Null/undefined fails closed. A string or a
// parts object is classified. Wellness words are not in the medical lists,
// so they pass unless a medical term or pattern is also present.
export function classifySocialContent(input) {
  try {
    if (input == null) return failClosed("classification_missing");
    const rawJoined = textFromParts(input);
    const loose = looseText(rawJoined);
    const normalized = normalizeSocialText(rawJoined);
    const hash = contentFingerprint(normalized);
    if (!normalized && !/(?:^|[^A-Za-z0-9])ED(?:[^A-Za-z0-9]|$)/.test(rawJoined)) {
      return result({ medical: false, reasons: [], hash });
    }
    const reasons = uniqueReasons([
      ...termHits(normalized, MEDICAL_TERMS),
      ...regexHits(rawJoined, loose),
    ]);
    return result({ medical: reasons.length > 0, reasons, hash });
  } catch (err) {
    return failClosed("classification_error");
  }
}

// The model may only add a flag. A clean or failed model result leaves the
// deterministic result alone, including a flag it already set.
export function mergeLlmSignal(deterministic, llm) {
  const base = deterministic && deterministic.classifier_version
    ? deterministic
    : failClosed("classification_missing");
  const modelHit = !!(llm && llm.error !== true && llm.medical === true);
  if (!modelHit) return base;
  const added = Array.isArray(llm.reasons) ? llm.reasons : [];
  return {
    ...base,
    medical_flag: true,
    review_required: true,
    medical_reasons: uniqueReasons([...(base.medical_reasons || []), ...added, "llm"]),
  };
}

// A review score never makes a draft publishable. Only an in-app confirm,
// recorded as method "in_app_confirm", matches. Score fields are ignored.
export function isHumanApproval(approval, contentHash) {
  if (!approval || approval.revoked) return false;
  if (approval.method !== "in_app_confirm") return false;
  if (!approval.approver_user_id || !approval.content_hash || !contentHash) return false;
  return approval.content_hash === contentHash;
}

// Server and UI both use this. Medical, missing, or unversioned classification
// cannot publish unless a human approval record matches this exact content hash.
export function publishDecision({ classification, approval, contentHash }) {
  const medical = !classification
    || classification.medical_flag !== false
    || classification.review_required === true
    || !classification.classifier_version;
  if (!medical) return { ok: true, via: "auto", reasons: [] };
  if (isHumanApproval(approval, contentHash)) {
    return { ok: true, via: "human_approval", reasons: classification?.medical_reasons || [] };
  }
  return {
    ok: false,
    via: "blocked",
    code: "medical_review_required",
    reasons: (classification && classification.medical_reasons && classification.medical_reasons.length)
      ? classification.medical_reasons
      : ["classification_missing"],
  };
}

export { WELLNESS_TERMS };
