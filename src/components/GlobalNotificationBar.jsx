import { useState } from "react";
import { Sparkles, Settings2, X } from "lucide-react";
import ScrollingNotifications from "./hub/ScrollingNotifications";

const SIZE_CLASS = { S: "text-[10px]", M: "text-xs", L: "text-sm" };

/**
 * Global scrolling notification bar pinned to the bottom of the app (inside
 * the main content column). Shows live events + due tasks, with a settings
 * popover for text size and hide. When hidden, a tiny restore chip remains.
 */
export default function GlobalNotificationBar() {
  const [settings, setSettings] = useState(() => {
    try { return JSON.parse(localStorage.getItem("global_notif_bar")) || {}; } catch { return {}; }
  });
  const [open, setOpen] = useState(false);
  const muted = !!settings.muted;
  const size = settings.size || "M";
  const save = (s) => {
    const next = { ...settings, ...s };
    setSettings(next);
    try { localStorage.setItem("global_notif_bar", JSON.stringify(next)); } catch {}
  };

  if (muted) {
    return (
      <button onClick={() => save({ muted: false })} className="fixed bottom-0 left-0 right-0 z-40 flex items-center gap-1.5 px-3 h-9 border-t border-border bg-muted/40 text-[10px] text-muted-foreground hover:text-primary transition-colors" title="Show notifications">
        <Sparkles className="w-3 h-3" /> Show notifications
      </button>
    );
  }

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 flex items-center gap-2 px-3 h-9 border-t border-border bg-muted/40">
      <Sparkles className="w-3.5 h-3.5 text-primary flex-shrink-0" />
      <div className="flex-1 min-w-0 overflow-hidden">
        <ScrollingNotifications sizeClass={SIZE_CLASS[size]} />
      </div>
      <button onClick={() => setOpen(o => !o)} className="text-muted-foreground hover:text-primary flex-shrink-0" title="Notification settings">
        <Settings2 className="w-3.5 h-3.5" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div className="absolute bottom-full right-2 mb-1 bg-card border border-border rounded-lg shadow-2xl p-2.5 z-30 w-44" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">Notifications</p>
              <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground"><X className="w-3 h-3" /></button>
            </div>
            <p className="text-[10px] text-muted-foreground mb-1">Text size</p>
            <div className="flex gap-1 mb-2">
              {["S", "M", "L"].map(s => (
                <button key={s} onClick={() => save({ size: s })} className={`flex-1 py-1 rounded text-[10px] font-bold ${size === s ? "bg-primary text-white" : "bg-background border border-border text-muted-foreground"}`}>{s}</button>
              ))}
            </div>
            <button onClick={() => save({ muted: true })} className="w-full py-1.5 rounded text-[10px] font-medium bg-destructive/10 text-destructive hover:bg-destructive/20">Hide notification bar</button>
          </div>
        </>
      )}
    </div>
  );
}