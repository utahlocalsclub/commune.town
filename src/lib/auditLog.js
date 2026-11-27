import { base44 } from "@/api/base44Client";

/**
 * Log an action to the audit trail.
 * @param {string} action - What happened (e.g. "contact_update", "call_made", "deal_won")
 * @param {string} entityType - The entity type (e.g. "Contact", "Opportunity")
 * @param {string} entityId - The entity ID
 * @param {string} entityName - Human-readable name
 * @param {string} details - What changed / what happened
 */
export async function logAction(action, entityType, entityId, entityName, details) {
  try {
    await base44.functions.invoke("teamManagement", {
      action: "log_action",
      log_action: action,
      entity_type: entityType,
      entity_id: entityId,
      entity_name: entityName,
      details
    });
  } catch (e) {
    // Silently fail — audit logging should never block the user's action
    console.error("Audit log failed:", e);
  }
}