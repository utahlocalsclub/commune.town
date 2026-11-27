// Shared autonomy gate — used by the nurture engine so the workflow engine
// obeys the automation OWNER's per-task Auto/Review settings (AI Tools →
// Autonomy). A task type set to "review" holds the message in the Today
// review queue even when the workflow itself is set to auto-send; "auto"
// never loosens a workflow the owner explicitly set to review.
//
// Medical social content is not part of that choice. allowsAuto (implemented
// in medicalApproval.js) returns false for it at every level, including
// level 3 and an explicit social "auto" override. Pass the classifier result
// as the third argument. Omitting it fails closed for task type "social".

export { allowsAuto } from './medicalApproval.js';

export async function getAutonomyProfileFor(base44, userId) {
  if (!userId) return null;
  const list = await base44.asServiceRole.entities.AutonomyProfile
    .filter({ created_by_id: userId }, '-updated_date', 1)
    .catch(() => []);
  return (Array.isArray(list) ? list : (list?.items || []))[0] || null;
}
