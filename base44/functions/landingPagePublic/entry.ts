import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';
import { triggerAutomationsForContact } from '../../shared/automationTrigger.ts';

// Public landing-page endpoint — NO AUTH. Anonymous visitors view published
// landing pages and submit leads from /lp/<slug>. Never call auth.me() here:
// this must work for signed-out visitors. All reads/writes go through the
// service role since the caller is anonymous.

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const svc = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));

    // Public page view — returns the published page and counts the visit.
    if (body.action === 'view') {
      const { slug } = body;
      if (!slug) return Response.json({ error: 'Missing slug' }, { status: 400 });
      const pages = await svc.entities.LandingPage.filter({ slug });
      const page = (pages || [])[0];
      if (!page || page.status !== 'published') {
        return Response.json({ error: 'Not found' }, { status: 404 });
      }
      svc.entities.LandingPage.update(page.id, { views_count: (page.views_count || 0) + 1 })
        .catch(e => console.error('landing view count failed:', e.message));
      const deckTokens = {};
      for (const deckId of page.deck_ids || []) {
        const rows = await svc.entities.Deck.filter({ id: deckId }).catch(() => []);
        const deck = (rows || [])[0];
        if (!deck || deck.created_by_id !== page.created_by_id) continue;
        let token = deck.share_token;
        if (!token) {
          token = `dk_${crypto.randomUUID().replace(/-/g, '').slice(0, 24)}`;
          await svc.entities.Deck.update(deck.id, { share_token: token }).catch(() => {});
        }
        deckTokens[deckId] = token;
      }
      return Response.json({ page: { ...page, deck_tokens: deckTokens } });
    }

    // Public lead capture — creates a Lead for the page owner and counts it.
    if (body.action === 'lead') {
      const { slug, name, email, phone, company, notes } = body;
      if (!slug) return Response.json({ error: 'Missing slug' }, { status: 400 });
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
        return Response.json({ error: 'A valid email is required' }, { status: 400 });
      }
      const pages = await svc.entities.LandingPage.filter({ slug });
      const page = (pages || [])[0];
      if (!page || page.status !== 'published') {
        return Response.json({ error: 'Not found' }, { status: 404 });
      }
      // Anonymous function calls can't stamp record ownership — grant the page
      // owner access so the lead shows up in their CRM.
      const ownerId = page.created_by_id;
      const emailStr = String(email).slice(0, 200);
      const lead = await svc.entities.Lead.create({
        deck_id: (page.deck_ids || [])[0] || 'landing-page',
        name: String(name || '').slice(0, 200),
        email: emailStr,
        phone: String(phone || '').slice(0, 60),
        company: String(company || '').slice(0, 200),
        status: 'new',
        source: 'landing_page',
        notes: `${notes ? String(notes).slice(0, 1000) + ' — ' : ''}Lead from landing page "${page.name}" (/lp/${slug})`,
        tags: ['landing-page', page.name || ''].filter(Boolean),
        team_id: page.team_id || null,
        shared_with_ids: ownerId ? [ownerId] : [],
      });

      // Feed the CRM: find or create a full contact card for this lead, owned
      // (via grant) by the page owner, starting in the New pipeline phase.
      let contact = null;
      try {
        if (ownerId) {
          const byEmail = await svc.entities.Contact.filter({ email: emailStr }).catch(() => []);
          contact = (byEmail || []).find(c => c.created_by_id === ownerId || (c.shared_with_ids || []).includes(ownerId)) || null;
          if (!contact) {
            contact = await svc.entities.Contact.create({
              name: String(name || '').slice(0, 200) || emailStr,
              email: emailStr,
              phone: String(phone || '').slice(0, 60) || null,
              company: String(company || '').slice(0, 200) || null,
              source: 'landing_page',
              pipeline_phase: 'New',
              tags: ['landing-page', page.name || ''].filter(Boolean),
              shared_with_ids: [ownerId],
              team_id: page.team_id || null,
              last_activity: new Date().toISOString(),
            });
          }
        }
      } catch (e) { console.error('landing lead contact failed:', e.message); }

      // Kick off the owner's "Lead Captured" workflows for this contact.
      let workflows = 0;
      if (contact) {
        try {
          const r = await triggerAutomationsForContact(base44, { event: 'lead_captured', contact, ownerId, enrollerId: ownerId });
          workflows = r.matched || 0;
        } catch (e) { console.error('landing automation trigger failed:', e.message); }
      }

      await svc.entities.LandingPage.update(page.id, { leads_count: (page.leads_count || 0) + 1 });
      return Response.json({ success: true, lead_id: lead.id, workflows });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (error) {
    console.error('landingPagePublic error:', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}