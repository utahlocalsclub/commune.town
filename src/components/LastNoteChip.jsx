import { GripVertical, StickyNote } from "lucide-react";

// getLastNote — pull the most recent note a user typed for a contact.
// Prefers the latest activity_log entry's note, falls back to the last line
// of the contact's notes field.
export function getLastNote(contact) {
  if (!contact) return "";
  const log = (contact.activity_log || []).filter(e => e && e.note && !e.removed);
  if (log.length) return log[log.length - 1].note;
  if (contact.notes) {
    const lines = contact.notes.split("\n").map(l => l.trim()).filter(Boolean);
    return lines[lines.length - 1] || contact.notes;
  }
  return "";
}

// LastNoteChip — a small draggable chip showing the latest note. Drag it into
// the notes textarea of a task/meeting to drop the text, or click to append.
// onInsert(note) is the click fallback; the drop is handled by the textarea.
export default function LastNoteChip({ contact, onInsert, className = "" }) {
  const note = getLastNote(contact);
  if (!note) return null;
  const preview = note.length > 44 ? note.slice(0, 44) + "…" : note;
  return (
    <div
      draggable
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", note); e.dataTransfer.effectAllowed = "copy"; }}
      onClick={() => onInsert?.(note)}
      className={`inline-flex items-center gap-1.5 px-2 py-1 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900 rounded-lg text-xs cursor-grab hover:bg-amber-100 dark:hover:bg-amber-950/50 active:cursor-grabbing ${className}`}
      title="Drag into the notes field, or click to insert — pulls your latest note"
    >
      <GripVertical className="w-3 h-3 flex-shrink-0" />
      <StickyNote className="w-3 h-3 flex-shrink-0" />
      <span className="truncate max-w-48">Last note: {preview}</span>
    </div>
  );
}