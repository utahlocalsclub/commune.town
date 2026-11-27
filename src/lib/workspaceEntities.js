import { base44 } from "@/api/base44Client";
import { useWorkspace } from "./WorkspaceContext";

/**
 * Hook that provides workspace-aware entity operations.
 * In "team" mode, queries go through the workspaceQuery backend function
 * which uses the service role to fetch team-scoped data.
 * In "personal" mode, queries use the standard SDK (RLS handles scoping).
 */
export function useWorkspaceEntities() {
  const { isTeamMode, teamId } = useWorkspace();

  const teamQuery = async (action, entityName, params = {}) => {
    const res = await base44.functions.invoke("workspaceQuery", {
      action,
      entity_name: entityName,
      team_id: teamId,
      ...params,
    });
    return res.data?.data || res.data;
  };

  return {
    isTeamMode,
    teamId,

    list: (entityName, sort, limit, skip) => {
      if (isTeamMode) return teamQuery("list", entityName, { sort, limit, skip });
      return base44.entities[entityName].list(sort, limit, skip);
    },

    filter: (entityName, filter, sort, limit) => {
      if (isTeamMode) return teamQuery("filter", entityName, { filter, sort, limit });
      return base44.entities[entityName].filter(filter, sort, limit);
    },

    get: (entityName, id) => {
      if (isTeamMode) return teamQuery("get", entityName, { entity_id: id });
      return base44.entities[entityName].get(id);
    },

    create: (entityName, data) => {
      if (isTeamMode) return teamQuery("create", entityName, { data });
      // In personal mode, no team_id needed — RLS handles ownership
      return base44.entities[entityName].create(data);
    },

    update: (entityName, id, data) => {
      if (isTeamMode) return teamQuery("update", entityName, { entity_id: id, data });
      return base44.entities[entityName].update(id, data);
    },

    delete: (entityName, id) => {
      if (isTeamMode) return teamQuery("delete", entityName, { entity_id: id });
      return base44.entities[entityName].delete(id);
    },
  };
}