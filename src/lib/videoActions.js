import { base44 } from "@/api/base44Client";
import { mediaKind } from "@/lib/agentFiles";
import { resolveMediaUrl } from "@/lib/privateMedia";

export const kindOfUrl = mediaKind;

// Load one AI's video-chat actions (looping scenes + keyword clips) and the
// transition videos between them.
export async function loadVideoActions(agentId) {
  if (!agentId) return { actions: [], transitions: [] };
  try {
    const res = await base44.entities.AgentVideoAction.filter({ agent_id: agentId }, "sort_order", 300);
    const rows = Array.isArray(res) ? res : (res?.items || []);
    // Private clips load through signed links (signed_url), cached per file.
    const signRows = (list) => Promise.all(list.map(async r => ({
      ...r,
      videos: await Promise.all((r.videos || []).map(async v => ({ ...v, signed_url: await resolveMediaUrl(v.url) }))),
    })));
    return {
      actions: await signRows(rows.filter(r => (r.kind || "action") === "action")),
      transitions: await signRows(rows.filter(r => r.kind === "transition")),
    };
  } catch {
    return { actions: [], transitions: [] };
  }
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

function titleTokens(s) {
  return norm(s).split(" ").filter(w => w.length > 2);
}

/**
 * Match what the user said against the AI's recorded clips. Keywords win
 * (the longest, most specific phrase wins), then the clip's title. Returns
 * { action, video, videoIdx } or null when nothing matches.
 */
export function matchVideoIntent(text, actions = []) {
  const t = " " + norm(text) + " ";
  let best = null;
  let bestScore = 0;
  for (const action of actions) {
    (action.videos || []).forEach((video, videoIdx) => {
      const phrases = [...(video.keywords || []).map(norm), norm(video.name)].filter(k => k.length >= 3);
      for (const p of phrases) {
        if (t.includes(" " + p) || t.includes(p + " ")) {
          if (p.length > bestScore) { bestScore = p.length; best = { action, video, videoIdx }; }
        }
      }
      if (!best || best.action !== action) {
        // No keyword hit — a title with most of its words spoken still counts
        // ("read me green eggs and ham" → "Green Eggs And Ham").
        const toks = titleTokens(video.name);
        if (toks.length >= 2) {
          const hits = toks.filter(w => t.includes(" " + w + " ")).length;
          if (hits / toks.length >= 0.6) best = { action, video, videoIdx };
        }
      }
    });
  }
  return best;
}