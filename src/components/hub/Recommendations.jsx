import { useState, useEffect } from "react";
import { Sparkles, HelpCircle } from "lucide-react";
import { pickRandomPrompts } from "@/lib/chatPrompts";

/**
 * Recommendations — a compact, NON-scrolling row of 3 random AI prompt
 * suggestions. Three are picked at random each time the chat mounts (and
 * reshuffled after ~25s of idle), clicking one fills the chat input (does not
 * auto-send) so the user can review/edit. The full list lives behind the ? help
 * button. Never wider than its parent (flex-wrap, no overflow-x).
 */
export default function Recommendations({ onFill, onOpenHelp, agentName }) {
  const [picks, setPicks] = useState(() => pickRandomPrompts(undefined, 3));

  useEffect(() => {
    // Reshuffle once on mount (already done in useState initializer, but keep
    // a light idle reshuffle so suggestions feel fresh after a pause).
    let timer;
    const schedule = () => {
      timer = setTimeout(() => { setPicks(pickRandomPrompts(undefined, 3)); schedule(); }, 25000);
    };
    schedule();
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="px-2.5 pt-2 pb-1.5 flex-shrink-0">
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground flex-shrink-0">
          <Sparkles className="w-3 h-3 text-primary" /> Try
        </span>
        {picks.map(p => (
          <button
            key={p.label}
            onClick={() => onFill && onFill(p.prompt)}
            className="flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-medium whitespace-nowrap flex-shrink-0 bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
            title={p.prompt}
          >
            {p.label}
          </button>
        ))}
        <button
          onClick={onOpenHelp}
          className="ml-auto inline-flex items-center justify-center w-5 h-5 rounded-full text-muted-foreground hover:text-primary hover:bg-muted transition-colors flex-shrink-0"
          title="What can the AI do? Click a prompt to fill the chat."
        >
          <HelpCircle className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}