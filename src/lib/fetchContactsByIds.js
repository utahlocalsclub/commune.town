// Fetch exactly the contacts with these ids.
// A bulk list() capped at 2000 records silently dropped list members once a
// workspace passed 2000 contacts — lists "pulled up" missing people (or
// none at all). Chunked $in queries return every member no matter how big
// the workspace grows.
export async function fetchContactsByIds(ws, ids) {
  const out = [];
  const all = ids || [];
  const CHUNK = 200;
  for (let i = 0; i < all.length; i += CHUNK) {
    const chunk = all.slice(i, i + CHUNK);
    if (!chunk.length) continue;
    // One retry per chunk — a single dropped chunk silently removed list
    // members and shifted everyone's position on the list.
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await ws.filter("Contact", { id: { $in: chunk } }, "-updated_date", chunk.length);
        (Array.isArray(res) ? res : res?.items || []).forEach(c => out.push(c));
        break;
      } catch (e) {
        console.error("Loading list contacts failed:", e);
      }
    }
  }
  return out;
}