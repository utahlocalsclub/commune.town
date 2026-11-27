import { Search, AlertCircle, FileCheck2 } from "lucide-react";

const rowTable = (rows, firstCol) => (
  <table className="w-full text-xs">
    <thead>
      <tr className="text-left text-muted-foreground uppercase border-b border-border">
        <th className="px-2 py-1.5">{firstCol}</th>
        <th className="px-2 py-1.5 text-right">Clicks</th>
        <th className="px-2 py-1.5 text-right">Impr.</th>
        <th className="px-2 py-1.5 text-right">Pos.</th>
      </tr>
    </thead>
    <tbody className="divide-y divide-border">
      {rows.map((r, i) => (
        <tr key={i}>
          <td className="px-2 py-1.5 font-medium truncate max-w-[180px]" title={r.key}>{r.key}</td>
          <td className="px-2 py-1.5 text-right">{r.clicks.toLocaleString()}</td>
          <td className="px-2 py-1.5 text-right">{r.impressions.toLocaleString()}</td>
          <td className="px-2 py-1.5 text-right">{typeof r.position === "number" ? r.position.toFixed(1) : "—"}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

export default function SearchConsoleSection({ searchConsole }) {
  const sc = searchConsole;
  return (
    <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
      <h3 className="font-semibold mb-1 flex items-center gap-2"><Search className="w-4 h-4 text-primary" /> Search Visibility — Queries, Indexing &amp; Sitemaps</h3>
      {!sc || sc.error ? (
        <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 dark:bg-amber-900/20 px-3 py-2 rounded-xl mt-2">
          <AlertCircle className="w-4 h-4" /> {sc?.error || "Google Search Console not connected"}
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground mb-3">Reporting on <b className="text-foreground">{sc.site}</b> — last 28 days.</p>
          <div className="grid md:grid-cols-2 gap-5">
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">Top search queries</p>
              {sc.queries.length === 0 ? <p className="text-sm text-muted-foreground">No search data yet.</p> : rowTable(sc.queries, "Query")}
              <p className="text-xs font-semibold uppercase text-muted-foreground mt-4 mb-2">Pages people find in Google (indexing)</p>
              {sc.pages.length === 0 ? <p className="text-sm text-muted-foreground">No indexed pages with impressions yet.</p> : rowTable(sc.pages, "Page")}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-muted-foreground mb-2 flex items-center gap-1.5"><FileCheck2 className="w-3.5 h-3.5" /> Sitemap audit</p>
              {sc.sitemaps.length === 0 ? (
                <p className="text-sm text-muted-foreground">No sitemaps submitted for this site.</p>
              ) : (
                <div className="space-y-1.5">
                  {sc.sitemaps.map((s, i) => {
                    const status = s.errors > 0
                      ? { label: `${s.errors} errors`, cls: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400" }
                      : s.warnings > 0
                        ? { label: `${s.warnings} warnings`, cls: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400" }
                        : s.pending
                          ? { label: "Processing", cls: "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-300" }
                          : { label: "Healthy", cls: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400" };
                    return (
                      <div key={i} className="flex items-center gap-2 text-xs p-2 rounded-lg bg-muted/50">
                        <span className="truncate flex-1 font-medium" title={s.path}>{s.path}</span>
                        {s.lastSubmitted && <span className="text-muted-foreground">{new Date(s.lastSubmitted).toLocaleDateString()}</span>}
                        <span className={`px-2 py-0.5 rounded-full font-medium flex-shrink-0 ${status.cls}`}>{status.label}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}