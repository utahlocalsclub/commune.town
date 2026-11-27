// A pool of example prompts shown as AI recommendations. Three are picked at
// random each time the chat is opened (reshuffled after idle), and the full set
// is listed inside the ? help modal — clicking any example fills the chat input
// so the user can review/edit before sending. Shared by Recommendations.jsx and
// AIHelpModal.jsx so the chips and the help list always stay in sync.

export const CHAT_PROMPTS = [
  { label: "Compile my notes", prompt: "Help me compile my notes. I'll speak or type rough thoughts — clean them up into clear, organized bullet points." },
  { label: "Explain a document", prompt: "I'll attach a document — please explain what it's about, the key points, and anything I should do about it." },
  { label: "Draft an email", prompt: "Help me draft an email. Ask who it's to and what it's about, then write a polished draft I can send." },
  { label: "Summarize this page", prompt: "Summarize the page I'm currently viewing and give me 3 tips for using it more effectively." },
  { label: "Add a contact", prompt: "Help me add a new contact. Ask for the name and details one quick question at a time, then create the contact." },
  { label: "Make a to-do", prompt: "Help me make a to-do. Ask what it is and when it's due, then create the task." },
  { label: "Build a workflow", prompt: "Help me build an automation workflow. Ask what it should trigger on and what it should do, step by step." },
  { label: "Find a deal", prompt: "Look at my pipeline and tell me which deals are most likely to close this week, and what I should do to move them forward." },
  { label: "Plan my day", prompt: "Plan my day based on my calendar, tasks, and call list. Prioritize the most impactful things first." },
  { label: "Research a company", prompt: "Research a company I'm prospecting. Ask me which one, then give me a brief on what they do, their size, and a reason to reach out." },
  { label: "Write a follow-up", prompt: "Help me write a follow-up message to a contact I spoke with. Ask who and how the last call went, then draft it." },
  { label: "Score my leads", prompt: "Rank my current leads by how warm they are and suggest the next best action for each." },
  { label: "Create an image", prompt: "Generate an image for me. Ask what I want it to show and the style, then create it." },
  { label: "Clean my contacts", prompt: "Scan my contacts for duplicates or missing info and tell me what to fix." },
  { label: " Prep for a call", prompt: "Help me prep for an upcoming call. Ask who it's with, then give me a short agenda and likely objections." },
];

// Pick N random prompts without repeats.
export function pickRandomPrompts(pool = CHAT_PROMPTS, n = 3) {
  const copy = [...pool];
  const out = [];
  const count = Math.min(n, copy.length);
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(Math.random() * copy.length);
    out.push(copy.splice(idx, 1)[0]);
  }
  return out;
}