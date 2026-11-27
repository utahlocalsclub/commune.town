import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Server-side email sending for signed-in app surfaces. The recipient must
// be a valid email address — this is not a general relay: no attachments,
// and the from-name is the only optional extra.

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const to = typeof body.to === 'string' ? body.to.trim() : '';
    const subject = typeof body.subject === 'string' ? body.subject : '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 254) {
      return Response.json({ error: 'A valid recipient email is required.' }, { status: 400 });
    }
    if (!subject.trim() || subject.length > 500) {
      return Response.json({ error: 'A subject is required (max 500 characters).' }, { status: 400 });
    }

    const params = { to, subject };
    for (const key of ['body', 'html', 'text']) {
      if (typeof body[key] === 'string' && body[key].length > 0 && body[key].length < 1000000) {
        params[key] = body[key];
      }
    }
    if (typeof body.from_name === 'string' && body.from_name.trim() && body.from_name.length < 100) {
      params.from_name = body.from_name.trim();
    }

    const result = await base44.asServiceRole.integrations.Core.SendEmail(params);
    return Response.json({ ok: true, result: result ?? null });
  } catch (error) {
    console.error('sendAppEmail error:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
}