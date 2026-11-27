import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { invokeSignedUrl } from "@/lib/aiBackend";

// Private media — files uploaded with UploadPrivateFile have NO public URL.
// They render and play through short-lived signed links, so an AI's photos,
// videos, and documents follow the AI's access rules instead of being
// reachable by anyone holding a link. Legacy public URLs (older records)
// pass straight through unchanged.

const cache = new Map(); // file_uri -> { url, expires }
const TTL_SECONDS = 24 * 60 * 60; // re-sign once a day per file

const isPublicUrl = (uri) => /^https?:\/\//i.test(String(uri || ""));

/** Resolve a stored file reference to a URL the browser can load.
 *  Public URLs return as-is; private file_uris get a signed link. */
export async function resolveMediaUrl(uri) {
  const u = String(uri || "");
  if (!u || isPublicUrl(u)) return u;
  const hit = cache.get(u);
  if (hit && hit.expires > Date.now() + 60000) return hit.url;
  try {
    const res = await invokeSignedUrl({ file_uri: u, expires_in: TTL_SECONDS });
    const url = res?.signed_url || res?.url;
    if (url) {
      cache.set(u, { url, expires: Date.now() + TTL_SECONDS * 1000 });
      return url;
    }
  } catch {}
  return u; // fall back to the raw value (legacy public URL)
}

/** React hook — the loadable URL for one stored media reference (or null
 *  while a private link is being signed). */
export function useSignedUrl(uri) {
  const [url, setUrl] = useState(() => (isPublicUrl(uri) ? uri : null));
  useEffect(() => {
    let dead = false;
    if (!uri) { setUrl(null); return; }
    if (isPublicUrl(uri)) { setUrl(uri); return; }
    resolveMediaUrl(uri).then(u => { if (!dead) setUrl(u); });
    return () => { dead = true; };
  }, [uri]);
  return url;
}