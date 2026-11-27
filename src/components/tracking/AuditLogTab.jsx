import { useState, useEffect, useMemo } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Search, Filter } from "lucide-react";

export default function AuditLogTab() {
  const ws = useWorkspaceEntities();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("all");
  const [entityFilter, setEntityFilter] = useState("all");

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const data = await ws.list("AuditLog", "-created_date", 500);
        setLogs(data || []);
      } catch { /* silent */ }
      finally { setLoading(false); }
    };
    fetchLogs();
  }, [ws.isTeamMode]);

  const actions = useMemo(() => [...new Set(logs.map(l => l.action).filter(Boolean))].sort(), [logs]);
  const entityTypes = useMemo(() => [...new Set(logs.map(l => l.entity_type).filter(Boolean))].sort(), [logs]);

  const filtered = useMemo(() => {
    return logs.filter(l => {
      if (actionFilter !== "all" && l.action !== actionFilter) return false;
      if (entityFilter !== "all" && l.entity_type !== entityFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        const text = [l.user_name, l.user_email, l.action, l.entity_name, l.details, l.entity_type].filter(Boolean).join(" ").toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });
  }, [logs, search, actionFilter, entityFilter]);

  if (loading) return <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>;

  return (
    <div>
      {/* Filters */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search logs..."
            className="w-full pl-9 pr-3 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <select value={actionFilter} onChange={e => setActionFilter(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm">
          <option value="all">All Actions</option>
          {actions.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <select value={entityFilter} onChange={e => setEntityFilter(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm">
          <option value="all">All Entities</option>
          {entityTypes.map(e => <option key={e} value={e}>{e}</option>)}
        </select>
        <span className="text-xs text-muted-foreground">{filtered.length} logs</span>
      </div>

      {/* Table */}
      <div className="overflow-x-auto bg-card border border-border rounded-xl">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Time</th>
              <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">User</th>
              <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Action</th>
              <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Entity</th>
              <th className="text-left px-4 py-2.5 font-medium text-muted-foreground">Details</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 && (
              <tr><td colSpan={5} className="text-center py-8 text-muted-foreground">No logs found.</td></tr>
            )}
            {filtered.slice(0, 100).map(log => (
              <tr key={log.id} className="border-b border-border/50 hover:bg-muted/20">
                <td className="px-4 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                  {log.created_date ? new Date(log.created_date).toLocaleString() : "—"}
                </td>
                <td className="px-4 py-2.5 text-xs">{log.user_name || log.user_email || "—"}</td>
                <td className="px-4 py-2.5">
                  <span className="text-xs px-2 py-0.5 bg-primary/10 text-primary rounded font-medium">{log.action || "—"}</span>
                </td>
                <td className="px-4 py-2.5 text-xs">{log.entity_type || "—"}{log.entity_name ? ` · ${log.entity_name}` : ""}</td>
                <td className="px-4 py-2.5 text-xs text-muted-foreground max-w-md truncate">{log.details || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {filtered.length > 100 && (
        <p className="text-xs text-muted-foreground text-center mt-3">Showing first 100 of {filtered.length} logs</p>
      )}
    </div>
  );
}