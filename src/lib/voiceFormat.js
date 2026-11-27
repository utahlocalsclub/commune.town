// formatVoiceNotes — turns a raw voice transcript into clean, bulleted notes
// with a context emoji prefix per line, so dictated notes read clearly in any
// notes field. Pure local formatting (no AI call), runs instantly.

const EMOJI_RULES = [
  { re: /\b(call|phone|ring|dial|reach(?:ed)?|hung up|voicemail|left a message)\b/i, e: "📞" },
  { re: /\b(meet(?:ing)?|schedule|appointment|calendar|book)\b/i, e: "📅" },
  { re: /\b(email|e-mail|inbox|reply|respond|sent a (?:message|note))\b/i, e: "📧" },
  { re: /\b(text|sms|whatsapp|message)\b/i, e: "💬" },
  { re: /\b(follow[\s-]?up|followup|call back|callback|check in)\b/i, e: "🔔" },
  { re: /\b(interested|want|would like|on board|agree(?:d)?|yes)\b/i, e: "✅" },
  { re: /\b(not interested|no thanks|decline|pass|reject|not a (?:good )?fit)\b/i, e: "❌" },
  { re: /\b(price|pricing|cost|budget|dollar|\$|quote|proposal|estimate)\b/i, e: "💰" },
  { re: /\b(demo|show|present(?:ation)?|walkthrough|deck|slides?)\b/i, e: "🎥" },
  { re: /\b(urgent|important|asap|priority|deadline|due)\b/i, e: "⚠️" },
  { re: /\b(note(?:s)?|remember|reminder|keep in mind|don't forget)\b/i, e: "📝" },
  { re: /\b(decision|decided|next step|action item|to-?do|task)\b/i, e: "🎯" },
  { re: /\b(contract|sign(?:ed)?|agreement|terms|deal|proposal sent)\b/i, e: "📄" },
  { re: /\b(team|colleague|partner|manager|boss|owner|client)\b/i, e: "👥" },
  { re: /\b(idea|thought|maybe|consider|option)\b/i, e: "💡" },
  { re: /\b(budget|afford|can't afford|too expensive|expensive)\b/i, e: "💸" },
];

function pickEmoji(text) {
  for (const r of EMOJI_RULES) if (r.re.test(text)) return r.e;
  return "•";
}

export function formatVoiceNotes(raw) {
  if (!raw || !raw.trim()) return "";
  // Split on sentence enders, newlines, and common spoken connectors
  const parts = raw
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+|\n+|\band then\b|\bthen\b|\balso\b|\bnext\b|\bplus\b/i)
    .map(s => s.trim().replace(/^[,;:\s]+/, "").replace(/[.!?]+$/, ""))
    .filter(s => s.length > 1);
  if (parts.length === 0) return "";
  return parts.map(p => `${pickEmoji(p)} ${p}`).join("\n");
}