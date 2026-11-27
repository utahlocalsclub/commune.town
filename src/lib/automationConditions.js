// All available IF conditions and THEN actions for automation if/then steps.
// Used by the editor (dropdowns + reference panel) and by runAutomation (evaluator).

export const PIPELINE_PHASES = ["New", "Called", "Interested", "Meeting Set", "Proposal", "Negotiation", "Won", "Lost"];
export const PRIORITIES = ["low", "medium", "high", "decision_maker"];

export const IF_CONDITIONS = [
  { key: "pipeline_phase_equals", label: "Pipeline phase is", field: "pipeline_phase", op: "equals", valueType: "select", options: PIPELINE_PHASES, group: "Pipeline" },
  { key: "pipeline_phase_not_equals", label: "Pipeline phase is NOT", field: "pipeline_phase", op: "not_equals", valueType: "select", options: PIPELINE_PHASES, group: "Pipeline" },
  { key: "pipeline_stage_is", label: "Pipeline stage (board column) is", field: "deals_phase", op: "equals", valueType: "text", group: "Pipeline" },
  { key: "has_tag", label: "Has tag", field: "tags", op: "contains", valueType: "text", group: "Tags" },
  { key: "not_has_tag", label: "Does NOT have tag", field: "tags", op: "not_contains", valueType: "text", group: "Tags" },
  { key: "priority_equals", label: "Priority is", field: "priority", op: "equals", valueType: "select", options: PRIORITIES, group: "Contact" },
  { key: "source_equals", label: "Source is", field: "source", op: "equals", valueType: "text", group: "Contact" },
  { key: "city_equals", label: "City is", field: "city", op: "equals", valueType: "text", group: "Contact" },
  { key: "state_equals", label: "State is", field: "state", op: "equals", valueType: "text", group: "Contact" },
  { key: "company_equals", label: "Company is", field: "company", op: "equals", valueType: "text", group: "Contact" },
  { key: "industry_equals", label: "Industry is", field: "category", op: "equals", valueType: "text", group: "Contact" },
  { key: "has_email", label: "Has an email address", field: "email", op: "exists", valueType: "none", group: "Contact" },
  { key: "has_phone", label: "Has a phone number", field: "phone", op: "exists", valueType: "none", group: "Contact" },
  { key: "is_company", label: "Is a company (not a person)", field: "is_company", op: "truthy", valueType: "none", group: "Contact" },
  { key: "expected_value_gte", label: "Expected value is at least ($)", field: "expected_value", op: "gte_number", valueType: "number", group: "Deal" },
  { key: "no_activity_days", label: "No activity for at least (days)", field: "last_activity", op: "older_than_days", valueType: "number", group: "Activity" },
];

export const THEN_ACTIONS = [
  { key: "send_email", label: "Send email (template)", needsTemplate: true, group: "Action" },
  { key: "send_custom_email", label: "Send custom email (write below)", needsNone: true, group: "Action" },
  { key: "add_tag", label: "Add a tag", needsText: true, textLabel: "Tag to add", group: "Action" },
  { key: "wait", label: "Wait (hours)", needsNumber: true, numberLabel: "Hours", group: "Action" },
  { key: "create_task", label: "Create a task", needsText: true, textLabel: "Task title", group: "Action" },
  { key: "schedule_meeting", label: "Schedule a meeting", needsText: true, textLabel: "Meeting title", group: "Action" },
  { key: "ai_reply", label: "AI drafts a reply for approval", needsNone: true, group: "AI" },
  { key: "rank_lead", label: "AI ranks the lead", needsNone: true, group: "AI" },
  { key: "skip_rest", label: "Skip remaining steps", needsNone: true, group: "Flow" },
  { key: "stop_workflow", label: "Stop workflow + add to Today/Calendar", needsNone: true, group: "Flow" },
  { key: "internal_note", label: "Log an internal note", needsText: true, textLabel: "Note", group: "Flow" },
];

// Evaluate a single if/then condition against a contact record.
export function evaluateCondition(contact, step) {
  const def = IF_CONDITIONS.find(c => c.key === step.condition_type);
  if (!def) return true; // unknown condition — allow by default (safer to not block sends)
  const val = contact ? contact[def.field] : undefined;
  const target = (step.condition_value ?? "").toString().trim().toLowerCase();
  switch (def.op) {
    case "equals":
      return (val ?? "").toString().trim().toLowerCase() === target;
    case "not_equals":
      return (val ?? "").toString().trim().toLowerCase() !== target;
    case "contains":
      return Array.isArray(val) ? val.some(v => String(v).trim().toLowerCase() === target) : false;
    case "not_contains":
      return Array.isArray(val) ? !val.some(v => String(v).trim().toLowerCase() === target) : true;
    case "exists":
      return !!(val && String(val).trim());
    case "truthy":
      return !!val;
    case "gte_number":
      return Number(val || 0) >= Number(step.condition_value || 0);
    case "older_than_days": {
      if (!val) return true;
      const days = Number(step.condition_value || 0);
      return (Date.now() - new Date(val).getTime()) >= days * 86400000;
    }
    default:
      return true;
  }
}