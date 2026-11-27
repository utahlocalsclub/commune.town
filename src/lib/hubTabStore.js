// Shared store for the active Communication Hub tab + a "linked" flag that
// controls whether the floating phone and the side hub mirror each other.
// When linked (default), navigating to a tab in one surface is reflected in
// the other. When unlinked, each surface keeps its own independent tab.

const LAST_TAB_KEY = "hub_last_tab";
const LINKED_KEY = "hub_linked";
const VALID = ["chat", "tools", "messages", "team", "email", "text", "social"];

function readInitial() {
  try {
    const v = localStorage.getItem(LAST_TAB_KEY);
    return v && VALID.includes(v) ? v : "chat";
  } catch { return "chat"; }
}
function readLinked() {
  try { return localStorage.getItem(LINKED_KEY) !== "false"; } catch { return true; }
}

let current = readInitial();
let linked = readLinked();
const listeners = new Set();

function notify() { listeners.forEach(fn => { try { fn(); } catch {} }); }

export function getHubTab() { return current; }
export function getHubLinked() { return linked; }

export function setHubTab(tab) {
  if (!tab || tab === current) return;
  if (!VALID.includes(tab)) return;
  current = tab;
  try { localStorage.setItem(LAST_TAB_KEY, tab); } catch {}
  notify();
}

export function setHubLinked(b) {
  const v = !!b;
  if (v === linked) return;
  linked = v;
  try { localStorage.setItem(LINKED_KEY, String(v)); } catch {}
  notify();
}

// Subscribers are called with no args on any change (tab or linked). Read
// getHubTab()/getHubLinked() inside the handler.
export function subscribeHubTab(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}