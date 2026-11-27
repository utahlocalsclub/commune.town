import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Server-side structured data extraction from an uploaded file. The file is
// uploaded client-side first (UploadPublicFile) and only its URL is passed
// here, with the JSON schema the caller wants extracted.

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const fileUrl = typeof body.file_url === 'string' ? body.file_url : '';
    const jsonSchema = body.json_schema;
    if (!fileUrl.trim() || fileUrl.length > 2048) {
      return Response.json({ error: 'file_url is required.' }, { status: 400 });
    }
    if (!jsonSchema || typeof jsonSchema !== 'object' || JSON.stringify(jsonSchema).length > 64000) {
      return Response.json({ error: 'A valid json_schema is required.' }, { status: 400 });
    }

    const result = await base44.asServiceRole.integrations.Core.ExtractDataFromUploadedFile({
      file_url: fileUrl,
      json_schema: jsonSchema,
    });

    // Mirror the integration's response shape: { status, details, output }
    return Response.json({
      status: result?.status || 'error',
      details: result?.details || null,
      output: result?.output ?? null,
    });
  } catch (error) {
    console.error('aiExtractData error:', error);
    return Response.json({ status: 'error', details: error.message, output: null }, { status: 500 });
  }
}