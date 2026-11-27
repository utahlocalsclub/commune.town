import { base44 } from "@/api/base44Client";

// Voice archive saver — appends finalized exchanges to this session's private
// VoiceTranscript record. Creates the record once per voice session, then
// appends in chunks (crash safety: at most the last chunk is lost).
export async function saveVoiceTranscript({ recordId, agent, entries, sessionId }) {
  const mapped = (entries || [])
    .filter(e => e && e.content && String(e.content).trim())
    .map(e => ({
      role: e.role === "user" ? "user" : "assistant",
      text: String(e.content).slice(0, 2000),
      agent: e.agentName || agent?.name || "AI",
      ts: new Date().toISOString(),
    }));
  if (!mapped.length) return recordId || null;

  if (recordId) {
    const rec = await base44.entities.VoiceTranscript.get(recordId);
    const transcript = [...(rec?.transcript || []), ...mapped].slice(-5000);
    await base44.entities.VoiceTranscript.update(recordId, {
      transcript,
      message_count: transcript.length,
      ended_at: new Date().toISOString(),
    });
    return recordId;
  }

  const rec = await base44.entities.VoiceTranscript.create({
    session_id: sessionId || null,
    agent_id: agent?.id || null,
    agent_name: agent?.name || "AI",
    channel: "voice",
    started_at: new Date().toISOString(),
    ended_at: new Date().toISOString(),
    message_count: mapped.length,
    transcript: mapped,
  });
  return rec?.id || null;
}