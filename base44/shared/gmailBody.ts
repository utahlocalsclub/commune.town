// Shared Gmail payload helpers — used by gmailInbox and autonomyEngine.
// Extracts header values and the text/html body out of a Gmail message payload.

export function b64urlDecode(s) {
  if (!s) return '';
  const base64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + (4 - (base64.length % 4)) % 4, '=');
  try {
    const bin = atob(padded);
    // Convert binary string to UTF-8
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  } catch (e) {
    return bin;
  }
}

export function getHeader(payload, name) {
  const h = (payload?.headers || []).find(x => x.name.toLowerCase() === name.toLowerCase());
  return h ? h.value : '';
}

export function extractBody(payload) {
  if (!payload) return { text: '', html: '' };
  let text = '', html = '';
  if (payload.body?.data) {
    const mime = payload.mimeType || '';
    if (mime === 'text/plain') text += b64urlDecode(payload.body.data);
    else if (mime === 'text/html') html += b64urlDecode(payload.body.data);
  }
  if (payload.parts) {
    for (const p of payload.parts) {
      const m = p.mimeType || '';
      if (m === 'text/plain' && p.body?.data) text += b64urlDecode(p.body.data);
      else if (m === 'text/html' && p.body?.data) html += b64urlDecode(p.body.data);
      else if (p.parts) {
        const sub = extractBody(p);
        text += sub.text; html += sub.html;
      }
    }
  }
  return { text, html };
}