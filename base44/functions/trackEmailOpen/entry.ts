import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Open tracker for workflow emails. Every nurture email carries a 1×1 image
// whose URL is this function with the enrollment id — when the recipient's mail
// client loads it, the open is stamped on that enrollment and the workflow list
// shows "Opened".
//
// Deliberately public: an inbox image request can never carry a login. It only
// increments a counter on the record named by an unguessable enrollment id, so
// it exposes no record data and changes nothing else. Always answers with the
// pixel, even for a bad or missing id, so nothing can be probed through it.
const GIF_BYTES = Uint8Array.from(
  atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'),
  (c) => c.charCodeAt(0),
);

const PIXEL_HEADERS = {
  'Content-Type': 'image/gif',
  'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
  Pragma: 'no-cache',
};

const pixel = () => new Response(GIF_BYTES, { status: 200, headers: PIXEL_HEADERS });

export default async function trackEmailOpen(req) {
  try {
    const url = new URL(req.url);
    const enrollmentId = (url.searchParams.get('e') || '').trim();
    if (!enrollmentId) return pixel();

    const base44 = createClientFromRequest(req);
    const enrollment = await base44.asServiceRole.entities.WorkflowEnrollment
      .get(enrollmentId)
      .catch((e) => (e.status === 404 ? null : Promise.reject(e)));

    if (enrollment) {
      const nowIso = new Date().toISOString();
      await base44.asServiceRole.entities.WorkflowEnrollment.update(enrollmentId, {
        opens: (enrollment.opens || 0) + 1,
        first_opened_at: enrollment.first_opened_at || nowIso,
        last_opened_at: nowIso,
      });
    }
  } catch (error) {
    console.error('trackEmailOpen error:', error.message);
  }
  return pixel();
}