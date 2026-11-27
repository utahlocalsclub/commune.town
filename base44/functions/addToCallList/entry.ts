import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';
import { isDoNotContact } from '../../shared/doNotContact.ts';

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { event, data } = body;

    // Only process create events for new contacts
    if (event?.type !== 'create') {
      return Response.json({ skipped: 'Not a create event' });
    }

    const contact = data;

    // Site-wide call list defaults: individual PEOPLE (contacts you added
    // yourself — usually associated contacts you know) and do-not-contact
    // flags never join the call list. Only businesses opt in automatically.
    // isDoNotContact covers the Do Not Call flag, Lost phases on EVERY board,
    // the Not Interested / Not a Good Fit tags, and not_fit/said_no statuses.
    const dnc = contact?.do_not_call ||
      contact?.is_company === false ||
      isDoNotContact(contact);
    if (dnc) {
      return Response.json({ skipped: 'Contact excluded from call list (person or do-not-contact)' });
    }

    // Company-level exclusion: a contact linked to an excluded BUSINESS
    // (parent company marked Not Interested / DNC / Lost) never joins the
    // call list either — the exclusion applies to the business and its staff.
    const relatedIds = (contact?.related_contact_ids || []).filter(Boolean);
    if (relatedIds.length > 0) {
      try {
        const related = await base44.asServiceRole.entities.Contact.filter(
          { id: { $in: relatedIds } }, '-updated_date', relatedIds.length
        );
        const relatedArr = Array.isArray(related) ? related : (related?.items || []);
        const parentExcluded = relatedArr.some(rc => rc.is_company !== false && isDoNotContact(rc));
        if (parentExcluded) {
          return Response.json({ skipped: 'Contact excluded (parent company is do-not-contact)' });
        }
      } catch (e) {
        console.error('Parent company check failed:', e);
        // Fail closed — if the links can't be checked, don't auto-enroll.
        return Response.json({ skipped: 'Could not verify parent company status' });
      }
    }

    // Auto-add to call list with pending status if it's a new contact.
    // Create-only by design: an excluded contact's status is never touched,
    // so nothing can automatically reactivate them.
    if (contact && contact.id) {
      await base44.asServiceRole.entities.Contact.update(contact.id, {
        call_list_status: 'pending',
        last_activity: new Date().toISOString()
      });
    }

    return Response.json({ success: true, contact_id: contact?.id });
  } catch (error) {
    console.error('Error in addToCallList:', error);
    return Response.json({ error: error.message }, { status: 500 });
  }
});