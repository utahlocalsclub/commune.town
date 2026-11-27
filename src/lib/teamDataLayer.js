// Personal vs Team Workspace data separation + the site-wide audit trail.
//
// PERSONAL mode (default): the standard SDK with RLS — PLUS two additions:
//   1. Team-stamped records (team_id set) are hidden from lists/filters, so a
//      record only ever appears in ONE workspace (personal or team, never both).
//   2. Every create/update/delete is written to the audit trail (fire-and-forget,
//      never blocks or fails the user's action).
//
// TEAM mode: reads and writes for TEAM_SCOPED_ENTITIES route through the
// workspaceQuery backend function, which verifies team membership, scopes
// every query to that team (team_id), and stamps new records with the team id.
//
// Only entities whose schema declares a team_id field belong in the team list —
// filtering an entity without that field would wrongly empty it.

export const TEAM_SCOPED_ENTITIES = new Set([
  "Contact", "Activity", "TodoItem", "CalendarEvent", "Opportunity",
  "Account", "Deck", "MediaItem", "CRMLead", "ContactGroup", "CallListGroup",
  "EmailTemplate", "Automation", "LandingPage", "Lead", "CustomAgent",
  "EmailRule", "TwilioConfig", "TelnyxConfig", "TeamActivityEvent",
  "AITask", "PendingMessage", "BusinessListing", "Review", "ReviewRequest", "TaxRecord",
  "TimeBlock", "WorkflowEnrollment", "Slide", "DeckForm", "SlideLink", "DiscordConfig",
  "KanbanCard", "SaleType",
]);

// Entities whose writes are pure telemetry or internal bookkeeping — logging
// every one would bury the real actions in noise, so they're skipped.
const AUDIT_SKIP = new Set([
  "AuditLog", "TeamActivityEvent", "DailyUsage", "ViewerJourney",
  "DeckView", "SlideLinkView", "DeckSession", "AIInteraction", "Conversation",
]);

// Platform directories and shared pricing. Everything else in a personal
// workspace is limited to the signed-in user, even when their role is admin
// (admin RLS otherwise returns every company's rows).
const UNSCOPED_ENTITIES = new Set(["User", "Team", "TierConfig"]);

export function recordVisibleToUser(row, userId, entityName) {
  if (!row) return false;
  if (!userId) return true;
  if (UNSCOPED_ENTITIES.has(entityName)) return true;
  // Shared platform knowledge stays visible. Private copies do not.
  if (entityName === "CustomAgent" && row.is_master) return true;
  if (entityName === "VoiceClone" && row.is_master) return true;
  if (entityName === "AgentTraining" && row.memory_level === "global") return true;
  if (row.owner_user_id) return row.owner_user_id === userId;
  if (Array.isArray(row.shared_with_ids) && row.shared_with_ids.includes(userId)) return true;
  if (row.created_by_id) return row.created_by_id === userId;
  return true;
}

function scopeIdentity() {
  try {
    return {
      userId: localStorage.getItem("commune_user_id") || "",
      email: (localStorage.getItem("commune_user_email") || "").toLowerCase(),
    };
  } catch {
    return { userId: "", email: "" };
  }
}

function scopeRowsToUser(entityName, rows, teamScoped) {
  // Team-scoped entities were already limited to this team by workspaceQuery.
  // Other entities are still a personal read, even while the team workspace is open.
  if (teamScoped && teamModeActive()) return rows;
  if (UNSCOPED_ENTITIES.has(entityName)) return rows;
  const { userId } = scopeIdentity();
  if (!userId) return rows;
  const keep = (r) => recordVisibleToUser(r, userId, entityName);
  if (Array.isArray(rows)) return rows.filter(keep);
  if (rows && Array.isArray(rows.items)) return { ...rows, items: rows.items.filter(keep) };
  return rows;
}

// Admin Panel looks up another user's decks and leads by created_by email.
function isOtherUserLookup(filter) {
  if (!filter || typeof filter !== "object") return false;
  const { userId, email } = scopeIdentity();
  if (filter.created_by && email && String(filter.created_by).toLowerCase() !== email) return true;
  if (filter.created_by_id && userId && filter.created_by_id !== userId) return true;
  return false;
}

// The workspace switcher (WorkspaceContext) maintains these localStorage keys.
// active_team_id only exists while the user has a team, so the layer can never
// activate for someone without one.
function teamModeActive() {
  try {
    return (
      localStorage.getItem("active_workspace") === "team" &&
      !!localStorage.getItem("active_team_id")
    );
  } catch {
    return false;
  }
}

let rawClient = null;
export function setLayerClient(client) { rawClient = client; }

// ONE ongoing list of every action: who did what, to which record, when.
// Fire-and-forget — the audit must never block or break the user's action.
function audit(action, entityType, entityId, entityName, details) {
  if (AUDIT_SKIP.has(entityType)) return;
  try {
    rawClient?.functions.invoke("teamManagement", {
      action: "log_action",
      log_action: action,
      entity_type: entityType,
      entity_id: entityId || null,
      entity_name: entityName || null,
      details: details || null,
    }).catch(e => console.error("audit invoke failed:", e?.message || e));
  } catch (e) { console.error("audit sync error:", e?.message || e); }
}

const nameOf = (d) => (d && (d.name || d.title || d.subject || d.label || d.email)) || "";

export function wrapEntitiesWithTeamScope(client) {
  const cache = new Map();
  return new Proxy(client.entities, {
    get(target, name) {
      if (typeof name !== "string" || !(name in target)) return target[name];
      if (name === "then") return undefined; // never look like a thenable
      if (!cache.has(name)) {
        const orig = target[name];
        cache.set(name, wrapEntity(name, client, orig));
      }
      return cache.get(name);
    },
  });
}

function wrapEntity(name, client, orig) {
  const teamScoped = TEAM_SCOPED_ENTITIES.has(name);

  const direct = {
    list: orig.list.bind(orig),
    filter: orig.filter.bind(orig),
    get: orig.get.bind(orig),
    create: orig.create.bind(orig),
    update: orig.update.bind(orig),
    delete: orig.delete.bind(orig),
    bulkCreate: orig.bulkCreate.bind(orig),
    updateMany: orig.updateMany.bind(orig),
    deleteMany: orig.deleteMany.bind(orig),
    bulkUpdate: orig.bulkUpdate.bind(orig),
    subscribe: orig.subscribe.bind(orig),
    schema: orig.schema.bind(orig),
    // Server-side counting/grouping — without these the app could only count
    // what one capped list() call returned.
    ...(orig.count ? { count: orig.count.bind(orig) } : {}),
    ...(orig.aggregate ? { aggregate: orig.aggregate.bind(orig) } : {}),
  };

  const teamCall = async (payload) => {
    let team_id;
    try { team_id = localStorage.getItem("active_team_id") || undefined; } catch { team_id = undefined; }
    const res = await client.functions.invoke("workspaceQuery", { ...payload, team_id });
    return res?.data?.data !== undefined ? res.data.data : res?.data;
  };

  // Personal mode never shows team-stamped records — the same record must not
  // appear in both workspaces.
  // Handles both a plain array and a page ({ items, next_cursor, has_more }).
  const personalOnly = (rows) => {
    let next = rows;
    if (teamScoped && !teamModeActive()) {
      if (Array.isArray(next)) next = next.filter(r => !r.team_id);
      else if (next && Array.isArray(next.items)) next = { ...next, items: next.items.filter(r => !r.team_id) };
      else next = next || [];
    }
    return scopeRowsToUser(name, next, teamScoped);
  };

  return {
    ...direct,
    list: (sort, limit, skip) => {
      const p = teamScoped && teamModeActive()
        ? teamCall({ action: "list", sort, limit, skip })
        : direct.list(sort, limit, skip);
      return p.then(personalOnly);
    },
    filter: (filter, sort, limit) => {
      const p = teamScoped && teamModeActive()
        ? teamCall({ action: "filter", filter, sort, limit })
        : direct.filter(filter, sort, limit);
      if (isOtherUserLookup(filter)) return p;
      return p.then(personalOnly);
    },
    get: (id) => {
      const p = teamScoped && teamModeActive() ? teamCall({ action: "get", entity_id: id }) : direct.get(id);
      return p.then((rec) => {
        if (!rec || (teamScoped && teamModeActive())) return rec;
        const { userId } = scopeIdentity();
        if (!userId) return rec;
        return recordVisibleToUser(rec, userId, name) ? rec : null;
      });
    },
    create: (data) => {
      const p = teamScoped && teamModeActive() ? teamCall({ action: "create", data }) : direct.create(data);
      return p.then(rec => { audit("created", name, rec?.id, nameOf(data), null); return rec; });
    },
    update: (id, data) => {
      const p = teamScoped && teamModeActive() ? teamCall({ action: "update", entity_id: id, data }) : direct.update(id, data);
      const fields = Object.keys(data || {}).filter(k => !k.startsWith("_")).join(", ");
      return p.then(rec => {
        audit("updated", name, id, nameOf(data), fields ? `Changed: ${fields}` : null);
        return rec;
      });
    },
    delete: (id) => {
      const p = teamScoped && teamModeActive() ? teamCall({ action: "delete", entity_id: id }) : direct.delete(id);
      return p.then(rec => { audit("deleted", name, id, null, null); return rec; });
    },
    bulkCreate: (items) => {
      const p = teamScoped && teamModeActive() ? teamCall({ action: "bulk_create", data: items }) : direct.bulkCreate(items);
      return p.then(recs => {
        audit("created", name, null, nameOf((items || [])[0]), `Bulk-created ${(items || []).length} record(s)`);
        return recs;
      });
    },
    updateMany: (query, changes) => {
      const p = teamScoped && teamModeActive() ? teamCall({ action: "update_many", filter: query, data: changes }) : direct.updateMany(query, changes);
      const fields = Object.keys(changes || {}).filter(k => !k.startsWith("$")).join(", ");
      return p.then(recs => {
        audit("updated", name, null, null, `Bulk update${fields ? ` (${fields})` : ""} matching ${JSON.stringify(query).slice(0, 200)}`);
        return recs;
      });
    },
    deleteMany: (query) => {
      const p = teamScoped && teamModeActive() ? teamCall({ action: "delete_many", filter: query }) : direct.deleteMany(query);
      return p.then(recs => {
        audit("deleted", name, null, null, `Bulk delete matching ${JSON.stringify(query).slice(0, 200)}`);
        return recs;
      });
    },
    bulkUpdate: (items) => {
      const p = teamScoped && teamModeActive() ? teamCall({ action: "bulk_update", data: items }) : direct.bulkUpdate(items);
      return p.then(recs => {
        audit("updated", name, null, nameOf((items || [])[0]), `Bulk-updated ${(items || []).length} record(s)`);
        return recs;
      });
    },
  };
}

// Team-scoped filter for ad-hoc callers (accurateCount, dashboard cards):
// returns the team-scoped results when the Team Workspace is active, or
// `undefined` when it isn't so the caller falls back to the normal SDK.
export async function teamFilterOrUndefined(entityName, filter, sort, limit) {
  if (!teamModeActive() || !TEAM_SCOPED_ENTITIES.has(entityName)) return undefined;
  try {
    let team_id;
    try { team_id = localStorage.getItem("active_team_id") || undefined; } catch { team_id = undefined; }
    const res = await rawClient?.functions.invoke("workspaceQuery", { action: "filter", entity_name: entityName, filter: filter || {}, sort, limit, team_id });
    return res?.data?.data !== undefined ? res.data.data : res?.data;
  } catch {
    return [];
  }
}