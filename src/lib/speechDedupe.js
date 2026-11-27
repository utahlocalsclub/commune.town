// Shared speech-repeat guard. On phones (and in noisy rooms), Chrome's
// speech recognition re-issues the same phrase over and over — identical
// finals, fragments, or slight variations — especially across Wi-Fi ↔
// cellular switches. This compares candidates against recently captured
// phrases AFTER normalization so repeats are dropped before they ever
// reach the transcript or get sent to the AI.

const norm = (s) => (s || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

// True when two normalized phrases are identical or one is a substantial
// fragment of the other (tiny overlaps like a shared word don't count).
const isFragment = (a, b) => {
  if (a === b) return true;
  if (!a || !b) return false;
  const [shorter, longer] = a.length < b.length ? [a, b] : [b, a];
  return longer.includes(shorter) && shorter.length >= longer.length * 0.5;
};

// Rolling window of recently captured phrases.
export const makeRecentCapture = () => ({ items: [] });

// Record a phrase as captured.
export const rememberCapture = (rec, text, now = Date.now()) => {
  rec.items.unshift({ text: norm(text), at: now });
  rec.items = rec.items.slice(0, 4);
};

// True when the candidate is a repeat of something captured recently
// (within windowMs): identical, or a substantial fragment of it either way.
export const isLikelyRepeat = (rec, candidate, { windowMs = 30000 } = {}) => {
  const n = norm(candidate);
  if (n.length < 2) return true; // pure noise — drop
  const now = Date.now();
  for (const it of rec.items) {
    if (!it.text || now - it.at > windowMs) continue;
    if (isFragment(it.text, n)) return true;
  }
  return false;
};