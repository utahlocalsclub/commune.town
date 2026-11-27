import { base44 } from "@/api/base44Client";

const SESSION_KEY = "commune_ui_session";

export function uiSessionId() {
  try {
    let id = sessionStorage.getItem(SESSION_KEY);
    if (!id) {
      id = (crypto.randomUUID && crypto.randomUUID()) || `ui-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      sessionStorage.setItem(SESSION_KEY, id);
    }
    return id;
  } catch {
    return "";
  }
}

// Classify and send use the normal SDK invoke. The confirm steps use fetch so
// they can set a header that an MCP tool call (JSON arguments only) does not.
export async function socialDraftCall(action, payload = {}) {
  const body = { ...payload, action, ui_session: uiSessionId() };
  if (action !== "issue_confirm" && action !== "approve") {
    const res = await base44.functions.invoke("socialDraft", body);
    return res.data || {};
  }
  const res = await base44.functions.fetch("/socialDraft", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Commune-Ui-Confirm": "1",
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Social draft request failed");
    err.data = data;
    throw err;
  }
  return data;
}

// Missing classification is shown as medical so the queue fails closed.
export function socialReviewState(item) {
  if (!item || item.channel !== "social") return null;
  const missing = !item.classified_at || !item.classifier_version;
  const medical = missing || item.medical_flag !== false || item.review_required === true;
  const approved = !!(item.human_approved_by_id && item.human_approved_at && item.approved_content_hash && item.approved_content_hash === item.content_hash);
  const reasons = (item.medical_reasons && item.medical_reasons.length)
    ? item.medical_reasons
    : (missing ? ["classification_missing"] : []);
  return { medical, approved, reasons };
}
