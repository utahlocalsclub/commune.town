// Site-wide "do not contact" rules — shared by the automation trigger and
// the nurture engine so a flagged contact is never enrolled in (or continues
// in) any workflow, regardless of the automation's own settings.
export const DNC_TAGS = ["Not Interested", "Not a Good Fit"];

export function isDoNotContact(contact: any): boolean {
  if (!contact) return false;
  if (contact.do_not_call) return true;
  const phases = [contact.pipeline_phase, contact.deals_phase, contact.projects_phase, contact.events_phase]
    .map((p: any) => (p || "").toString().toLowerCase());
  if (phases.includes("lost")) return true;
  if (contact.call_list_status === "not_fit" || contact.call_list_status === "said_no") return true;
  const tags: string[] = contact.tags || [];
  return DNC_TAGS.some(t => tags.includes(t));
}

export function dncReason(contact: any): string {
  const tags: string[] = contact?.tags || [];
  if (contact?.do_not_call) return "Contact flagged Do Not Call";
  const phases = [contact?.pipeline_phase, contact?.deals_phase, contact?.projects_phase, contact?.events_phase]
    .map(p => (p || "").toString().toLowerCase());
  if (phases.includes("lost")) return "Contact moved to Lost phase";
  if (tags.includes("Not Interested")) return "Contact marked Not Interested";
  if (tags.includes("Not a Good Fit")) return "Contact marked Not a Good Fit";
  return "Contact is do-not-contact";
}