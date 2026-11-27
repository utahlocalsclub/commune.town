// Naomi (and other agents) can ask the APP to do things a chat model can't:
// navigate pages, start a phone call, open the Communication Hub. The agent
// ends its reply with a directive like:
//   [[NAOMI:{"action":"navigate","path":"/calendar"}]]
// Chat surfaces strip directives from the displayed/spoken text and run them
// here. Execution is deduped for a short window because the hub chat and the
// floating phone subscribe to the SAME conversation and both would fire.

const DIRECTIVE_RE = /\[\[NAOMI:\s*(\{[\s\S]*?\})\s*\]\]/g;

// Routes Naomi is allowed to open (whitelist — anything else is ignored).
const ROUTES = [
  "/dashboard", "/activities", "/today", "/planner", "/todos",
  "/decks", "/slide-links", "/analytics",
  "/accounts", "/contacts", "/crm", "/kanban", "/call-list", "/email-templates",
  "/calendar", "/automations", "/ai", "/ai-tasks", "/groups",
  "/team", "/team-chat", "/media-library", "/tracking-data", "/taxes",
  "/social", "/forms", "/documents", "/listings", "/meta-ads",
  "/settings", "/profile", "/add-lead",
];

const DEDUPE_MS = 15000;
const execLog = new Map(); // directive JSON -> last executed timestamp

function isValidPath(path) {
  if (typeof path !== "string" || !path.startsWith("/")) return false;
  return ROUTES.includes(path.split("?")[0]);
}

/** Strip directives out of text meant for display or speech-to-text. */
export function cleanForDisplay(text) {
  return String(text || "")
    .replace(DIRECTIVE_RE, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Split agent text into displayable text + parsed directives. */
export function parseDirectives(text) {
  const directives = [];
  const cleanText = String(text || "")
    .replace(DIRECTIVE_RE, (_, json) => {
      try { directives.push(JSON.parse(json)); } catch {}
      return "";
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { cleanText, directives };
}

function labelFor(d) {
  switch (d?.action) {
    case "navigate": return "Opening page";
    case "open_contact": return "Opening contact card";
    case "call": return `Calling ${d.phone}`;
    case "open_hub": return "Opening Communication Hub";
    case "close_hub": return "Closing Communication Hub";
    case "compose_email": return "Opening email draft";
    case "switch_agent": return "Switching AI";
    case "add_agent": return `Adding ${d.agent} to the call`;
    case "remove_agent": return `Removing ${d.agent} from the call`;
    case "video_on": return "Turning on my video";
    case "video_off": return "Turning off my video";
    default: return "";
  }
}

/**
 * Run directives. Safe to call from multiple chat surfaces at once — each
 * directive executes once per DEDUPE_MS window. Returns short labels for
 * voice/visual feedback.
 */
export function executeDirectives(directives) {
  const labels = [];
  const now = Date.now();
  if (execLog.size > 100) {
    for (const [k, t] of execLog) if (now - t > 60000) execLog.delete(k);
  }
  for (const d of (directives || [])) {
    if (!d || typeof d !== "object" || !d.action) continue;
    const key = JSON.stringify(d);
    const last = execLog.get(key) || 0;
    const alreadyRan = now - last < DEDUPE_MS;
    if (!alreadyRan) {
      execLog.set(key, now);
      try {
        if (d.action === "navigate" && isValidPath(d.path)) {
          window.dispatchEvent(new CustomEvent("agent-navigate", { detail: { path: d.path } }));
        } else if (d.action === "open_contact" && d.contactId) {
          window.dispatchEvent(new CustomEvent("agent-navigate", { detail: { path: `/add-lead?id=${d.contactId}` } }));
        } else if (d.action === "call" && d.phone) {
          const digits = String(d.phone).replace(/[^\d+]/g, "");
          window.open(`tel:${digits}`, "_blank");
          // Voice-initiated tel: handoffs get blocked without a user click —
          // also show the on-screen call bar with a real button, so a call
          // ALWAYS has a visible, clickable way to happen. contactId lets the
          // bar offer call recording + notes on the right contact card.
          window.dispatchEvent(new CustomEvent("agent-call", { detail: { phone: digits, contactId: d.contactId || null } }));
        } else if (d.action === "open_hub") {
          window.dispatchEvent(new CustomEvent("open-hub", { detail: { tab: d.tab || "email", contactId: d.contactId || null } }));
        } else if (d.action === "compose_email") {
          window.dispatchEvent(new CustomEvent("open-hub", { detail: { tab: "email", contactId: d.contactId || null, composeDraft: { to: d.to || "", subject: d.subject || "", body: d.body || "" } } }));
        } else if (d.action === "switch_agent" && d.agent) {
          window.dispatchEvent(new CustomEvent("voice-switch-agent", { detail: { agent: d.agent } }));
        } else if (d.action === "add_agent" && d.agent) {
          window.dispatchEvent(new CustomEvent("voice-add-agent", { detail: { agent: d.agent } }));
        } else if (d.action === "remove_agent" && d.agent) {
          window.dispatchEvent(new CustomEvent("voice-remove-agent", { detail: { agent: d.agent } }));
        } else if (d.action === "video_on") {
          // "Turn on your video" — the live call switches to the AI's video
          // (Video Chat Media studio clips first, then profile videos/photos).
          window.dispatchEvent(new CustomEvent("voice-video-on"));
        } else if (d.action === "video_off") {
          window.dispatchEvent(new CustomEvent("voice-video-off"));
        } else if (d.action === "close_hub") {
          window.dispatchEvent(new CustomEvent("close-hub"));
        } else {
          continue;
        }
      } catch (e) { console.error("Agent directive failed:", e); }
    }
    labels.push(labelFor(d));
  }
  return labels;
}