import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Server-side AI video generation — the most expensive integration (5 credits
// per second), so the prompt and every option are validated server-side.

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const prompt = typeof body.prompt === 'string' ? body.prompt : '';
    if (!prompt.trim() || prompt.length > 8000) {
      return Response.json({ error: 'A prompt is required (max 8,000 characters).' }, { status: 400 });
    }

    const params = { prompt };
    if (body.aspect_ratio === '9:16') params.aspect_ratio = '9:16';
    if ([4, 6, 8].includes(body.duration)) params.duration = body.duration;
    if (body.generate_audio === true) params.generate_audio = true;

    const result = await base44.asServiceRole.integrations.Core.GenerateVideo(params);
    return Response.json({ url: result?.url || null });
  } catch (error) {
    console.error('aiVideo error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}