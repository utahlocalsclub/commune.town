import { Zap, Wand2, X } from "lucide-react";

/**
 * Modal shown when the user clicks "Create workflow".
 * Lets them pick Easy Mode (guided wizard) or Advanced Wizard (full canvas).
 */
export default function CreateWorkflowChooser({ onEasy, onAdvanced, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl border border-border shadow-xl max-w-lg w-full p-6 relative" onClick={e => e.stopPropagation()}>
        <button onClick={onClose} className="absolute top-3 right-3 p-1.5 text-muted-foreground hover:text-foreground hover:bg-muted rounded-lg"><X className="w-4 h-4" /></button>
        <h2 className="text-lg font-bold">Create a workflow</h2>
        <p className="text-sm text-muted-foreground mt-1">Pick how you'd like to build it. You can switch to Advanced anytime.</p>
        <div className="grid sm:grid-cols-2 gap-3 mt-5">
          <button onClick={onEasy} className="text-left bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-4 hover:border-emerald-400 transition-colors">
            <div className="w-9 h-9 rounded-lg bg-emerald-500 text-white flex items-center justify-center mb-2"><Zap className="w-4 h-4" /></div>
            <p className="font-semibold text-sm">Easy Mode</p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">Step-by-step wizard in plain language. Best for simple sequences like "send an email, wait a day, send another."</p>
          </button>
          <button onClick={onAdvanced} className="text-left bg-primary/5 border border-primary/20 rounded-xl p-4 hover:border-primary/40 transition-colors">
            <div className="w-9 h-9 rounded-lg bg-primary text-white flex items-center justify-center mb-2"><Wand2 className="w-4 h-4" /></div>
            <p className="font-semibold text-sm">Advanced Wizard</p>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">Full drag-and-drop canvas with triggers, branching, and all step types. Best for complex, multi-path automations.</p>
          </button>
        </div>
      </div>
    </div>
  );
}