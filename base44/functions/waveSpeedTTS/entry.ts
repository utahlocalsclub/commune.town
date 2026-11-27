import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { secrets } from 'base44:runtime';

// WaveSpeed text-to-speech with a CLONED voice (from wavespeed.ai).
// Clone once with Minimax Voice Clone on wavespeed.ai, then pass that voice ID
// here — replies come back spoken in the cloned voice.
const WAVE_BASE = 'https://api.wavespeed.ai/api/v3';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const text = String(body?.text || '').trim();
    const voiceId = String(body?.voice_id || '').trim();
    const model = String(body?.model || 'minimax/speech-2.6-turbo');
    if (!text || !voiceId) return Response.json({ error: 'text and voice_id are required' }, { status: 400 });

    const apiKey = secrets.get('WAVE_SPEED_API_KEY');
    if (!apiKey) return Response.json({ error: 'WAVE_SPEED_API_KEY secret is not set' }, { status: 500 });

    // 1) Submit the prediction.
    const submitRes = await fetch(`${WAVE_BASE}/${model}`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text.slice(0, 10000),
        voice_id: voiceId,
        speed: 1, volume: 1, pitch: 0,
        emotion: 'neutral',
        english_normalization: true,
        format: 'mp3', sample_rate: 32000, bitrate: 128000, channel: '1',
        language_boost: 'English',
      }),
    });
    const submitData = await submitRes.json().catch(() => ({}));
    const task = submitData?.data || submitData;
    const predictionId = task?.id;
    if (!submitRes.ok || !predictionId) {
      console.error('WaveSpeed submit failed', submitRes.status, JSON.stringify(submitData));
      return Response.json({ error: task?.error || submitData?.message || `WaveSpeed submit failed (${submitRes.status})` }, { status: 502 });
    }

    // 2) Poll until the audio is ready.
    for (let i = 0; i < 50; i++) {
      await new Promise(r => setTimeout(r, i === 0 ? 400 : 700));
      const pollRes = await fetch(`${WAVE_BASE}/predictions/${predictionId}/result`, {
        headers: { 'Authorization': `Bearer ${apiKey}` },
      });
      const pollData = await pollRes.json().catch(() => ({}));
      const result = pollData?.data || pollData;
      const status = result?.status;
      if (status === 'completed') {
        const outputs = result?.outputs;
        const url = outputs?.url || outputs?.audio_url
          || (typeof outputs === 'string' ? outputs : null)
          || (Array.isArray(outputs) ? (outputs[0]?.url || outputs[0]) : null);
        if (!url) {
          console.error('WaveSpeed completed without audio URL', JSON.stringify(result));
          return Response.json({ error: 'WaveSpeed completed but returned no audio URL' }, { status: 502 });
        }
        return Response.json({ url });
      }
      if (['failed', 'cancelled', 'timeout', 'deleted'].includes(status)) {
        console.error('WaveSpeed prediction failed', JSON.stringify(result));
        return Response.json({ error: result?.error || `WaveSpeed prediction ${status}` }, { status: 502 });
      }
    }
    return Response.json({ error: 'WaveSpeed prediction timed out' }, { status: 504 });
  } catch (error) {
    console.error('waveSpeedTTS error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}