// Team role-based permission system.
// The team lead configures which capabilities each role has (stored on the Team
// entity as `role_permissions`). The checker below is used by the UI to gate
// actions; the team lead always has full access.

export const PERMISSION_CATALOG = [
  { key: "view_team_data", label: "View team data & activity", group: "Team", description: "See other members, the activity log, and team AI data." },
  { key: "manage_contacts", label: "Create & edit contacts", group: "CRM", description: "Add and update contact records." },
  { key: "delete_contacts", label: "Delete contacts", group: "CRM", description: "Permanently remove contact records." },
  { key: "manage_pipeline", label: "Manage pipeline & deals", group: "CRM", description: "Move and edit opportunities on the Kanban board." },
  { key: "send_campaigns", label: "Send email campaigns", group: "Marketing", description: "Use email templates and send to contacts." },
  { key: "manage_automations", label: "Build & edit workflows", group: "Marketing", description: "Create and modify automations." },
  { key: "manage_listings", label: "Manage listings & reviews", group: "Marketing", description: "Business listings, reviews, and review requests." },
  { key: "manage_media", label: "Manage media & files", group: "Content", description: "Upload and organize the shared media library." },
  { key: "view_analytics", label: "View analytics", group: "Reporting", description: "Deck and dashboard analytics." },
  { key: "manage_team", label: "Manage team (invite, roles, remove)", group: "Admin", description: "Invite members, change roles, and remove members." },
];

export const TEAM_ROLES = [
  { value: "team_member", label: "Team Member" },
  { value: "team_captain", label: "Team Captain" },
  { value: "team_leader", label: "Team Leader" },
  { value: "admin", label: "Admin" },
];

export const DEFAULT_ROLE_PERMISSIONS = {
  team_member: ["view_team_data", "manage_contacts", "manage_pipeline", "view_analytics"],
  team_captain: ["view_team_data", "manage_contacts", "manage_pipeline", "send_campaigns", "manage_automations", "view_analytics"],
  team_leader: ["view_team_data", "manage_contacts", "delete_contacts", "manage_pipeline", "send_campaigns", "manage_automations", "manage_listings", "manage_media", "view_analytics"],
  admin: PERMISSION_CATALOG.map((p) => p.key),
};

// Returns the effective permission map for a team (saved config or defaults).
export function getRolePermissions(team) {
  if (team?.role_permissions && Object.keys(team.role_permissions).length) {
    return { ...DEFAULT_ROLE_PERMISSIONS, ...team.role_permissions };
  }
  return DEFAULT_ROLE_PERMISSIONS;
}

// True if the current user may perform `permission` within `team`.
export function hasPermission(user, team, permission) {
  if (!user || !team) return false;
  if (team.team_lead_id === user.id) return true;
  const perms = getRolePermissions(team);
  const role = user.role || "team_member";
  const list = perms[role] || perms["team_member"] || [];
  return list.includes(permission);
}