import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

// Notifies the deck's owner when a public deck form question is answered.
// This endpoint is reachable without signing in (public deck viewers answer
// forms), so it is deliberately narrow: it takes NO recipient — the owner is
// resolved from the deck record server-side, and the message is a fixed
// notification format. An anonymous caller can never choose who gets emailed.

const str = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);

    const body = await req.json().catch(() => ({}));
    const deckId = str(body.deckId, 100);
    const deckTitle = str(body.deckTitle, 200);
    const question = str(body.question, 500);
    const answer = str(body.answer, 2000);
    const fromName = str(body.fromName, 200);
    const fromEmail = str(body.fromEmail, 254);
    if (!deckId || !question) return Response.json({ sent: false }, { status: 200 });

    // Resolve the deck and its owner — the recipient is never caller-chosen.
    let deck = null;
    try { deck = await base44.asServiceRole.entities.Deck.get(deckId); } catch {}
    if (!deck) return Response.json({ sent: false }, { status: 200 });

    let ownerEmail = deck.owner_email || '';
    if (!ownerEmail && deck.created_by_id) {
      try {
        const owner = await base44.asServiceRole.entities.User.get(deck.created_by_id);
        ownerEmail = owner?.email || '';
      } catch {}
    }
    if (!ownerEmail) return Response.json({ sent: false }, { status: 200 });

    const from = fromName ? `${fromName}${fromEmail ? ` (${fromEmail})` : ''}` : 'Anonymous';
    await base44.asServiceRole.integrations.Core.SendEmail({
      to: ownerEmail,
      subject: `Form response on "${deckTitle || deck.name || 'your deck'}"`,
      body: `Question: ${question}\nAnswer: ${answer}\nFrom: ${from}`,
    });
    return Response.json({ sent: true });
  } catch (error) {
    console.error('notifyDeckResponse error:', error);
    return Response.json({ sent: false, error: error.message }, { status: 200 });
  }
}