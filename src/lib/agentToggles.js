import { useState, useEffect } from "react";

// Per-agent AI toggles (Save chats, Learn from chats, Auto-route) persisted in
// localStorage and shared between the agent panel (left side of the Hub) and
// the chat tab, so toggling in one place updates the other live.

const KEY = "ai_agent_toggles_v1";
const DEFAULTS = { saveChat: true, learn: true, autoRoute: true, concise: true, videoBackdrop: false };

function readAll() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
function writeAll(obj) {
  localStorage.setItem(KEY, JSON.stringify(obj));
  window.dispatchEvent(new CustomEvent("agent-toggles-changed"));
}

export function getToggles(agentId) {
  if (!agentId) return { ...DEFAULTS };
  return { ...DEFAULTS, ...(readAll()[agentId] || {}) };
}

export function setToggle(agentId, key, value) {
  if (!agentId) return;
  const all = readAll();
  const cur = { ...DEFAULTS, ...(all[agentId] || {}) };
  cur[key] = value;
  all[agentId] = cur;
  writeAll(all);
}

export function useAgentToggles(agentId) {
  const [toggles, setToggles] = useState(() => getToggles(agentId));
  useEffect(() => {
    setToggles(getToggles(agentId));
    const h = () => setToggles(getToggles(agentId));
    window.addEventListener("agent-toggles-changed", h);
    return () => window.removeEventListener("agent-toggles-changed", h);
  }, [agentId]);
  const update = (key, value) => setToggle(agentId, key, value);
  return [toggles, update];
}