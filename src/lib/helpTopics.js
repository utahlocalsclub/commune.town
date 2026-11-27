import { ROUTE_INFO } from "@/lib/featureDescriptions";

// Plain-language help for buttons, toggles, and tabs across the site.
// short = hover tooltip; long = tutorial mode (hover + first click);
// where = where the related setting lives.
export const HELP_TOPICS = {
  "next call": { short: "Counts this contact as called and moves to the next one.", long: "Next Call means you called this person. It logs the call, lets you pick what happened (spoke to, voicemail, etc.), fires any 'Any Call Made' workflows like the after-call email, and moves you to the next contact.", where: "Workflows → trigger 'Call Session — Any Call Made'" },
  "skip": { short: "Passes over this contact without counting a call.", long: "Skip moves to the next contact WITHOUT counting a call or firing any workflows. At the end of the list you'll see everyone you skipped and can remove them before round two." },
  "previous": { short: "Go back to the previous contact.", long: "Goes back one contact on the list. Nothing is undone — it just lets you look at or re-work the last person." },
  "outcome": { short: "Record what happened on this call.", long: "Opens the outcome box so you can mark Spoke To, Left VM, Left Msg, Sent Text, Comm Error, Not Interested, and more. You can pick several at once." },
  "pause": { short: "Pause the session timer.", long: "Stops the call timer while you take a break. Add a reason if you like — paused time isn't counted against your call stats." },
  "resume": { short: "Pick up where you left off.", long: "Restarts the timer and continues the session on the same contact." },
  "end session": { short: "Save and close this calling session.", long: "Saves your exact spot on the list and closes the session. Next time you open the list, you land on the same person." },
  "upload recording": { short: "Upload or record a call for AI notes.", long: "Record or upload the call audio. The AI transcribes it and writes a call breakdown that's saved to the contact's activity." },
  "spoke to": { short: "You talked with this person.", long: "Logs that you spoke to the contact, adds to their Spoke To count, and fires any 'Spoke To' workflows.", where: "Workflows → trigger 'Call Session — Spoke To'" },
  "left vm": { short: "You left a voicemail.", long: "Logs a voicemail and fires your 'Left Voicemail' workflows. If you don't have one, the 'Call List: VM' email template is sent instead (when the contact has an email).", where: "Workflows → trigger 'Left Voicemail'" },
  "left msg": { short: "You left a message with someone.", long: "Logs that you left a message with a person (not a machine) and adds to the contact's Left Message count." },
  "sent text": { short: "You texted this contact.", long: "Logs a text message on the contact and adds to their Texts Sent count." },
  "comm error": { short: "Wrong number or the call didn't connect.", long: "Marks a communication error (bad number, disconnected, etc.). The contact is tagged Comm Error and left out of future call lists by default." },
  "not interested": { short: "They said no — stop contacting them.", long: "Tags the contact Not Interested, moves them to Lost, and removes them from every active call list and workflow." },
  "not a good fit": { short: "Not a fit — stop contacting them.", long: "Tags the contact Not a Good Fit, moves them to Lost, and removes them from every active call list and workflow." },
  "run a workflow": { short: "Start a workflow for this contact.", long: "Enrolls the contact in one of your workflows by hand, right from the call." },
  "call back": { short: "Schedule a callback.", long: "Books a callback date and time on the contact. If they're not in a pipeline yet, they're added to Qualified." },
  "speed run": { short: "Auto-dial and auto-search each contact.", long: "When on, each Next Call automatically dials the next contact and opens their Google search so you can go fast." },
  "auto-sync google data": { short: "Fill missing details from Google.", long: "Contacts not synced in 6 months get their empty fields (email, rating, address…) filled in from Google as they come up." },
  "computer": { short: "Desktop layout.", long: "Switches the session to the full desktop layout with all stats visible." },
  "tablet": { short: "Tablet layout.", long: "Switches to a touch-friendly layout with big buttons." },
  "phone": { short: "Phone layout.", long: "Switches to the compact phone layout with Next Call pinned at the top." },
  "remove": { short: "Remove the checked contacts.", long: "Takes the checked skipped contacts off this call list so they don't come up in the next round." },
  "keep all": { short: "Keep everyone on the list.", long: "Leaves the list as it is — skipped contacts will come up again next round." },
  "tutorial mode": { short: "Turn the tutorial helper on or off.", long: "When on, every button explains itself the first time you click it, hover tips get longer, and a box pops up whenever something automatic happens — with a switch to change that setting right there.", where: "Profile menu → Tutorial Mode" },
  "tutorial": { short: "Open the page tour.", long: "Starts a guided tour of the page you're on. Turn on Tutorial Mode in your profile menu to get help everywhere." },
  "compose": { short: "Write a new email.", long: "Opens the email composer. Emails send from your connected Gmail and log on the contact." },
  "sync with google": { short: "Pull this business's details from Google.", long: "Looks the business up on Google and lets you choose which fields (phone, hours, rating, etc.) to copy onto the card." },
  "book meeting": { short: "Book a meeting and add it to Google Calendar.", long: "Creates a meeting on the contact and your Google Calendar, with their details and a link back to the card in the notes." },
};

const norm = (s) => (s || "").toLowerCase().replace(/[^\p{L}\p{N}\s\-]/gu, "").replace(/\s+/g, " ").trim();

// Label shown in the help box for an element.
export function labelFor(el) {
  return (el.dataset.help || el.dataset.tipTitle || el.getAttribute("title") || el.getAttribute("aria-label") || el.innerText || "").trim().split("\n")[0].slice(0, 60);
}

// Help for a hovered/clicked element: { key, title, short, long, where } or null.
export function getHelpFor(el) {
  const title = el.dataset.tipTitle || el.getAttribute("title") || el.getAttribute("aria-label") || "";
  const text = (el.innerText || "").trim().split("\n")[0];
  const candidates = [el.dataset.help, text, title].map(norm).filter(Boolean);
  for (const c of candidates) {
    if (HELP_TOPICS[c]) return { key: c, title: labelFor(el), ...HELP_TOPICS[c] };
  }
  const href = el.getAttribute("href");
  if (href && ROUTE_INFO[href]) return { key: "route:" + href, title: text || title, short: ROUTE_INFO[href], long: ROUTE_INFO[href] };
  if (title && norm(title) !== norm(text)) return { key: "title:" + norm(title), title: text || title, short: title, long: null };
  return null;
}