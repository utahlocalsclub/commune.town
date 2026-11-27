import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Signs a short-lived download link for a private app file. Private media
// has no public URL — this is the only way the app renders it, and it runs
// server-side so signing is authenticated and the expiry is bounded.

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const fileUri = typeof body.file_uri === 'string' ? body.file_uri : '';
    if (!fileUri.trim() || fileUri.length > 2048) {
      return Response.json({ error: 'file_uri is required.' }, { status: 400 });
    }

    let expiresIn = 86400;
    if (Number.isFinite(body.expires_in)) {
      expiresIn = Math.min(Math.max(Math.round(body.expires_in), 60), 604800);
    }

    const result = await base44.asServiceRole.integrations.Core.CreateFileSignedUrl({
      file_uri: fileUri,
      expires_in: expiresIn,
    });
    return Response.json({ signed_url: result?.signed_url || null });
  } catch (error) {
    console.error('mediaSignedUrl error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}