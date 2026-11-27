import { base44 } from "@/api/base44Client";

// Best-effort, non-blocking logging of every AI interaction (chat message,
// generated image/video/speech, file extraction, auto-route) to the
// AIInteraction entity so it shows up in usage statistics for the user and
// (via RLS) in the admin panel across all users. Never throws / never blocks
// the chat flow.
export async function logAIInteraction({ agentId, agentName, type, content, mediaUrls = [], scope = "" }) {
  try {
    await base44.entities.AIInteraction.create({
      agent_id: agentId || "unknown",
      agent_name: agentName || "",
      interaction_type: type || "chat",
      content_summary: (content || "").slice(0, 300),
      media_urls: mediaUrls,
      scope,
    });
  } catch (e) {
    /* non-critical — never break chat */
  }
}