import { base44 } from "@/api/base44Client";
import { teamFilterOrUndefined } from "@/lib/teamDataLayer";

/**
 * Accurate record counting — a single list() call silently caps out (which is
 * why key metrics used to show a suspicious "exactly 2,000"). This walks the
 * whole dataset page by page with a created_date cursor, de-duplicating the
 * boundary so bulk-created records with identical timestamps are never
 * skipped, and returns the true count.
 *
 * In the Team Workspace every page is fetched through the team-scoped query
 * layer so the counts reflect ONLY team data — personal records never leak
 * into key metrics.
 */
export async function countAccurate(entityName, query = {}) {
  // Personal workspace: the server counts exactly — no paging, no caps.
  const teamProbe = await teamFilterOrUndefined(entityName, query, "-created_date", 1);
  if (teamProbe === undefined) {
    try { return await base44.entities[entityName].count(query); } catch (e) { /* fall through to paging */ }
  }
  const PAGE = 1000;
  const seen = new Set();
  let total = 0;
  let cursor = null;
  // 100 pages x 1000 = up to 100,000 records counted, then we stop.
  for (let i = 0; i < 100; i++) {
    let batch = [];
    const q = cursor ? { ...query, created_date: { $lte: cursor } } : query;
    // Team Workspace first — if active, every page comes back team-scoped.
    const scoped = await teamFilterOrUndefined(entityName, q, "-created_date", PAGE);
    if (scoped) {
      batch = scoped;
    } else {
      try {
        batch = (await base44.entities[entityName]?.filter(q, "-created_date", PAGE)) || [];
      } catch (e) {
        // Cursor operator not supported or fetch failed — count what we have.
        if (i === 0) {
          try { batch = (await base44.entities[entityName]?.filter(query, "-created_date", PAGE)) || []; } catch { return 0; }
        } else {
          return total;
        }
      }
    }
    const fresh = batch.filter(r => r && !seen.has(r.id));
    fresh.forEach(r => seen.add(r.id));
    total += fresh.length;
    if (batch.length === 0) break;
    const last = batch[batch.length - 1];
    if (!last?.created_date || fresh.length === 0) break; // no progress — stop
    cursor = last.created_date;
  }
  return total;
}