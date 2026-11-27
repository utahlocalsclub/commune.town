// One source of truth for whether the live voice session is ON AIR (the mic
// is actually listening). The sidebar badge and the voice phone both read
// this, so "ON AIR" always means the mic is live — never just "the phone
// window happens to be open".
let onAir = false;
const listeners = new Set();

export const getVoiceOnAir = () => onAir;

export const setVoiceOnAir = (v) => {
  onAir = !!v;
  listeners.forEach(l => l(onAir));
};

// Subscribe for badge updates; called once immediately with the current state.
export const subscribeVoiceOnAir = (l) => {
  listeners.add(l);
  l(onAir);
  return () => listeners.delete(l);
};

// ── Mic ownership lock ─────────────────────────────────────────────────────
// ONLY ONE AI listens at a time. A surface claims the mic when it starts
// capturing and releases it when it fully stops; any other surface (a second
// voice session, dictation, call notes) that tries to RESUME while someone
// else owns the mic stays paused instead — so two AIs can never both be
// listening (and both answering) at once.
let micOwner = null;
export const claimMic = (token) => { micOwner = token; };
export const releaseMic = (token) => { if (micOwner === token) micOwner = null; };
export const ownsMic = (token) => micOwner === null || micOwner === token;