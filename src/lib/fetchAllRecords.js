import { base44 } from "@/api/base44Client";
import { retryOn429 } from "@/lib/entityRetry";
import { teamFilterOrUndefined } from "@/lib/teamDataLayer";

// Every record of an entity, page by page. A single list() call silently
// stops at a cap (1,000 / 2,000), which made the dashboard under-report.
export async function fetchAllRecords(entityName, query = {}, sort = "-created_date") {
  const scoped = await teamFilterOrUndefined(entityName, query, sort, 10000);
  if (scoped) return scoped;
  const entity = base44.entities[entityName];
  const hasQuery = query && Object.keys(query).length > 0;
  const out = [];
  let cursor;
  do {
    const opts = { sort, limit: 1000, ...(cursor ? { cursor } : {}) };
    const page = await retryOn429(() => (hasQuery ? entity.filter(query, opts) : entity.list(opts)));
    out.push(...(page.items || []));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  return out;
}