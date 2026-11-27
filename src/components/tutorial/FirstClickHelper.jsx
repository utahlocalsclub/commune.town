import { useEffect, useState } from "react";
import { GraduationCap, X } from "lucide-react";
import { getHelpFor } from "@/lib/helpTopics";
import { useTutorialMode, hasSeenClick, markClickSeen, setTutorialMode } from "@/lib/tutorialMode";

const TARGETS = "[data-help],button,a,[role='tab'],[role='switch'],[title]";

// Tutorial mode: the first time you click any button, toggle, or tab, a
// helper card explains what it does. Each one explains itself only once.
export default function FirstClickHelper() {
  const tutorial = useTutorialMode();
  const [help, setHelp] = useState(null);

  useEffect(() => {
    if (!tutorial) { setHelp(null); return; }
    const click = (e) => {
      const el = e.target.closest?.(TARGETS);
      if (!el || el.closest("[data-no-help]")) return;
      const h = getHelpFor(el);
      if (!h?.long || hasSeenClick(h.key)) return;
      markClickSeen(h.key);
      setHelp(h);
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [tutorial]);

  if (!help) return null;
  return (
    <div data-no-help className="fixed bottom-4 left-4 z-[150] w-[320px] max-w-[calc(100vw-2rem)] bg-card border border-primary/40 shadow-2xl rounded-xl p-4">
      <div className="flex items-start gap-2">
        <GraduationCap className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{help.title}</p>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{help.long}</p>
          {help.where && <p className="text-[11px] text-primary mt-1.5">Setting: {help.where}</p>}
        </div>
        <button onClick={() => setHelp(null)} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
      </div>
      <div className="flex gap-2 mt-3">
        <button onClick={() => setHelp(null)} className="flex-1 px-3 py-1.5 bg-primary text-white rounded-lg text-xs font-medium">Got it</button>
        <button onClick={() => { setHelp(null); setTutorialMode(false); }} className="px-3 py-1.5 border border-border rounded-lg text-xs text-muted-foreground hover:bg-muted">Turn off tutorial mode</button>
      </div>
    </div>
  );
}