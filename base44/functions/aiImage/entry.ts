import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Server-side AI image generation.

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
    if (Array.isArray(body.existing_image_urls)) {
      const urls = body.existing_image_urls
        .filter(u => typeof u === 'string' && u.length > 0 && u.length < 2048)
        .slice(0, 4);
      if (urls.length) params.existing_image_urls = urls;
    }

    const result = await base44.asServiceRole.integrations.Core.GenerateImage(params);
    return Response.json({ url: result?.url || null });
  } catch (error) {
    console.error('aiImage error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}