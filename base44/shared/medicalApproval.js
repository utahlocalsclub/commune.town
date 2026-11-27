// Who is allowed to mark a medical social draft as human-approved.
//
// App MCP is OAuth (base44/mcp/config.json), so a connected assistant acts as
// the signed-in user. Identity alone is not a human confirm. Approval is a
// two-step in-app action, and these checks reject the other callers first.
//
// A review score (including a second model scoring 8.5 or higher) is not a
// caller we trust and is not an approval. allowsAuto also refuses medical
// content at every autonomy level, including level 3 and an explicit "auto".

const LEVEL2_AUTO = new Set(["emails", "scheduling"]);

const SCORE_KEYS = ["review_score", "score", "ai_score", "quality_score", "rating"];

const CALLER_VALUES = new Set([
  "mcp", "agent", "automation", "service", "service_role", "workflow",
  "ai", "scheduled", "scheduler", "system",
]);

// Header names that mean the call is not the in-app Today page.
const BLOCK_HEADERS = [
  "x-base44-mcp",
  "x-base44-agent",
  "x-base44-agent-id",
  "x-base44-automation",
  "x-base44-workflow",
  "x-base44-workflow-id",
  "x-base44-trigger",
  "x-base44-scheduled",
  "mcp-session-id",
  "mcp-protocol-version",
];

function headerMap(headers) {
  const out = {};
  if (!headers) return out;
  if (typeof headers.forEach === "function") {
    headers.forEach((value, key) => { out[String(key).toLowerCase()] = String(value ?? ""); });
    return out;
  }
  for (const [key, value] of Object.entries(headers)) out[String(key).toLowerCase()] = String(value ?? "");
  return out;
}

export function hasReviewScore(record) {
  if (!record || typeof record !== "object") return false;
  return SCORE_KEYS.some((key) => record[key] != null && record[key] !== "");
}

// True when autonomy must not auto-run this task. Social with no proof that
// the classifier cleared it fails closed. A score never clears the block.
export function medicalBlocksAutonomy(taskType, context) {
  const social = taskType === "social" || context?.channel === "social";
  if (context?.medical === true || context?.medical_flag === true || context?.review_required === true) return true;
  if (hasReviewScore(context) && context?.medical !== false) return true;
  if (social && context?.medical !== false) return true;
  if (social && !context?.classifier_version) return true;
  return false;
}

// Same level rules as before, but medicalBlocksAutonomy runs first so level 3
// and an explicit auto override cannot publish medical content.
export function allowsAuto(profile, taskType, context) {
  if (medicalBlocksAutonomy(taskType, context)) return false;
  if (!profile) return false;
  const override = profile.task_autonomy?.[taskType];
  if (override === "auto") return true;
  if (override === "review") return false;
  const level = profile.autonomy_level || 1;
  if (level >= 3) return true;
  if (level === 2) return LEVEL2_AUTO.has(taskType);
  return false;
}

// issue_confirm and approve both use this. Anything that is not the in-app
// confirm header from a signed-in human is rejected.
export function classifyCaller({ headers, user, body }) {
  if (!user || !user.id || !user.email) {
    return { ok: false, kind: "service", reason: "no_signed_in_user" };
  }
  const role = String(user.role || "user").toLowerCase();
  if (role !== "user" && role !== "admin") {
    return { ok: false, kind: role || "unknown", reason: "role_not_human" };
  }
  const h = headerMap(headers);
  if (h["x-commune-ui-confirm"] !== "1") {
    return { ok: false, kind: "not_ui", reason: "missing_ui_confirm_header" };
  }
  for (const name of BLOCK_HEADERS) {
    if (h[name]) return { ok: false, kind: "mcp", reason: name };
  }
  for (const name of Object.keys(h)) {
    if (name.startsWith("x-mcp-") || name.startsWith("mcp-")) {
      return { ok: false, kind: "mcp", reason: name };
    }
  }
  const source = `${h["x-base44-source"] || ""} ${h["x-base44-caller"] || ""} ${h["x-base44-invocation"] || ""}`.toLowerCase();
  if (source.trim() && /mcp|agent|automation|workflow|service/.test(source)) {
    return { ok: false, kind: "mcp", reason: "caller_header" };
  }
  const ua = h["user-agent"] || "";
  if (/mcp|claude-user|anthropic|openai|python-requests|curl\/|go-http-client|node-fetch|undici/i.test(ua)) {
    return { ok: false, kind: "mcp", reason: "user_agent" };
  }
  const via = String(body?.via || body?.source || body?.caller || body?.actor || "").toLowerCase();
  if (CALLER_VALUES.has(via)) return { ok: false, kind: via, reason: "body_caller" };
  if (hasReviewScore(body)) return { ok: false, kind: "score", reason: "review_score_is_not_approval" };
  return { ok: true, kind: "ui", reason: "" };
}

export const CONFIRM_TTL_MS = 2 * 60 * 1000;

export function confirmStillValid(row, { userId, draftId, contentHash, uiSession, now = Date.now() }) {
  if (!row || row.used_at) return false;
  if (!row.nonce || !row.user_id || row.user_id !== userId) return false;
  if (row.draft_id !== draftId || row.content_hash !== contentHash) return false;
  if (!uiSession || row.ui_session !== uiSession) return false;
  const exp = new Date(row.expires_at).getTime();
  if (!Number.isFinite(exp) || exp <= now) return false;
  return true;
}
