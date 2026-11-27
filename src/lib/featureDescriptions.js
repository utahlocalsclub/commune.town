// Short plain-language descriptions for pricing feature bullets and tier
// route tiles — shown by the little circled-eye info icon.

export const FEATURE_INFO = {
  // Free
  "Full Dashboard with live metrics & AI briefing": "Your home base — live business numbers plus a personal AI rundown of what to focus on today.",
  "1 Presentation Deck (all deck features)": "One presentation deck with every deck feature — build it, share it, and see exactly who views it.",
  "Basic Analytics & deck view tracking": "See how your decks perform — who opened them, which slides they viewed, and for how long.",
  "Accounts & Contacts management": "Store and organize every person and company you do business with.",
  "Deals Pipeline (1 pipeline)": "Track your deals from first contact to won on one visual board.",
  "Documents & Media Library": "Upload and keep your files, photos, and sales documents in one organized place.",
  "Community support": "Get help from the Commune.town community.",
  "Multiple free accounts — add as many as you like": "Create extra profiles/accounts for yourself at no cost — perfect for keeping businesses or projects separate. They stay on the Free plan until you upgrade them.",
  "10% Monthly Referral Commission": "Earn 10% of every referred customer's monthly bill, every month they pay — even on the Free plan.",
  // Bronze
  "Everything in Free": "Every feature listed on the Free plan is included here.",
  "5 Presentation Decks": "Build and share up to five presentation decks.",
  "Call List & Calling Sessions": "Work through a list of contacts with one-tap call outcomes — Spoke To, Left VM, and more. Everything logs automatically.",
  "Email Templates & Automations": "Save your best emails once and reuse them anywhere, with automated follow-ups.",
  "Visual Workflow Builder": "Drag-and-drop builder for follow-up sequences — emails, waits, and if/then decisions.",
  "Google Calendar Integration": "Meetings you book here appear on your Google Calendar and stay in sync both ways.",
  "Full Analytics & CRM Lead Tracking": "Complete analytics plus lead tracking from first capture to close.",
  "Today Review Queue & Week Planner": "One list of everything waiting for you today, plus a planner to balance your week.",
  "Eligible for Team Membership": "You can accept invites and join a shared team workspace.",
  "Add 1 extra Bronze-level account": "Invite one extra account to your workspace at the Bronze level.",
  // Silver
  "20 Presentation Decks": "Build and share up to twenty presentation decks.",
  "Smart Forms (Google Forms integration)": "Create Google Forms lead-captures and read their responses straight into your CRM.",
  "Meta & Google Ads Integration": "Connect your ad accounts to see campaign performance and manage ads from here.",
  "Social Media Management": "Draft, schedule, and track posts across your connected social accounts.",
  "SMS / Text Integration": "Send and receive texts with contacts — logged automatically on their cards.",
  "Listings & Reviews Management": "Manage your Google Business Profile, listings, and reviews in one place.",
  "Multiple Pipelines": "Run more than one pipeline board — separate deals, projects, or events.",
  "Add 2 extra Silver-level accounts": "Invite up to two extra accounts to your workspace at the Silver level.",
  // Gold
  "Unlimited Presentation Decks": "Build and share as many presentation decks as you want.",
  "AI Workforce & AI Task Delegation": "Hire a team of AI employees — Naomi and more — and hand them real tasks.",
  "AI Tools & AI Coach": "Create custom AIs trained on your own documents, plus an AI coach that reviews your sales.",
  "Advanced Tracking & Data Explorer": "Deep tracking with a full data explorer to slice, filter, and export everything.",
  "Priority Support": "Skip the line — your questions get answered first.",
  "Full Platform Access — everything unlocked": "Every section and every tool on Commune.town, with nothing locked.",
  "Add 3 extra Gold-level accounts": "Invite up to three extra accounts to your workspace at the Gold level.",
  // Team
  "Everything in Gold": "Every feature on the Gold plan is included — for the whole team.",
  "Shared Workspace (email, social, contacts, CRM)": "The whole team works from one shared pool of email, social, contacts, and CRM data.",
  "Per-User Tool Access Control by Admin": "The team admin controls exactly which tools each member can use.",
  "Team Chat & Collaboration": "Chat and collaborate with your team right inside the app.",
  "Usage Credits Included (AI, email, SMS)": "Monthly credits for AI calls, emails, and SMS are included with the plan.",
  "Dedicated Support": "A dedicated support contact for your team.",
  "Up to 100 Team Members — more with custom pricing": "Invite up to 100 team members. Need more than 100? Reach out for custom pricing.",
};

// Route tiles on the Tier Management board — what each section of the site is.
export const ROUTE_INFO = {
  "/dashboard": "Your home base — live business metrics and the AI daily briefing.",
  "/activities": "Every task, meeting, email, and call across all your contacts in one feed.",
  "/decks": "Build, share, and track presentation decks.",
  "/slide-links": "Create shareable links to individual slides.",
  "/analytics": "Deck views, leads captured, and performance charts.",
  "/accounts": "Accounts created when you win deals — record sales and what was sold.",
  "/contacts": "Everyone you do business with — people and companies.",
  "/crm": "The pipeline view of your deals.",
  "/kanban": "Drag-and-drop deal board — Qualified through Won.",
  "/documents": "Store sales docs and guides — your AIs can read them when you ask.",
  "/discord": "Connect Discord for team notifications and bots.",
  "/media-library": "All your uploaded images, videos, and files.",
  "/groups": "Organize contacts into groups and share files across a team.",
  "/settings": "Your profile, plan, billing, and connected accounts.",
  "/taxes": "Track income, expenses, and mileage for tax season.",
  "/add-lead": "A full contact card — notes, activity log, and pipeline in one place.",
  "/opportunity": "Deal detail page with notes and history.",
  "/call-list": "Build call lists and run calling sessions.",
  "/email-templates": "Save and reuse your best emails and texts.",
  "/automations": "Build automated follow-up workflows.",
  "/calendar": "Your meetings, calls, and tasks — synced with Google Calendar.",
  "/today": "Your daily review queue — AI drafts wait for your approval.",
  "/planner": "Plan and balance your week.",
  "/forms": "Create Google Forms and pull responses in as leads.",
  "/social": "Manage and post to your connected social accounts.",
  "/meta-ads": "View and manage Meta ad campaigns.",
  "/listings": "Manage your Google Business Profile and reviews.",
  "/ai": "AI Tools — your AI workforce, voices, and custom AIs.",
  "/workforce": "The AI Workforce organization view.",
  "/ai-tasks": "Tasks you've delegated to your AI workforce.",
  "/ai-coach": "Your personal AI sales coach.",
  "/tracking-data": "Advanced tracking and the data explorer.",
  "/team": "Invite teammates, set roles, and share accounts.",
  "/super-admin": "Super admin controls.",
  "/pricing": "Plans & pricing.",
  "/profile": "Your profile — About Me, tracking, media, taxes, and team.",
};

// Commission bullets are per-plan ("% Monthly Referral Commission") — build
// their description from the number in the text.
export function getFeatureInfo(text) {
  if (!text) return "";
  if (FEATURE_INFO[text]) return FEATURE_INFO[text];
  const m = /(\d+)%\s*Monthly Referral Commission/.exec(text);
  if (m) {
    return `Earn ${m[1]}% of every referred customer's monthly bill, every month they pay — that's YOUR rate because of YOUR plan. If your referral pays annually, the commission is half, but you get a big chunk up front.`;
  }
  return "";
}