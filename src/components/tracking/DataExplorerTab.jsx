import { useState, useEffect, useMemo } from "react";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Search, ChevronUp, ChevronDown, Database } from "lucide-react";

const ENTITY_OPTIONS = [
  "Contact", "Account", "Opportunity", "Lead", "CRMLead",
  "Activity", "CalendarEvent", "TodoItem", "EmailTemplate",
  "CallListGroup", "ContactGroup", "KanbanCard", "Deck",
  "Automation", "Conversation", "CustomAgent", "AuditLog",
  "Team", "DirectMessage", "SaleType", "AgentTraining", "Referral",
];

function formatValue(val) {
  if (val === null || val === undefined) return "—";
  if (typeof val === "boolean") return val ? "✓" : "✗";
  if (typeof val === "object") return JSON.stringify(val).slice(0, 80) + (JSON.stringify(val).length > 80 ? "…" : "");
  if (typeof val === "string" && val.match(/^\d{4}-\d{2}-\d{2}/)) {
    const d = new Date(val);
    if (!isNaN(d)) return d.toLocaleDateString();
  }
  return String(val).slice(0, 100);
}

export default function DataExplorerTab() {
  const ws = useWorkspaceEntities();
  const [entity, setEntity] = useState("Contact");
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("desc");

  useEffect(() => {
    const fetchRecords = async () => {
      setLoading(true);
      setSearch("");
      setSortKey(null);
      try {
        const data = await ws.list(entity, "-updated_date", 200);
        setRecords(data || []);
      } catch { setRecords([]); }
      finally { setLoading(false); }
    };
    fetchRecords();
  }, [entity, ws.isTeamMode]);

  const columns = useMemo(() => {
    if (!records.length) return [];
    const colSet = new Set();
    records.forEach(r => Object.keys(r).forEach(k => {
      if (!["id", "created_date", "updated_date", "created_by_id"].includes(k)) {
        const val = r[k];
        if (val !== null && val !== undefined && typeof val !== "object") colSet.add(k);
      }
    }));
    return ["created_date", ...colSet].slice(0, 12);
  }, [records]);

  const filtered = useMemo(() => {
    let result = records;
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(r => JSON.stringify(r).toLowerCase().includes(q));
    }
    if (sortKey) {
      result = [...result].sort((a, b) => {
        const av = a[sortKey] ?? "";
        const bv = b[sortKey] ?? "";
        let cmp = 0;
        if (typeof av === "number" && typeof bv === "number") cmp = av - bv;
        else cmp = String(av).localeCompare(String(bv));
        return sortDir === "asc" ? cmp : -cmp;
      });
    }
    return result;
  }, [records, search, sortKey, sortDir]);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("desc"); }
  };

  return (
    <div>
      {/* Controls */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-muted-foreground" />
          <select value={entity} onChange={e => setEntity(e.target.value)} className="px-3 py-2 bg-card border border-border rounded-lg text-sm font-medium">
            {ENTITY_OPTIONS.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search records..."
            className="w-full pl-9 pr-3 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
        <span className="text-xs text-muted-foreground">{filtered.length} records</span>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-muted border-t-primary rounded-full animate-spin" /></div>
      ) : records.length === 0 ? (
        <div className="text-center py-12 text-sm text-muted-foreground">No {entity} records found.</div>
      ) : (
        <div className="overflow-x-auto bg-card border border-border rounded-xl">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                {columns.map(col => (
                  <th
                    key={col}
                    onClick={() => toggleSort(col)}
                    className="text-left px-3 py-2.5 font-medium text-muted-foreground cursor-pointer hover:text-foreground whitespace-nowrap"
                  >
                    <span className="flex items-center gap-1">
                      {col}
                      {sortKey === col && (sortDir === "asc" ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.slice(0, 50).map(r => (
                <tr key={r.id} className="border-b border-border/50 hover:bg-muted/20">
                  {columns.map(col => (
                    <td key={col} className="px-3 py-2 text-xs text-foreground/80 max-w-[200px] truncate" title={String(r[col] ?? "")}>
                      {formatValue(r[col])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {filtered.length > 50 && (
        <p className="text-xs text-muted-foreground text-center mt-3">Showing first 50 of {filtered.length} records</p>
      )}
    </div>
  );
}