import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";

// Tutorial helper mode — one switch for the whole site. Mirrored to the user
// record (tutorial_mode) so it follows them across devices, and cached locally
// so every component can read it instantly.
const KEY = "tutorial_mode";
const DISMISSED_KEY = "tutorial_dismissed_help";
const SEEN_KEY = "tutorial_seen_clicks";
const EVT = "tutorial-mode-change";

const readSet = (k) => { try { return new Set(JSON.parse(localStorage.getItem(k)) || []); } catch { return new Set(); } };
const writeSet = (k, s) => localStorage.setItem(k, JSON.stringify([...s]));

export const isTutorialOn = () => localStorage.getItem(KEY) === "1";

// Sync the local cache from the user record once it loads.
export function initTutorialMode(user) {
  if (!user) return;
  const on = !!user.tutorial_mode;
  if (on !== isTutorialOn()) {
    localStorage.setItem(KEY, on ? "1" : "0");
    window.dispatchEvent(new CustomEvent(EVT));
  }
}

export async function setTutorialMode(on) {
  localStorage.setItem(KEY, on ? "1" : "0");
  window.dispatchEvent(new CustomEvent(EVT));
  await base44.auth.updateMe({ tutorial_mode: !!on }).catch(() => {});
}

export function useTutorialMode() {
  const [on, setOn] = useState(isTutorialOn);
  useEffect(() => {
    const h = () => setOn(isTutorialOn());
    window.addEventListener(EVT, h);
    return () => window.removeEventListener(EVT, h);
  }, []);
  return on;
}

// "Don't show this again" for a specific help box.
export const isHelpDismissed = (id) => readSet(DISMISSED_KEY).has(id);
export const dismissHelp = (id) => { const s = readSet(DISMISSED_KEY); s.add(id); writeSet(DISMISSED_KEY, s); };

// First-click helper: each button/toggle explains itself once.
export const hasSeenClick = (id) => readSet(SEEN_KEY).has(id);
export const markClickSeen = (id) => { const s = readSet(SEEN_KEY); s.add(id); writeSet(SEEN_KEY, s); };

// Something automatic just happened — explain it (tutorial mode only).
// detail: { id, title, what, why, where, wherePath, trigger }
export function explainAction(detail) {
  if (!isTutorialOn() || !detail?.id || isHelpDismissed(detail.id)) return;
  window.dispatchEvent(new CustomEvent("tutorial-explain", { detail }));
}