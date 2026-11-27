import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Server-side LLM access for the app's AI features. Requires a signed-in
// user, validates and whitelists every parameter, and runs the integration
// as service role so integration credits can only be spent through this
// checked endpoint — never directly from the browser.

const ALLOWED_MODELS = [
  'automatic', 'gemini_3_flash', 'gemini_3_1_pro', 'gemini_3_8_flash',
  'gpt_5_mini', 'gpt_5_4', 'gpt_5_6_sol', 'gpt_5_6_luna', 'gpt_5_6_astra',
  'claude_sonnet_4_6', 'claude_opus_4_6', 'claude_opus_4_7', 'claude_opus_4_8',
  'claude_opus_5', 'claude-sonnet-5', 'claude_fable_5_1', 'Base 1_2',
];

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const prompt = typeof body.prompt === 'string' ? body.prompt : '';
    if (!prompt.trim() || prompt.length > 400000) {
      return Response.json({ error: 'A prompt is required (max 400,000 characters).' }, { status: 400 });
    }

    const params = { prompt };

    if (body.model && ALLOWED_MODELS.includes(body.model)) params.model = body.model;
    if (body.add_context_from_internet === true) params.add_context_from_internet = true;

    if (Array.isArray(body.file_urls)) {
      const urls = body.file_urls
        .filter(u => typeof u === 'string' && u.length > 0 && u.length < 2048)
        .slice(0, 10);
      if (urls.length) params.file_urls = urls;
    }

    if (body.response_json_schema && typeof body.response_json_schema === 'object') {
      if (JSON.stringify(body.response_json_schema).length > 64000) {
        return Response.json({ error: 'Response schema is too large.' }, { status: 400 });
      }
      params.response_json_schema = body.response_json_schema;
    }

    const result = await base44.asServiceRole.integrations.Core.InvokeLLM(params);
    return Response.json({ result: result ?? '' });
  } catch (error) {
    console.error('aiAssist error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}