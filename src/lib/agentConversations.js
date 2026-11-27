import { base44 } from "@/api/base44Client";

// Shared conversation resolver for built-in agents (Naomi, Jarvis, etc.).
// Both the Communication Hub chat and the floating phone chat call this, so a
// user's conversation with a given agent is the SAME conversation everywhere —
// shared history, shared learning. The conversation id is cached per agent in
// localStorage so it survives reloads and is reused across components.
const KEY = (agentId) => `agent_conv_${agentId}`;

export async function getOrCreateAgentConversation(agentId, agentName) {
  if (!agentId) return null;
  const storageKey = KEY(agentId);
  let convId = null;
  try { convId = localStorage.getItem(storageKey); } catch {}
  if (convId) {
    try {
      const conv = await base44.agents.getConversation(convId);
      if (conv && conv.id) return conv;
    } catch { /* stale id — fall through to create */ }
  }
  try {
    const conv = await base44.agents.createConversation({ agent_name: agentId, metadata: { name: agentName || agentId } });
    try { localStorage.setItem(storageKey, conv.id); } catch {}
    return conv;
  } catch (e) {
    console.error("Failed to create agent conversation:", e);
    return null;
  }
}

export function forgetAgentConversation(agentId) {
  try { localStorage.removeItem(KEY(agentId)); } catch {}
}

// Leave a voicemail for an AI that's away — saved into its conversation thread
// (the same thread its chat reads), flagged as a voicemail so it's waiting for
// the AI (and its admin) when it's back.
export async function leaveAgentVoicemail(agent, text) {
  if (!agent?.id || !text?.trim()) return false;
  const msg = { role: "user", content: text.trim(), voicemail: true, timestamp: new Date().toISOString() };
  try {
    const list = await base44.entities.Conversation.filter({ agent_name: agent.id }, "-updated_date", 1);
    if (list?.[0] && !list[0].deleted_at) {
      await base44.entities.Conversation.update(list[0].id, { messages: [...(list[0].messages || []), msg] });
    } else {
      await base44.entities.Conversation.create({ agent_name: agent.id, title: `Voicemail for ${agent.name}`, messages: [msg] });
    }
    return true;
  } catch (e) {
    console.error("Voicemail save failed:", e);
    return false;
  }
}