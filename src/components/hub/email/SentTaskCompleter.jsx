import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { ListTodo, CheckCircle2, Loader2 } from "lucide-react";

/**
 * Shown inside the Communication Hub's Sent folder. For a sent email, finds the
 * recipient contact and lists their open tasks that were created at or before
 * the email was sent — so the user can complete the task the email answered,
 * right from the sent email they're viewing.
 */
export default function SentTaskCompleter({ toEmail, messageDate }) {
  const [tasks, setTasks] = useState(null);
  const [done, setDone] = useState({});

  useEffect(() => {
    let active = true;
    setTasks(null);
    (async () => {
      if (!toEmail) { setTasks([]); return; }
      try {
        const contacts = await base44.entities.Contact.list("-updated_date", 500).catch(() => []);
        const email = toEmail.toLowerCase();
        const contact = (contacts || []).find(
          c => (c.email && c.email.toLowerCase() === email) || (c.email_secondary && c.email_secondary.toLowerCase() === email)
        );
        if (!contact) { setTasks([]); return; }
        const todos = await base44.entities.TodoItem.filter({ contact_id: contact.id }).catch(() => []);
        const msgTime = messageDate ? new Date(messageDate).getTime() : Date.now();
        const open = (todos || []).filter(
          t => t.status !== "completed" && new Date(t.created_date || t.due_date || 0).getTime() <= msgTime
        );
        if (active) setTasks(open);
      } catch (e) {
        if (active) setTasks([]);
      }
    })();
    return () => { active = false; };
  }, [toEmail, messageDate]);

  const complete = async (t) => {
    try {
      await base44.entities.TodoItem.update(t.id, { status: "completed" });
      setDone(d => ({ ...d, [t.id]: true }));
    } catch (e) { /* non-critical */ }
  };

  if (tasks === null) return <div className="p-3 text-xs text-muted-foreground flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Checking for open tasks…</div>;
  if (!tasks.length) return null;
  return (
    <div className="m-3 p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-900">
      <p className="text-xs font-semibold text-purple-700 dark:text-purple-400 mb-2 flex items-center gap-1"><ListTodo className="w-3.5 h-3.5" /> Open tasks for this contact (created before this email)</p>
      <div className="space-y-1.5">
        {tasks.map(t => (
          <div key={t.id} className="flex items-center justify-between gap-2 bg-card rounded-lg p-2 border border-border">
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{t.title}</p>
              {t.due_date && <p className="text-[10px] text-muted-foreground">Due {new Date(t.due_date).toLocaleString()}</p>}
            </div>
            <button onClick={() => complete(t)} disabled={done[t.id]} className="text-[11px] px-2 py-1 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 flex items-center gap-1 flex-shrink-0">
              <CheckCircle2 className="w-3 h-3" /> {done[t.id] ? "Completed" : "Complete task"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}