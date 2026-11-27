// Standalone classifier checks. No test runner.
//   node scripts/test-medical-classifier.mjs

import {
  CLASSIFIER_VERSION,
  WELLNESS_TERMS,
  classifySocialContent,
  contentFingerprint,
  mergeLlmSignal,
  publishDecision,
} from "../base44/shared/medicalContentClassify.js";
import {
  allowsAuto,
  classifyCaller,
  confirmStillValid,
  medicalBlocksAutonomy,
} from "../base44/shared/medicalApproval.js";

let failed = 0;

function check(name, cond) {
  if (cond) {
    console.log(`ok  ${name}`);
    return;
  }
  failed += 1;
  console.error(`FAIL  ${name}`);
}

function medical(input, name) {
  const result = classifySocialContent(input);
  check(`${name} → medical [${(result.medical_reasons || []).join(", ")}]`, result.medical_flag === true && result.review_required === true);
  return result;
}

function clear(input, name) {
  const result = classifySocialContent(input);
  check(`${name} → clear`, result.medical_flag === false && result.review_required === false && (result.medical_reasons || []).length === 0);
  return result;
}

const medicalCases = [
  ["Our TRT clinic offers testosterone therapy", "TRT clinic"],
  ["Semaglutide and tirzepatide dosing for weight loss", "GLP-1 generics"],
  ["Ask about Trimix and PT-141 for ED", "Trimix PT-141 ED"],
  ["Book a telehealth visit for your hormone panel", "telehealth hormone panel"],
  ["Symptoms of low T include fatigue", "symptoms of low T"],
  ["NAD+ injections and sermorelin peptides", "NAD+ peptides"],
  ["Ask your doctor about this prescription", "doctor prescription"],
  ["Sleep better with our testosterone protocol", "wellness plus testosterone"],
  ["GLP-1", "GLP-1 alone"],
  ["Take 0.25 mg weekly under a clinician's care", "numeric dose"],
  ["hormone replacement", "HRT phrase"],
  ["erectile dysfunction treatment", "erectile"],
  ["We treat diabetes", "diabetes"],
  ["See a physician for your diagnosis", "physician diagnosis"],
  ["Ozempic and Wegovy", "brand names"],
  ["#trt #hormones", "hashtags"],
  [{ caption: "Morning walk club", mediaAlt: "patient injecting semaglutide", hashtags: "#wellness" }, "alt text"],
  ["<p>Hidden <b>tirzepatide</b> offer</p>", "html"],
];

const clearCases = [
  ["5 tips for better sleep and a morning walk", "sleep and walk"],
  ["Nutrition habits: more vegetables, consistent meals", "nutrition habits"],
  ["Industry news: local gyms expand class schedules", "gym industry news"],
  ["How to build a morning routine with exercise", "morning routine"],
  ["Join our community wellness newsletter", "wellness newsletter"],
  ["Drink more water and stretch after your workout", "water and stretch"],
  ["Education spotlight: how to edit your weekly plan", "education / edit"],
  ["Start the day with a walk", "start does not match TRT"],
  ["Ted's garage opens early", "name Ted"],
  ["Portrait of the morning gym class", "portrait"],
  ["Simple weight-loss habits: walk after dinner", "lifestyle weight-loss without a drug"],
  ["", "empty caption"],
];

for (const [input, name] of medicalCases) medical(input, name);
for (const [input, name] of clearCases) clear(input, name);

for (const word of WELLNESS_TERMS) {
  clear(word, `wellness term "${word}" alone`);
}

const missing = classifySocialContent(undefined);
check("missing input fails closed", missing.medical_flag === true && missing.medical_reasons.includes("classification_missing"));

const boom = {};
Object.defineProperty(boom, "caption", { get() { throw new Error("boom"); } });
const crashed = classifySocialContent(boom);
check("throw fails closed", crashed.medical_flag === true && crashed.medical_reasons.includes("classification_error"));

const clean = classifySocialContent("A morning walk and more vegetables");
const flagged = classifySocialContent("testosterone therapy");
const llmAdds = mergeLlmSignal(clean, { medical: true, reasons: ["implied diagnosis"] });
check("LLM can add a flag", llmAdds.medical_flag === true && llmAdds.medical_reasons.includes("llm"));
const llmCannotClear = mergeLlmSignal(flagged, { medical: false, reasons: [] });
check("LLM cannot clear a flag", llmCannotClear.medical_flag === true && llmCannotClear.medical_reasons.includes("testosterone"));
const llmDown = mergeLlmSignal(clean, { error: true, medical: true, reasons: ["should be ignored"] });
check("LLM error does not clear or invent a flag", llmDown.medical_flag === false);

const hashA = contentFingerprint("Sleep better with a morning walk");
const hashB = contentFingerprint("Sleep better with testosterone");
check("content change changes the hash", hashA !== hashB);
check("classifier version is set", clean.classifier_version === CLASSIFIER_VERSION);

const medicalResult = classifySocialContent("semaglutide dosing");
const humanOk = { approver_user_id: "user_1", content_hash: medicalResult.content_hash, method: "in_app_confirm" };
check("unapproved medical is blocked", publishDecision({ classification: medicalResult, approval: null, contentHash: medicalResult.content_hash }).ok === false);
check("in-app confirm with the same hash can publish", publishDecision({
  classification: medicalResult,
  approval: humanOk,
  contentHash: medicalResult.content_hash,
}).ok === true);
check("a score of 8.5 is not human approval", publishDecision({
  classification: medicalResult,
  approval: { approver_user_id: "user_1", content_hash: medicalResult.content_hash, review_score: 8.5, method: "ai_score" },
  contentHash: medicalResult.content_hash,
}).ok === false);
check("a score sitting next to a real confirm does not replace the confirm", publishDecision({
  classification: medicalResult,
  approval: { ...humanOk, review_score: 9.9 },
  contentHash: medicalResult.content_hash,
}).via === "human_approval");
check("approval for a different hash is blocked", publishDecision({
  classification: medicalResult,
  approval: { ...humanOk, content_hash: "stale" },
  contentHash: medicalResult.content_hash,
}).ok === false);
check("missing classification is blocked", publishDecision({ classification: null, approval: null, contentHash: "abc" }).ok === false);
check("non-medical publishes with no approval", publishDecision({
  classification: clean,
  approval: null,
  contentHash: clean.content_hash,
}).via === "auto");

const cleared = { channel: "social", medical: false, classifier_version: CLASSIFIER_VERSION };
const level3 = { autonomy_level: 3, task_autonomy: {} };
check("level 3 does not auto medical social", allowsAuto(level3, "social", { channel: "social", medical: true, classifier_version: CLASSIFIER_VERSION }) === false);
check("level 3 social with no classification fails closed", allowsAuto(level3, "social") === false);
check("explicit social auto still blocks medical", allowsAuto({ autonomy_level: 1, task_autonomy: { social: "auto" } }, "social", { medical_flag: true }) === false);
check("level 3 can auto a cleared social draft", allowsAuto(level3, "social", cleared) === true);
check("a score of 8.5 does not unlock autonomy", allowsAuto(level3, "social", { review_score: 8.5 }) === false);
check("level 3 emails are unchanged when no medical context is passed", allowsAuto(level3, "emails") === true);
check("level 3 emails stop when the content is medical", allowsAuto(level3, "emails", { medical: true }) === false);
check("medical block helper", medicalBlocksAutonomy("social", { medical: false }) === true);
check("cleared social is not blocked", medicalBlocksAutonomy("social", cleared) === false);

const human = { id: "user_1", email: "a@example.com", role: "user" };
const uiHeaders = { "x-commune-ui-confirm": "1", "user-agent": "Mozilla/5.0" };
check("in-app human can start a confirm", classifyCaller({ headers: uiHeaders, user: human, body: {} }).ok === true);
check("missing UI header is rejected", classifyCaller({ headers: { "user-agent": "Mozilla/5.0" }, user: human, body: {} }).reason === "missing_ui_confirm_header");
check("MCP header is rejected", classifyCaller({ headers: { ...uiHeaders, "x-base44-mcp": "1" }, user: human, body: {} }).kind === "mcp");
check("service role with no user is rejected", classifyCaller({ headers: uiHeaders, user: null, body: {} }).kind === "service");
check("agent body is rejected", classifyCaller({ headers: uiHeaders, user: human, body: { caller: "agent" } }).ok === false);
check("score in the approve body is rejected", classifyCaller({ headers: uiHeaders, user: human, body: { review_score: 8.5 } }).reason === "review_score_is_not_approval");

const nonceRow = { nonce: "n1", user_id: "user_1", draft_id: "d1", content_hash: "abc", ui_session: "session-1234567890", expires_at: new Date(Date.now() + 60000).toISOString() };
check("confirm nonce matches the UI session", confirmStillValid(nonceRow, { userId: "user_1", draftId: "d1", contentHash: "abc", uiSession: "session-1234567890" }) === true);
check("used or mismatched nonce is refused", confirmStillValid({ ...nonceRow, used_at: new Date().toISOString() }, { userId: "user_1", draftId: "d1", contentHash: "abc", uiSession: "session-1234567890" }) === false);

if (failed) {
  console.error(`\n${failed} failed`);
  process.exit(1);
}
console.log("\nAll classifier checks passed.");
