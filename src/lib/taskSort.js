// Task ordering shared by every task list (My Daily Tasks → Tasks column and
// the Master To-Do List). Rules (per the user):
//   1. Undated tasks sit at the very top — no date means "do it now".
//   2. Otherwise soonest due date first: overdue and near dates (like early
//      October) rise to the top; far-future dates sink below the urgent ones.
//   3. Same date → importance: high, then medium, then low.
//   4. Completed / dismissed tasks always sink to the bottom.
const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

export function sortTasks(list) {
  return [...(list || [])].sort((a, b) => {
    const aDone = a.status === "completed" || a.status === "dismissed" ? 1 : 0;
    const bDone = b.status === "completed" || b.status === "dismissed" ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;
    if (!a.due_date && b.due_date) return -1; // no date → top of the list
    if (a.due_date && !b.due_date) return 1;
    if (a.due_date && b.due_date && a.due_date !== b.due_date) {
      return a.due_date < b.due_date ? -1 : 1; // soonest date first
    }
    return (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1); // then importance
  });
}