// Shared Gmail message helpers used by gmailSentCleanup, dailyEmailSweep,
// and triageEmail — header extraction and sender-address parsing.
export function getHeader(payload, name) {
  const h = (payload?.headers || []).find(x => (x.name || '').toLowerCase() === name.toLowerCase());
  return h ? h.value : '';
}

export function emailOf(header) {
  const m = String(header || '').match(/<([^>]+)>/);
  return (m ? m[1] : String(header || '')).trim().toLowerCase();
}