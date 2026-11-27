import { useEffect, useRef, useState } from "react";
import { getHelpFor } from "@/lib/helpTopics";
import { useTutorialMode } from "@/lib/tutorialMode";

const TARGETS = "[data-help],button,a,[role='tab'],[role='switch'],[title]";

// Site-wide hover help: a short explanation of whatever you point at;
// tutorial mode shows the longer, detailed version.
export default function HoverHelp() {
  const tutorial = useTutorialMode();
  const [tip, setTip] = useState(null);
  const timer = useRef(null);
  const current = useRef(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover)").matches) return;
    const restore = (el) => { if (el?.dataset.tipTitle) { el.setAttribute("title", el.dataset.tipTitle); delete el.dataset.tipTitle; } };
    const over = (e) => {
      const el = e.target.closest?.(TARGETS);
      if (el === current.current) return;
      restore(current.current);
      clearTimeout(timer.current);
      setTip(null);
      current.current = el;
      if (!el || el.closest("[data-no-help]")) return;
      // Hide the browser's own tooltip so the two don't stack.
      const t = el.getAttribute("title");
      if (t) { el.dataset.tipTitle = t; el.removeAttribute("title"); }
      timer.current = setTimeout(() => {
        const help = getHelpFor(el);
        if (!help) return;
        const r = el.getBoundingClientRect();
        setTip({ help, x: Math.min(Math.max(8, r.left), window.innerWidth - 300), y: r.bottom + 8 > window.innerHeight - 120 ? r.top - 8 : r.bottom + 8, above: r.bottom + 8 > window.innerHeight - 120 });
      }, 550);
    };
    const leave = () => { restore(current.current); current.current = null; clearTimeout(timer.current); setTip(null); };
    document.addEventListener("mouseover", over);
    document.addEventListener("mousedown", leave);
    window.addEventListener("scroll", leave, true);
    return () => { document.removeEventListener("mouseover", over); document.removeEventListener("mousedown", leave); window.removeEventListener("scroll", leave, true); clearTimeout(timer.current); };
  }, []);

  if (!tip) return null;
  const { help } = tip;
  const body = tutorial ? (help.long || help.short) : help.short;
  return (
    <div data-no-help className="fixed z-[200] pointer-events-none max-w-[290px] bg-popover text-popover-foreground border border-border shadow-xl rounded-lg px-3 py-2"
      style={{ left: tip.x, top: tip.y, transform: tip.above ? "translateY(-100%)" : "none" }}>
      {help.title && <p className="text-xs font-semibold mb-0.5">{help.title}</p>}
      <p className="text-xs text-muted-foreground leading-snug">{body}</p>
      {tutorial && help.where && <p className="text-[10px] text-primary mt-1">Setting: {help.where}</p>}
    </div>
  );
}