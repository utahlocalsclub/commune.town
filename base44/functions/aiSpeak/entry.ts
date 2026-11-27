import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Server-side text-to-speech. Text is capped at the integration's limit and
// the voice must be one of the platform's built-in voices.

const ALLOWED_VOICES = ['river', 'honey', 'sunny', 'storm', 'spark'];

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const text = typeof body.text === 'string' ? body.text : '';
    if (!text.trim() || text.length > 5000) {
      return Response.json({ error: 'Text is required (max 5,000 characters).' }, { status: 400 });
    }

    const params = { text };
    if (body.voice && ALLOWED_VOICES.includes(body.voice)) params.voice = body.voice;
    if (typeof body.language_code === 'string' && /^[a-z]{2}(-[A-Za-z0-9]{2,8})?$/.test(body.language_code)) {
      params.language_code = body.language_code;
    }

    const result = await base44.asServiceRole.integrations.Core.GenerateSpeech(params);
    return Response.json({ url: result?.url || null });
  } catch (error) {
    console.error('aiSpeak error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}