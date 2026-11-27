import { base44 } from "@/api/base44Client";

/**
 * When a user replies to a contact by email (via the Communication Hub or a
 * resend), mark ALL of that contact's open email-related tasks as completed —
 * so already-answered follow-ups stop showing as overdue. Email chains that
 * spawn multiple tasks get cleaned up the moment the user replies once.
 */
export async function markContactTasksReplied(contactId) {
  if (!contactId) return { completed: 0 };
  try {
    const all = await base44.entities.TodoItem.filter({ contact_id: contactId });
    // Complete ALL open tasks for this contact that are email-related
    // (reply, review, meeting request tasks), not just due-today ones.
    const EMAIL_KEYWORDS = ["reply to email", "respond to meeting", "review important email", "review email", "reply to", "respond to"];
    const toComplete = (all || []).filter(t => {
      if (t.status === "completed") return false;
      const text = ((t.title || "") + " " + (t.description || "")).toLowerCase();
      return EMAIL_KEYWORDS.some(k => text.includes(k));
    });
    if (toComplete.length === 0) return { completed: 0 };
    await base44.entities.TodoItem.bulkUpdate(
      toComplete.map(t => ({ id: t.id, status: "completed" }))
    );
    return { completed: toComplete.length };
  } catch (e) {
    console.error("markContactTasksReplied error:", e);
    return { completed: 0, error: e?.message };
  }
}