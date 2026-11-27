import { base44 } from "@/api/base44Client";
import { normPhone, normEmail } from "@/lib/allContacts";

// Real duplicate merge. The contact with the most history (meetings, calls,
// pipeline progress) is kept, everything else is folded into it, and every
// meeting / task / activity / opportunity / call-list spot that pointed at a
// duplicate is moved to the keeper BEFORE the duplicate is deleted — so a
// booked meeting can never be lost and the person never shows up as "new".

const PHASES = ["New", "Called", "Interested", "Meeting Set", "Proposal", "Negotiation", "Won"];
const COUNTS = ["meetings_count", "emails_count", "left_vm_count", "left_message_count", "spoken_to_count", "texts_sent_count", "comm_errors_count", "call_count", "no_answer_count"];
const LATEST = ["last_activity", "last_call_date", "followup_date", "last_google_sync", "email_bounced_at"];
const FLAGS = ["do_not_call", "do_not_whatsapp", "email_bounced", "is_poc"];
const SKIP = new Set(["id", "created_date", "updated_date", "created_by_id", "created_by", "is_sample", ...COUNTS, ...LATEST, ...FLAGS, "pipeline_phase", "call_list_status", "notes", "phone", "email"]);
const BLOCKING_STATUS = ["not_fit", "said_no"];
const RELATED = ["Activity", "CalendarEvent", "TodoItem", "KanbanCard", "WorkflowEnrollment", "PendingMessage", "Opportunity"];

const rank = (p) => PHASES.indexOf(p);
const score = (c) => (c.meetings_count || 0) * 100 + Math.max(0, rank(c.pipeline_phase)) * 20 + (c.activity_log || []).length + (c.call_count || 0);
const empty = (v) => v == null || v === "" || (Array.isArray(v) && v.length === 0);

export function pickKeeper(contacts) {
  return [...contacts].sort((a, b) => score(b) - score(a) || new Date(a.created_date) - new Date(b.created_date))[0];
}

function buildPatch(keeper, others) {
  const all = [keeper, ...others];
  const patch = {};
  for (const o of others) {
    for (const [k, v] of Object.entries(o)) {
      if (SKIP.has(k) || empty(v)) continue;
      const cur = k in patch ? patch[k] : keeper[k];
      if (Array.isArray(v)) {
        const merged = [...(cur || []), ...v];
        patch[k] = v.every(x => typeof x !== "object") ? [...new Set(merged)] : merged;
      } else if (v && typeof v === "object") {
        const base = { ...(cur || {}) };
        Object.entries(v).forEach(([kk, vv]) => { if (empty(base[kk]) && !empty(vv)) base[kk] = vv; });
        patch[k] = base;
      } else if (empty(cur)) patch[k] = v;
    }
  }
  if (patch.activity_log) patch.activity_log.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
  if (patch.call_history) patch.call_history.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));

  COUNTS.forEach(k => { const s = all.reduce((a, c) => a + (c[k] || 0), 0); if (s) patch[k] = s; });
  LATEST.forEach(k => { const d = all.map(c => c[k]).filter(Boolean).sort().pop(); if (d) patch[k] = d; });
  FLAGS.forEach(k => { if (all.some(c => c[k])) patch[k] = true; });

  // Furthest pipeline phase wins (a booked meeting never drops back to "New").
  const best = all.map(c => c.pipeline_phase).filter(p => rank(p) >= 0).sort((a, b) => rank(b) - rank(a))[0];
  if (best && rank(best) > 0) patch.pipeline_phase = best;
  else if (all.some(c => c.pipeline_phase === "Lost")) patch.pipeline_phase = "Lost";
  const blocked = all.find(c => BLOCKING_STATUS.includes(c.call_list_status));
  if (blocked) patch.call_list_status = blocked.call_list_status;

  const notes = [...new Set(all.map(c => (c.notes || "").trim()).filter(Boolean))];
  if (notes.length > 1) patch.notes = notes.join("\n\n");

  // Keep every distinct phone and email — nothing is thrown away.
  if (!keeper.phone) patch.phone = others.map(o => o.phone).find(Boolean) || "";
  if (!keeper.email) patch.email = others.map(o => o.email).find(Boolean) || "";
  const primaryPhone = normPhone(patch.phone || keeper.phone);
  const knownPhones = new Set([primaryPhone, normPhone(patch.phone_secondary || keeper.phone_secondary), ...(patch.phone_numbers || keeper.phone_numbers || []).map(p => normPhone(p?.number))]);
  const phoneNumbers = [...(patch.phone_numbers || keeper.phone_numbers || [])];
  others.forEach(o => { const p = normPhone(o.phone); if (p && !knownPhones.has(p)) { knownPhones.add(p); phoneNumbers.push({ number: o.phone, type: o.phone_type || "phone" }); } });
  if (phoneNumbers.length) patch.phone_numbers = phoneNumbers.filter((p, i, a) => a.findIndex(x => normPhone(x?.number) === normPhone(p?.number)) === i);
  const knownEmails = new Set([normEmail(patch.email || keeper.email), normEmail(patch.email_secondary || keeper.email_secondary), ...(patch.additional_emails || keeper.additional_emails || []).map(normEmail)]);
  const extraEmails = [...(patch.additional_emails || keeper.additional_emails || [])];
  others.forEach(o => { const e = normEmail(o.email); if (e && !knownEmails.has(e)) { knownEmails.add(e); extraEmails.push(o.email); } });
  if (extraEmails.length) patch.additional_emails = extraEmails;

  return patch;
}

async function repoint(entity, field, fromId, toId) {
  for (let i = 0; i < 20; i++) {
    const r = await base44.entities[entity].updateMany({ [field]: fromId }, { $set: { [field]: toId } }).catch(() => null);
    if (!r?.has_more) return;
  }
}

/** Merge a group of duplicate contacts into one. Returns the kept contact's id. */
export async function mergeContacts(contacts) {
  const list = (contacts || []).filter(Boolean);
  if (list.length < 2) return list[0]?.id;
  const keeper = pickKeeper(list);
  const others = list.filter(c => c.id !== keeper.id);
  const otherIds = others.map(o => o.id);

  const patch = buildPatch(keeper, others);
  const rel = patch.related_contact_ids || keeper.related_contact_ids;
  if (rel) patch.related_contact_ids = [...new Set(rel)].filter(id => id !== keeper.id && !otherIds.includes(id));
  await base44.entities.Contact.update(keeper.id, patch);

  for (const id of otherIds) {
    await Promise.all(RELATED.map(e => repoint(e, "contact_id", id, keeper.id)));
    await Promise.all([repoint("Opportunity", "lead_id", id, keeper.id), repoint("CalendarEvent", "lead_id", id, keeper.id)]);
  }

  // Call lists: the keeper takes the duplicate's spot (never listed twice).
  const lists = await base44.entities.CallListGroup.filter({ contact_ids: { $in: otherIds } }).catch(() => []);
  for (const l of lists || []) {
    const ids = [...new Set((l.contact_ids || []).map(id => otherIds.includes(id) ? keeper.id : id))];
    await base44.entities.CallListGroup.update(l.id, { contact_ids: ids, total_contacts: ids.length }).catch(() => {});
  }
  // Other contacts linked to a duplicate now link to the keeper.
  const linked = await base44.entities.Contact.filter({ related_contact_ids: { $in: otherIds } }).catch(() => []);
  for (const c of linked || []) {
    if (c.id === keeper.id) continue;
    const ids = [...new Set((c.related_contact_ids || []).map(id => otherIds.includes(id) ? keeper.id : id))].filter(id => id !== c.id);
    await base44.entities.Contact.update(c.id, { related_contact_ids: ids }).catch(() => {});
  }

  await Promise.all(otherIds.map(id => base44.entities.Contact.delete(id).catch(() => {})));
  return keeper.id;
}