import { Sparkles, FileText, Mail, FileSearch, UserPlus, ClipboardList, Wand2, Workflow as WorkflowIcon } from "lucide-react";

/**
 * QuickActions — a compact row of one-tap actions for the active agent
 * (designed for Naomi but works for any). Each chip either opens a focused
 * flow (Compile My Notes) or drops a ready-to-send prompt into the chat.
 */
export default function QuickActions({ onCompile, onExplainDoc, onPrompt, onBuildWorkflow, agentName }) {
  const name = agentName || "the AI";
  const actions = [
    { icon: Wand2, label: "Compile my notes", color: "text-purple-600 bg-purple-50 dark:bg-purple-950/20", onClick: onCompile },
    { icon: FileSearch, label: "Explain a document", color: "text-blue-600 bg-blue-50 dark:bg-blue-950/20", onClick: onExplainDoc },
    { icon: WorkflowIcon, label: "Build a workflow", color: "text-pink-600 bg-pink-50 dark:bg-pink-950/20", onClick: onBuildWorkflow },
    { icon: Mail, label: "Draft an email", color: "text-cyan-600 bg-cyan-50 dark:bg-cyan-950/20", onClick: () => onPrompt(`Help me draft an email. Ask me who it's to and what it's about, then write a polished draft.`) },
    { icon: ClipboardList, label: "Summarize this page", color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20", onClick: () => onPrompt(`Summarize the page I'm currently on (${typeof window !== "undefined" ? window.location.pathname : "/"}) and give me 3 tips for using it better.`) },
    { icon: UserPlus, label: "Add a contact", color: "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/20", onClick: () => onPrompt(`Help me add a new contact. Ask me for the name and any details (company, phone, email) one quick question at a time, then create the contact.`) },
    { icon: FileText, label: "Make a to-do", color: "text-amber-600 bg-amber-50 dark:bg-amber-950/20", onClick: () => onPrompt(`Help me make a to-do. Ask what it is and when it's due, then create the task.`) },
  ];

  return (
    <div className="px-2 py-1.5 border-b border-border overflow-x-auto flex-shrink-0">
      <div className="flex items-center gap-1.5">
        <Sparkles className="w-3 h-3 text-primary flex-shrink-0" />
        {actions.map(a => (
          <button key={a.label} onClick={a.onClick} className={`flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium whitespace-nowrap flex-shrink-0 ${a.color} hover:opacity-80`} title={a.label}>
            <a.icon className="w-3 h-3" /> {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}