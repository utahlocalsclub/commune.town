// The ONE shared list of AIs available to chat/talk with — used by the side
// Communication Hub, the bottom hub, and the floating phone so all three
// always show the same set.
//
// Workforce records come in two kinds:
//  - MASTER records (is_master: true) — the platform-standard defaults every
//    user gets at login (Naomi's customization, Clippy, the standard
//    workforce...). Only admins change these; their edits ARE the standard.
//  - PERSONAL records — a user's own custom AIs and their personal edits of
//    a default AI (same builtin_id, created by that user). When userId is
//    provided, a personal record always shadows the master of the same role.

export const BUILTIN_AGENTS = [
  { id: "naomi", name: "N.A.O.M.I", role: "Official Site AI & Personal Assistant", color: "from-pink-400 to-purple-400", is_builtin: true, builtin: true, official: true },
  { id: "jarvis", name: "Jarvis", role: "Super Admin Only — Website AI", color: "from-blue-400 to-cyan-400", is_builtin: true, builtin: true },
];

/**
 * The ONE access gate for every AI record — used by the chat/voice agent lists,
 * the AI Workforce grid, and the File Library, so an AI and EVERYTHING attached
 * to it (training files, videos, photos, its whole file manifest) is only
 * reachable by whoever the access settings allow:
 *   - just_me      → creator (+ admins) only
 *   - specific_users → creator + the user IDs in allowed_user_ids (+ admins)
 *   - admins_only  → admins only
 *   - all_members  → everyone, further narrowed by allowed_plans / allowed_team_ids
 */
export function canUserAccessAgent(a, { userId, isAdmin, userPlan, userTeamId } = {}) {
  if (!a) return false;
  if (isAdmin) return true;
  // Someone else's personal AI is never mine to see.
  if (!a.is_master && userId && a.created_by_id && a.created_by_id !== userId) return false;
  if (a.is_master) {
    const lvl = a.access_level;
    if (lvl === "admins_only" || lvl === "just_me") return false;
    if (lvl === "specific_users" && !(a.allowed_user_ids || []).includes(userId)) return false;
  }
  const users = a.allowed_user_ids;
  if (Array.isArray(users) && users.length && !users.includes(userId)) return false;
  const plans = a.allowed_plans;
  if (Array.isArray(plans) && plans.length && !plans.includes(userPlan || "free")) return false;
  const teams = a.allowed_team_ids;
  if (Array.isArray(teams) && teams.length && !teams.includes(userTeamId)) return false;
  return true;
}

// Is this AI out of office? While away it stays listed, but contacting it
// gets its away message (text + optional video/audio) and a leave-a-message.
export const isAgentAway = (a) => !!a?.away;

export function resolveActiveAgents(customAgents = [], { includeBuiltin, userId, userPlan, userTeamId, isAdmin } = {}) {
  const list = customAgents || [];
  const showBuiltin = includeBuiltin || (() => true);
  const norm = (n) => (n || "").trim().toLowerCase();
  // Personal records = mine (when we know who's asking) or all non-master
  // records (legacy callers with no user context).
  const personal = list.filter(a => !a.is_master && (userId ? a.created_by_id === userId : true));
  const isPersonal = (a) => !a.is_master && (userId ? a.created_by_id === userId : true);
  const out = [];

  // ONE AI per name, ever — a personal copy never shows next to its standard
  // (the "every AI is doubled" bug). Users get THEIR copy; admins get the
  // standard they manage.
  const seen = new Set();

  // Built-ins first (Naomi, Jarvis if allowed) — MY personal version of one
  // wins over the master standard, which wins over the static base.
  for (const b of BUILTIN_AGENTS) {
    if (!showBuiltin(b)) continue;
    seen.add(b.id); // no record named "Naomi"/"Jarvis" can duplicate a builtin
    // Admins always use the platform standard — their own old personal copy
    // of a builtin would silently shadow every backend edit they make.
    const rec = (isAdmin ? list.find(a => a.is_master && a.builtin_id === b.id) : undefined)
      || personal.find(a => a.builtin_id === b.id)
      || list.find(a => a.is_master && a.builtin_id === b.id)
      || {};
    // An admin-only / private / restricted AI (with a record) is invisible here.
    if (Object.keys(rec).length && !canUserAccessAgent(rec, { userId, isAdmin, userPlan, userTeamId })) continue;
    // Naomi is the ONE AI that can never be turned off — she is always on
    // and always learning. Everyone else respects the active/in_hub switches.
    if (b.id !== "naomi" && (rec.active === false || rec.in_hub === false)) continue;
    out.push({
      ...b, ...rec,
      is_builtin: true, builtin: true, builtin_id: b.id, id: b.id,
      role: rec.description || b.role,
      active: b.id === "naomi" ? true : rec.active,
    });
  }

  // Workforce AIs — standard defaults (masters) + the user's own. A master
  // whose role the user has personally edited (or toggled) is replaced by
  // their version — matched by builtin_id, or by name for legacy copies that
  // lost the link. Admin plan/team locks apply here, plus a name guard.
  const allowedForUser = (a) => canUserAccessAgent(a, { userId, isAdmin, userPlan, userTeamId });
  const shadowedByMe = (m) => !isAdmin && personal.some(p =>
    p.builtin_id === (m.builtin_id || m.id) || (!p.builtin_id && norm(p.name) === norm(m.name)));
  const isHidden = (a) => a.active === false || a.in_hub === false;
  // Inactive / unpublished AIs are invisible to everyone except admins —
  // admins build and test privately, users only ever see live AIs. A user
  // who disables an AI (their copy) makes it inaccessible to themselves.
  const canUse = (a) => isAdmin || !isHidden(a);
  const mapRec = (a) => ({
    id: a.id,
    name: a.name,
    role: a.description || "Custom agent",
    color: a.color || "from-emerald-400 to-teal-400",
    headshot_url: a.headshot_url,
    profile_video_url: a.profile_video_url,
    profile_media_type: a.profile_media_type,
    profile_media: a.profile_media,
    voice: a.voice,
    custom_voice_id: a.custom_voice_id,
    voice_clone_model: a.voice_clone_model,
    instructions: a.instructions,
    personality: a.personality,
    training_text: a.training_text,
    away: a.away,
    away_message: a.away_message,
    away_media_url: a.away_media_url,
    away_media_type: a.away_media_type,
    is_builtin: false,
    builtin: false,
    record: a,
  });
  // Users' own copies come first (theirs wins the name); admins get the
  // standard first (the one they manage).
  const masters = list.filter(a => a.is_master);
  const others = list.filter(a => !a.is_master);
  for (const group of (isAdmin ? [masters, others] : [others, masters])) {
    for (const a of group) {
      if (a.builtin_id && BUILTIN_AGENTS.some(b => b.id === a.builtin_id)) continue; // handled above
      const key = norm(a.name);
      if (key === "naomi" || key === "jarvis") continue; // one Naomi, ever
      if (!allowedForUser(a)) continue;
      if (a.is_master && shadowedByMe(a)) continue; // my version replaces the standard
      // someone else's personal AI — admins see everything (management),
      // everyone else never does (canUserAccessAgent already gated it).
      if (!canUse(a)) continue;
      if (!key || seen.has(key)) continue; // one AI per name, ever
      seen.add(key);
      out.push(mapRec(a));
    }
  }
  return out;
}