// Per-page walkthrough steps for the TUTORIAL GUIDE ("Tutorial Guide" AI).
// The tour walks each page from the TOP to the BOTTOM so everything that can
// be done gets shown. Each step MAY highlight an element by CSS selector; the
// selectors are deliberately conservative — only ones that reliably match
// (the main content area, sidebar links) — because a wrong highlight is
// worse than none. When a step has no selector the tip simply shows in the
// panel next to the guide's video. Tips are written in short, plain sentences
// — simple enough for a fifth grader or someone in their nineties.

export const PAGE_TUTORIALS = {
  "/": [
    { selector: "main", title: "This is your Dashboard", tip: "Your home base. It shows what is happening in your business today." },
    { title: "Your numbers at the top", tip: "The cards count your contacts, tasks, meetings, and activities. Click one to jump right to it." },
    { title: "Daily briefing", tip: "The AI briefing card gives you a quick plan for the day. Click \"Daily briefing — hear it again\" and Naomi will read it to you with her video." },
    { selector: "a[href='/contacts']", title: "Contacts", tip: "Click Contacts in the left menu to see everyone in your list." },
    { selector: "a[href='/today']", title: "Today view", tip: "The Today page gathers everything due today into one list." },
  ],
  "/dashboard": [
    { selector: "main", title: "This is your Dashboard", tip: "Your home base. It shows what is happening in your business today." },
    { title: "Your numbers at the top", tip: "The cards count your contacts, tasks, meetings, and activities. Click one to jump right to it." },
    { title: "Daily briefing", tip: "The AI briefing card gives you a quick plan for the day. Click \"Daily briefing — hear it again\" and Naomi will read it to you with her video." },
    { selector: "a[href='/contacts']", title: "Contacts", tip: "Click Contacts in the left menu to see everyone in your list." },
    { selector: "a[href='/today']", title: "Today view", tip: "The Today page gathers everything due today into one list." },
  ],
  "/contacts": [
    { selector: "main", title: "This is your Contacts page", tip: "Everyone you do business with lives here — people and companies." },
    { title: "Search", tip: "Type a name, company, phone, email, or tag into the search bar to find someone fast." },
    { title: "New Contact", tip: "Click \"New Contact\" to add someone. It opens as a Company card — save it and you go straight to their full page." },
    { title: "Columns", tip: "Use the Columns button to pick what you see. Your layout saves by itself." },
    { title: "Duplicates & Batch Edit", tip: "Run Duplicates to find and merge double entries. Select several contacts and use Batch Edit to update them all at once." },
    { title: "Open a contact", tip: "Click any contact to open their card — notes, activity history, and pipeline all live there." },
  ],
  "/kanban": [
    { selector: "main", title: "This is your Pipeline board", tip: "Your deals move left to right: Qualified, Interested, Negotiation, Proposal, Won." },
    { title: "Move a deal", tip: "Drag a card to the next stage when a deal moves forward. It saves instantly." },
    { title: "Open a card", tip: "Click any card to see the full contact and deal details." },
    { title: "Demo meetings", tip: "Cards with a Demo meeting booked get a highlighted border so you never miss one." },
  ],
  "/call-list": [
    { selector: "main", title: "This is your Call List", tip: "Pick a list of people to call, then work through them one by one." },
    { title: "Start a Call Session", tip: "Start a session to dial through the list with one-tap outcomes — Spoke To, Left VM, and more. Everything logs as you go." },
    { title: "Saved position", tip: "Your place in the list is saved. Close the app mid-session and you resume right where you left off." },
    { title: "Comm errors", tip: "Bad numbers and comm errors are tracked for you, so you don't waste time on them." },
  ],
  "/calendar": [
    { selector: "main", title: "This is your Calendar", tip: "Your meetings, calls, and tasks for every day." },
    { title: "Add something", tip: "Click a day to add a meeting, call, task, or reminder." },
    { title: "Outcomes", tip: "Click any event to log an outcome, reschedule it, or rebook it." },
    { title: "Google sync", tip: "Meetings booked here sync to your Google Calendar automatically." },
  ],
  "/activities": [
    { selector: "main", title: "This is your Activities feed", tip: "One list of everything: tasks, meetings, emails, and calls across all contacts." },
    { title: "Filters", tip: "Filter by due-today or past-due to find what is slipping." },
    { title: "Open one", tip: "Click any activity to see the full details and the contact it belongs to." },
  ],
  "/accounts": [
    { selector: "main", title: "This is your Accounts page", tip: "Accounts are created automatically when you win a deal." },
    { title: "Record a sale", tip: "Open an account to record sales and what was sold." },
    { title: "Offerings doc", tip: "Upload an offerings doc under Accounts so your AIs can record sales for you." },
  ],
  "/decks": [
    { selector: "main", title: "This is your Decks page", tip: "Presentation decks you show to customers live here." },
    { title: "New deck", tip: "Click New Deck to build a presentation — or a lead-magnet deck that captures viewer info." },
    { title: "Share and track", tip: "Share a deck link and you will see who viewed which slides, and for how long." },
    { title: "Analytics", tip: "Open Analytics for deck views, leads captured, and what is working." },
  ],
  "/automations": [
    { selector: "main", title: "This is your Workflows page", tip: "Automations do the follow-up for you — they fire on their own." },
    { title: "What triggers them", tip: "They fire on deck views, form submits, pipeline stage changes, and more." },
    { title: "Templates", tip: "Pair a workflow with an email template for hands-off follow-up." },
    { title: "Review before sending", tip: "By default every message a workflow writes waits in Today for your approval. You always have the final word." },
  ],
  "/email-templates": [
    { selector: "main", title: "This is your Templates page", tip: "Save your best emails once, reuse them anywhere." },
    { title: "Save a template", tip: "Write a subject and body, then save. Use it from any contact or workflow." },
    { title: "Personal touches", tip: "Templates can fill in names and details for each person automatically." },
  ],
  "/settings": [
    { selector: "main", title: "This is Settings", tip: "Your profile, plan, billing, and connected accounts all live here." },
    { title: "Connected Accounts", tip: "Connect your own Gmail, Google Calendar, Drive, and more. Everything you connect is private to you — and you can share it with a team." },
    { title: "Locked sections", tip: "Sections with a lock icon in the sidebar need a higher plan. Open Plan to see pricing — everything unlocks instantly." },
  ],
  "/today": [
    { selector: "main", title: "This is your Today page", tip: "Your review queue — emails, tasks, and follow-ups waiting for you." },
    { title: "Work top to bottom", tip: "Clear the list from the top. Each item explains what it needs from you." },
    { title: "You approve first", tip: "AI-drafted messages wait here. Approve or edit before anything sends." },
  ],
  "/ai": [
    { selector: "main", title: "This is AI Tools", tip: "Your AI workforce, voices, and AI settings all live here." },
    { title: "Custom AIs", tip: "Create an AI trained on your own documents, with its own name, face, and voice." },
    { title: "Delegate work", tip: "Hand tasks to your AI workforce and watch each one's progress in AI Tasks." },
    { title: "Agent memory", tip: "Everything you chat about with an AI is saved to that AI's profile, so it learns you." },
  ],
  "/add-lead": [
    { selector: "main", title: "This is a Contact Card", tip: "One page per person or company — notes, activity, and pipeline all live here." },
    { title: "Log activity", tip: "Use the action bar to log a call, email, or meeting. It all saves to the contact." },
    { title: "Pipeline", tip: "Add the contact to a pipeline stage from here to start tracking a deal." },
    { title: "Sync with Google", tip: "Pull the business's latest Google info — hours, reviews, photos — with one click." },
  ],
  "/team": [
    { selector: "main", title: "This is your Team page", tip: "Invite teammates, set their roles, and manage your shared workspace." },
    { title: "Invite a teammate", tip: "Send an invite by email. They join your shared workspace with the role you pick." },
    { title: "Shared accounts", tip: "Share connected accounts like Gmail or Google Calendar with the team — read or write." },
  ],
};

export function getTutorialSteps(route) {
  return PAGE_TUTORIALS[route] || [];
}