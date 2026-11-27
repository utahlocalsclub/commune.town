import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Server-side audio transcription (Whisper). The recording is uploaded
// client-side first and only its public URL is passed here.

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const audioUrl = typeof body.audio_url === 'string' ? body.audio_url : '';
    if (!audioUrl.trim() || audioUrl.length > 2048) {
      return Response.json({ error: 'audio_url is required.' }, { status: 400 });
    }

    const result = await base44.asServiceRole.integrations.Core.TranscribeAudio({ audio_url: audioUrl });
    const transcript = typeof result === 'string' ? result : (result?.text || '');
    return Response.json({ result: transcript });
  } catch (error) {
    console.error('aiTranscribe error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}