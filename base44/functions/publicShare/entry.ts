import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';

// Public and share-token access for records whose entity read rules are
// owner / shared / team / admin. Anonymous visitors never query those
// entities directly. Each action is keyed by a deck id (public /view link),
// a slide-link token, a review-request token, or an authenticated
// presentation session.

const asArr = (x) => Array.isArray(x) ? x : (x?.items || []);
const clip = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

async function deckBundle(svc, deckId) {
  const decks = asArr(await svc.entities.Deck.filter({ id: deckId }));
  const deck = decks[0] || null;
  if (!deck) return null;
  const [slides, forms] = await Promise.all([
    svc.entities.Slide.filter({ deck_id: deckId }, 'order', 200).catch(() => []),
    svc.entities.DeckForm.filter({ deck_id: deckId }, '-updated_date', 50).catch(() => []),
  ]);
  return { deck, slides: asArr(slides), forms: asArr(forms) };
}

async function isTeamMember(svc, user, teamId) {
  if (!user || !teamId) return false;
  const teams = asArr(await svc.entities.Team.filter({ id: teamId }).catch(() => []));
  const team = teams[0];
  if (!team) return false;
  return team.team_lead_id === user.id || (team.member_ids || []).includes(user.id);
}

export default async function publicShare(req) {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === 'deck') {
      const token = clip(body.token || body.deckId, 200);
      if (!token || !token.startsWith('dk_')) return Response.json({ error: 'Deck not found' }, { status: 404 });
      const decks = asArr(await svc.entities.Deck.filter({ share_token: token }));
      const deck = decks[0] || null;
      if (!deck) return Response.json({ error: 'Deck not found' }, { status: 404 });
      const bundle = await deckBundle(svc, deck.id);
      if (!bundle) return Response.json({ error: 'Deck not found' }, { status: 404 });
      svc.entities.Deck.update(bundle.deck.id, { total_views: (bundle.deck.total_views || 0) + 1 })
        .catch((e) => console.error('deck view count failed:', e?.message || e));
      return Response.json(bundle);
    }

    if (action === 'lead') {
      const token = clip(body.token || body.deckId, 200);
      if (!token || !token.startsWith('dk_')) return Response.json({ error: 'Missing deck' }, { status: 400 });
      const decks = asArr(await svc.entities.Deck.filter({ share_token: token }));
      const deck = decks[0] || null;
      if (!deck) return Response.json({ error: 'Deck not found' }, { status: 404 });
      const bundle = await deckBundle(svc, deck.id);
      if (!bundle) return Response.json({ error: 'Deck not found' }, { status: 404 });
      const ownerId = bundle.deck.created_by_id;
      if (!ownerId) return Response.json({ error: 'Deck has no owner' }, { status: 422 });
      const email = clip(body.email, 200).trim();
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return Response.json({ error: 'A valid email is required' }, { status: 400 });
      }
      const lead = await svc.entities.Lead.create({
        deck_id: bundle.deck.id,
        name: clip(body.name, 200) || 'Anonymous',
        email,
        phone: clip(body.phone, 60),
        status: 'new',
        source: body.slide_link_id ? 'slide_link' : 'deck',
        notes: clip(body.notes, 1000) || null,
        form_responses: clip(body.form_responses, 5000) || null,
        utm_source: clip(body.utm_source, 200),
        utm_medium: clip(body.utm_medium, 200),
        utm_campaign: clip(body.utm_campaign, 200),
        team_id: bundle.deck.team_id || null,
        shared_with_ids: [ownerId],
      });
      svc.entities.Deck.update(bundle.deck.id, { total_leads: (bundle.deck.total_leads || 0) + 1 })
        .catch((e) => console.error('deck lead count failed:', e?.message || e));
      return Response.json({ success: true, lead_id: lead?.id || null });
    }

    if (action === 'link') {
      const token = clip(body.token, 200);
      if (!token) return Response.json({ error: 'Missing token' }, { status: 400 });
      const links = asArr(await svc.entities.SlideLink.filter({ token }));
      const link = links[0] || null;
      if (!link || link.is_active === false) return Response.json({ error: 'Link not found' }, { status: 404 });
      if (link.expires_at && new Date(link.expires_at).getTime() < Date.now()) {
        return Response.json({ error: 'Link expired', expired: true }, { status: 410 });
      }
      const bundle = await deckBundle(svc, link.deck_id);
      if (!bundle) return Response.json({ error: 'Deck not found' }, { status: 404 });
      svc.entities.SlideLink.update(link.id, {
        total_opens: (link.total_opens || 0) + 1,
        last_opened_at: new Date().toISOString(),
      }).catch((e) => console.error('slide link open count failed:', e?.message || e));
      return Response.json({
        link: {
          id: link.id,
          deck_id: link.deck_id,
          token: link.token,
          slide_ids: link.slide_ids || [],
          contact_name: link.contact_name || '',
          contact_email: link.contact_email || '',
          contact_phone: link.contact_phone || '',
          utm_source: link.utm_source || '',
          utm_medium: link.utm_medium || '',
          utm_campaign: link.utm_campaign || '',
          is_active: link.is_active !== false,
        },
        deck: bundle.deck,
        slides: bundle.slides,
        forms: bundle.forms,
      });
    }

    if (action === 'review') {
      const token = clip(body.token, 200);
      if (!token) return Response.json({ error: 'Missing token' }, { status: 400 });
      const rows = asArr(await svc.entities.ReviewRequest.filter({ token }));
      const reviewReq = rows[0] || null;
      if (!reviewReq) return Response.json({ error: 'Not found' }, { status: 404 });
      return Response.json({
        request: {
          id: reviewReq.id,
          token: reviewReq.token,
          listing_name: reviewReq.listing_name || '',
          platform: reviewReq.platform || 'google',
          status: reviewReq.status || 'pending',
        },
      });
    }

    if (action === 'review_submit') {
      const token = clip(body.token, 200);
      const rating = Number(body.rating);
      if (!token) return Response.json({ error: 'Missing token' }, { status: 400 });
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
        return Response.json({ error: 'Rating is required' }, { status: 400 });
      }
      const rows = asArr(await svc.entities.ReviewRequest.filter({ token }));
      const reviewReq = rows[0] || null;
      if (!reviewReq) return Response.json({ error: 'Not found' }, { status: 404 });
      if (reviewReq.status && reviewReq.status !== 'pending') {
        return Response.json({ error: 'Already submitted', status: reviewReq.status }, { status: 409 });
      }
      const now = new Date().toISOString();
      const isFive = rating >= 5;
      const text = clip(body.text, 5000);
      const media = Array.isArray(body.media_urls) ? body.media_urls.filter((u) => typeof u === 'string').slice(0, 3) : [];
      await svc.entities.ReviewRequest.update(reviewReq.id, {
        rating,
        feedback_text: text,
        media_urls: media,
        status: isFive ? 'ready_to_publish' : 'responded_internal',
        responded_at: now,
      });
      const ownerId = reviewReq.created_by_id || null;
      await svc.entities.Review.create({
        listing_id: reviewReq.listing_id,
        listing_name: reviewReq.listing_name || '',
        platform: reviewReq.platform || 'google',
        author_name: reviewReq.contact_name || 'Customer',
        rating,
        text,
        date: now,
        source: 'customer',
        status: isFive ? 'ready_to_publish' : 'flagged',
        team_id: reviewReq.team_id || null,
        shared_with_ids: ownerId ? [ownerId] : [],
      });
      return Response.json({ success: true, outcome: isFive ? 'five' : 'internal' });
    }

    if (action === 'linked') {
      const token = clip(body.token, 200);
      const targetId = clip(body.deckId, 100);
      if (!token || !targetId) return Response.json({ error: 'Deck not found' }, { status: 404 });
      let sourceOwner = null;
      if (token.startsWith('dk_')) {
        const decks = asArr(await svc.entities.Deck.filter({ share_token: token }));
        sourceOwner = decks[0]?.created_by_id || null;
      } else {
        const links = asArr(await svc.entities.SlideLink.filter({ token }));
        const link = links[0];
        if (link && link.is_active !== false && !(link.expires_at && new Date(link.expires_at).getTime() < Date.now())) {
          const source = await svc.entities.Deck.get(link.deck_id).catch(() => null);
          sourceOwner = source?.created_by_id || null;
        }
      }
      const bundle = await deckBundle(svc, targetId);
      if (!bundle || !sourceOwner || bundle.deck.created_by_id !== sourceOwner) {
        return Response.json({ error: 'Deck not found' }, { status: 404 });
      }
      return Response.json(bundle);
    }

    if (action === 'present') {
      const user = await base44.auth.me().catch(() => null);
      if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      const sessionId = clip(body.sessionId, 100);
      if (!sessionId) return Response.json({ error: 'Missing session' }, { status: 400 });
      const session = await svc.entities.DeckSession.get(sessionId).catch(() => null);
      if (!session) return Response.json({ error: 'Session not found' }, { status: 404 });
      const bundle = await deckBundle(svc, session.deck_id);
      if (!bundle) return Response.json({ error: 'Deck not found' }, { status: 404 });
      const allowed = session.created_by_id === user.id
        || bundle.deck.created_by_id === user.id
        || (bundle.deck.shared_with_ids || []).includes(user.id)
        || await isTeamMember(svc, user, bundle.deck.team_id || session.team_id);
      if (!allowed) return Response.json({ error: 'Forbidden' }, { status: 403 });
      return Response.json({ session, deck: bundle.deck, slides: bundle.slides });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('publicShare error:', error?.message || error);
    return Response.json({ error: error?.message || 'Share request failed' }, { status: 500 });
  }
}
