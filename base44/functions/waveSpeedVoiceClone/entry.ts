import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { secrets } from 'base44:runtime';

// Clone a voice with WaveSpeed's Minimax Voice Clone. Takes a short reference
// audio clip (5-20s) and returns a reusable voice ID + a preview clip.
// Called from AI Tools → Voice Studio.
const WAVE_BASE = 'https://api.wavespeed.ai/api/v3';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const audio = String(body?.audio || '').trim();
    const customVoiceId = String(body?.custom_voice_id || '').trim();
    const model = String(body?.model || 'speech-2.6-turbo');
    if (!audio || !customVoiceId) return Response.json({ error: 'audio (a URL) and custom_voice_id are required' }, { status: 400 });
    // WaveSpeed rule: min 8 chars, starts with a letter, letters + numbers.
    if (!/^[A-Za-z][A-Za-z0-9]{7,}$/.test(customVoiceId)) {
      return Response.json({ error: 'Voice ID must be at least 8 characters, start with a letter, and contain letters and numbers (e.g. NaomiVoice001).' }, { status: 400 });
    }

    const apiKey = secrets.get('WAVE_SPEED_API_KEY');
    if (!apiKey) return Response.json({ error: 'WAVE_SPEED_API_KEY secret is not set' }, { status: 500 });

    // 1) Submit the clone.
    const submitRes = await fetch(`${WAVE_BASE}/minimax/voice-clone`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        audio,
        custom_voice_id: customVoiceId,
        model,
        need_noise_reduction: !!body?.need_noise_reduction,
        need_volume_normalization: !!body?.need_volume_normalization,
        accuracy: Number(body?.accuracy) || 0.7,
        language_boost: body?.language_boost || 'English',
      }),
    });
    const submitData = await submitRes.json().catch(() => ({}));
    const task = submitData?.data || submitData;
    if (!submitRes.ok || !task?.id) {
      console.error('WaveSpeed clone submit failed', submitRes.status, JSON.stringify(submitData));
      return Response.json({ error: task?.error || submitData?.message || `WaveSpeed clone submit failed (${submitRes.status})` }, { status: 502 });
    }

    // 2) Poll until the clone + preview are ready (cloning takes longer than TTS).
    for (let i = 0; i < 60; i++) {
      await new Promise(r => setTimeout(r, i === 0 ? 500 : 1000));
      const pollRes = await fetch(`${WAVE_BASE}/predictions/${task.id}/result`, {
        headers: { 'Authorization': `Bearer ${apiKey}` },
      });
      const pollData = await pollRes.json().catch(() => ({}));
      const result = pollData?.data || pollData;
      const status = result?.status;
      if (status === 'completed') {
        const outputs = result?.outputs;
        const preview = outputs?.url || outputs?.audio_url
          || (typeof outputs === 'string' ? outputs : null)
          || (Array.isArray(outputs) ? (outputs[0]?.url || outputs[0]) : null);
        return Response.json({ voice_id: customVoiceId, preview_url: preview || null });
      }
      if (['failed', 'cancelled', 'timeout', 'deleted'].includes(status)) {
        console.error('WaveSpeed clone failed', JSON.stringify(result));
        return Response.json({ error: result?.error || `Voice clone ${status}` }, { status: 502 });
      }
    }
    return Response.json({ error: 'Voice clone timed out' }, { status: 504 });
  } catch (error) {
    console.error('waveSpeedVoiceClone error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}