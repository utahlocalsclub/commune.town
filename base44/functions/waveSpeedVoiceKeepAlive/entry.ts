import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { secrets } from 'base44:runtime';

// Weekly keep-alive for saved WaveSpeed voice clones. WaveSpeed deletes cloned
// voice IDs that go unused for 7 days — this generates a tiny (2-character)
// speech clip with every saved clone once a week, which marks each voice ID
// as used and resets the timer, so saved voices NEVER expire. Runs on the
// "Weekly Voice Keep-Alive" workflow schedule (and can be run manually).
const WAVE_BASE = 'https://api.wavespeed.ai/api/v3';

async function generateTiny(apiKey, voiceId) {
  const submitRes = await fetch(`${WAVE_BASE}/minimax/speech-2.6-turbo`, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: 'ok', voice_id: voiceId, format: 'mp3' }),
  });
  const submitData = await submitRes.json().catch(() => ({}));
  const task = submitData?.data || submitData;
  if (!submitRes.ok || !task?.id) throw new Error('submit failed');
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 800));
    const pollRes = await fetch(`${WAVE_BASE}/predictions/${task.id}/result`, {
      headers: { 'Authorization': `Bearer ${apiKey}` },
    });
    const pollData = await pollRes.json().catch(() => ({}));
    const result = pollData?.data || pollData;
    if (result?.status === 'completed') return true;
    if (['failed', 'cancelled', 'timeout', 'deleted'].includes(result?.status)) throw new Error(result?.error || 'generation failed');
  }
  throw new Error('poll timed out');
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const apiKey = secrets.get('WAVE_SPEED_API_KEY');
    if (!apiKey) return Response.json({ error: 'WAVE_SPEED_API_KEY secret is not set' }, { status: 500 });

    const clones = (await base44.asServiceRole.entities.VoiceClone.filter({ source: 'minimax_clone', active: true })) || [];
    const results = [];
    for (const c of clones) {
      try {
        await generateTiny(apiKey, c.voice_id);
        await base44.asServiceRole.entities.VoiceClone.update(c.id, { last_kept_alive: new Date().toISOString() });
        results.push({ voice_id: c.voice_id, name: c.name, ok: true });
      } catch (e) {
        console.error(`Keep-alive failed for ${c.voice_id}:`, e.message);
        results.push({ voice_id: c.voice_id, name: c.name, ok: false, error: e.message });
      }
    }
    return Response.json({ total: clones.length, kept: results.filter(r => r.ok).length, results });
  } catch (error) {
    console.error('waveSpeedVoiceKeepAlive error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}