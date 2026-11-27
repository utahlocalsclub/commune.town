import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { base44 } from "@/api/base44Client";

const WorkspaceContext = createContext(null);

export function WorkspaceProvider({ children }) {
  const [workspace, setWorkspace] = useState(() => localStorage.getItem("active_workspace") || "personal");
  const [team, setTeam] = useState(null);

  const teamRef = useRef(null);

  // Keep the ACTIVE WORKSPACE on the user record so backend functions can
  // resolve team context server-side (who is acting, in which workspace).
  const persistWorkspace = useCallback((ws, teamId) => {
    base44.auth.updateMe({
      active_workspace: ws === "team" ? "team" : "personal",
      active_team_id: ws === "team" ? (teamId || null) : null,
    }).catch(() => {});
  }, []);

  useEffect(() => {
    base44.functions.invoke("teamManagement", { action: "get_my_team" })
      .then(res => {
        const t = res.data?.team || null;
        teamRef.current = t;
        setTeam(t);
        // The data layer (lib/teamDataLayer.js) reads this key to scope every
        // entity query to the team while the Team Workspace is active.
        try {
          if (t) localStorage.setItem("active_team_id", t.id);
          else localStorage.removeItem("active_team_id");
        } catch {}
        // Sync the stored workspace to the user record (covers fresh logins
        // and cross-tab switches) so the backend always knows the scope.
        persistWorkspace(t ? (localStorage.getItem("active_workspace") || "personal") : "personal", t?.id || null);
      })
      .catch(() => { persistWorkspace("personal", null); });
  }, [persistWorkspace]);

  const switchWorkspace = useCallback((ws) => {
    setWorkspace(ws);
    localStorage.setItem("active_workspace", ws);
    persistWorkspace(ws, teamRef.current?.id);
    try {
      if (ws === "team" && teamRef.current?.id) localStorage.setItem("active_team_id", teamRef.current.id);
      else if (ws !== "team") localStorage.removeItem("active_team_id");
    } catch {}
    // Broadcast so other tabs/components update
    window.dispatchEvent(new CustomEvent("workspace-changed", { detail: ws }));
  }, [persistWorkspace]);

  const renameTeam = useCallback(async (newName) => {
    if (!team?.id || !newName?.trim()) return;
    try {
      await base44.entities.Team.update(team.id, { name: newName.trim() });
      setTeam({ ...team, name: newName.trim() });
    } catch (e) { console.error("Rename team failed:", e); }
  }, [team]);

  // Listen for cross-tab changes
  useEffect(() => {
    const handler = (e) => {
      if (e.key === "active_workspace") {
        setWorkspace(e.newValue || "personal");
      }
    };
    window.addEventListener("storage", handler);
    return () => window.removeEventListener("storage", handler);
  }, []);

  const isTeamMode = workspace === "team" && !!team?.id;
  const teamId = isTeamMode ? team.id : null;

  return (
    <WorkspaceContext.Provider value={{ workspace, team, teamId, isTeamMode, switchWorkspace, renameTeam }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) return { workspace: "personal", team: null, teamId: null, isTeamMode: false, switchWorkspace: () => {} };
  return ctx;
}