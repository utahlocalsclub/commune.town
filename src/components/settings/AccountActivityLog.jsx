import { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Download, ChevronLeft, ChevronRight, Activity as ActivityIcon } from "lucide-react";

const PAGE_SIZE = 25;
const TYPE_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'email', label: 'Email' },
  { value: 'call', label: 'Call' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'task', label: 'Task' },
  { value: 'automation', label: 'Automation' },
];

export default function AccountActivityLog() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [type, setType] = useState("all");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("accountActivityLog", { action: "list", page, pageSize: PAGE_SIZE, startDate, endDate, type });
      setItems(res.data?.items || []);
      setTotal(res.data?.total || 0);
      setHasMore(res.data?.hasMore || false);
    } catch { setItems([]); }
    finally { setLoading(false); }
  }, [page, startDate, endDate, type]);

  useEffect(() => { load(); }, [load]);

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await base44.functions.invoke("accountActivityLog", { action: "export", startDate, endDate, type });
      const csv = res.data?.csv || "";
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `activity-log-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { /* ignore */ }
    finally { setExporting(false); }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="bg-card rounded-2xl p-5 border border-border shadow-sm space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h3 className="font-syne font-bold text-base flex items-center gap-2"><ActivityIcon className="w-4 h-4 text-primary" /> Activity &amp; Automation Log</h3>
          <p className="text-xs text-muted-foreground mt-0.5">Every activity and automation run, paginated — download any date range as CSV.</p>
        </div>
        <button onClick={handleExport} disabled={exporting || total === 0} className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border border-border hover:bg-muted disabled:opacity-50">
          {exporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <input type="date" value={startDate} onChange={e => { setStartDate(e.target.value); setPage(1); }} className="px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />
        <span className="text-xs text-muted-foreground">to</span>
        <input type="date" value={endDate} onChange={e => { setEndDate(e.target.value); setPage(1); }} className="px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs" />
        <select value={type} onChange={e => { setType(e.target.value); setPage(1); }} className="px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs">
          {TYPE_FILTERS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <span className="text-xs text-muted-foreground ml-auto">{total.toLocaleString()} records</span>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">No records for this filter.</p>
      ) : (
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm min-w-[640px]">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground uppercase">
                <th className="py-2 px-2 font-semibold">Date</th>
                <th className="py-2 px-2 font-semibold">Category</th>
                <th className="py-2 px-2 font-semibold">Type</th>
                <th className="py-2 px-2 font-semibold">Title</th>
                <th className="py-2 px-2 font-semibold">Contact</th>
                <th className="py-2 px-2 font-semibold">Who</th>
                <th className="py-2 px-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i} className="border-b border-border/50 hover:bg-muted/30">
                  <td className="py-2 px-2 text-xs text-muted-foreground whitespace-nowrap">{it.date ? new Date(it.date).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '—'}</td>
                  <td className="py-2 px-2"><span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${it.category === 'Automation' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' : 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'}`}>{it.category}</span></td>
                  <td className="py-2 px-2 text-xs capitalize">{it.type}</td>
                  <td className="py-2 px-2 font-medium max-w-xs truncate" title={it.title}>{it.title}</td>
                  <td className="py-2 px-2 text-xs text-muted-foreground max-w-32 truncate">{it.contact || '—'}</td>
                  <td className="py-2 px-2 text-xs text-muted-foreground max-w-32 truncate" title={it.owner}>{it.owner || '—'}</td>
                  <td className="py-2 px-2 text-xs text-muted-foreground capitalize">{it.status || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination */}
      {!loading && total > 0 && (
        <div className="flex items-center justify-between flex-wrap gap-2">
          <p className="text-xs text-muted-foreground">Page {page} of {totalPages}</p>
          <div className="flex items-center gap-1">
            <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-border hover:bg-muted disabled:opacity-40">
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button onClick={() => setPage(p => p + 1)} disabled={!hasMore} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border border-border hover:bg-muted disabled:opacity-40">
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}