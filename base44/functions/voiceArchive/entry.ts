import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

// Voice conversation archive — every voice session is stored word-for-word in
// the user's PRIVATE VoiceTranscript records (owner-only RLS). This function
// makes that archive searchable:
//
//   action: "search"  { query, from?, to?, limit? }
//     Finds sessions containing the keyword (optionally within a date range)
//     and returns the matching lines with surrounding context.
//
//   action: "compile" { query?, question?, from?, to? }
//     Gathers the matched excerpts across many sessions and has the LLM
//     synthesize an answer — patterns, history, decisions — not just raw
//     transcript lines.
const COMPILE_SCHEMA = {
  type: 'object',
  properties: {
    answer: { type: 'string' },
    key_points: { type: 'array', items: { type: 'string' } },
    sources: { type: 'array', items: { type: 'string' } },
  },
};

export default async function voiceArchive(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'search';
    const query = String(body.query || '').trim();
    const limit = Math.min(Number(body.limit) || 20, 50);

    const q = {};
    if (query) {
      const safe = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      q['transcript.text'] = { $regex: safe, $options: 'i' };
    }
    if (body.from || body.to) {
      q.started_at = {};
      if (body.from) q.started_at.$gte = new Date(body.from).toISOString();
      if (body.to) q.started_at.$lte = new Date(body.to).toISOString();
    }

    const res = await base44.entities.VoiceTranscript.filter(q, '-started_at', limit).catch(() => []);
    const sessions = (Array.isArray(res) ? res : (res?.items || []));

    // Pull the matched line + one line of context from each session.
    const excerpts = [];
    const results = [];
    for (const s of sessions) {
      const t = s.transcript || [];
      const lower = query.toLowerCase();
      const matches = [];
      for (let i = 0; i < t.length; i++) {
        const text = String(t[i].text || '');
        if (!query || text.toLowerCase().includes(lower)) {
          matches.push(i);
          if (matches.length >= 10) break;
        }
      }
      if (!query) matches.push(...t.slice(0, 3).map((_, i) => i));
      const lines = matches.map(i => ({
        role: t[i].role,
        agent: t[i].agent || s.agent_name,
        text: String(t[i].text || '').slice(0, 500),
        ts: t[i].ts,
        context: t.slice(Math.max(0, i - 1), i + 2)
          .map(m => `${m.role === 'user' ? 'User' : (m.agent || s.agent_name || 'AI')}: ${String(m.text || '').slice(0, 300)}`),
      }));
      if (lines.length) {
        results.push({
          session_id: s.id,
          date: s.started_at,
          agent_name: s.agent_name,
          message_count: s.message_count,
          matches: lines,
        });
        for (const l of lines) {
          excerpts.push(`[${String(s.started_at || '').slice(0, 10)} · ${s.agent_name}] ${l.context.join(' | ')}`);
        }
      }
    }

    if (action === 'compile') {
      if (!excerpts.length) {
        return Response.json({
          success: true,
          answer: 'Nothing in the voice archive matches that request yet.',
          key_points: [], sources: [],
          sessionsChecked: sessions.length,
        });
      }
      const compiled = await base44.integrations.Core.InvokeLLM({
        prompt: `You are Naomi, the user's lead AI on Commune.town. The user asked about their own past voice conversations: "${body.question || query}"\n\nBelow are excerpts from their PRIVATE voice conversation archive (their own words and their AIs' replies). Synthesize a real answer: what was discussed, the history and patterns, decisions made, and anything that directly answers the question. Mention approximate dates for key moments. If the excerpts don't fully cover the question, say what you found and what isn't in the archive — never invent.\n\nEXCERPTS:\n${excerpts.join('\n---\n').slice(0, 90000)}\n\nReturn JSON: answer (spoken aloud — 2-5 warm sentences), key_points (up to 6 short bullets), sources (up to 6 short "date · agent — topic" strings).`,
        response_json_schema: COMPILE_SCHEMA,
      });
      return Response.json({
        success: true,
        compiled: compiled && typeof compiled === 'object' ? compiled : { answer: String(compiled || '') },
        sessionsChecked: sessions.length,
      });
    }

    return Response.json({
      success: true,
      query,
      sessions: results.length,
      results,
    });
  } catch (error) {
    console.error('voiceArchive error:', error);
    return Response.json({ error: error.message || 'Archive search failed' }, { status: 500 });
  }
}