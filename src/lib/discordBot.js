// Slash-command catalog for the Commune.town Discord bot (displayed in the admin page).
export const BOT_COMMANDS = [
  { name: "lead", args: "query", description: "Search CRM leads by name or company" },
  { name: "deals", args: "stage", description: "List deals — won, lost, or open" },
  { name: "followups", args: "", description: "Show overdue follow-ups" },
  { name: "help", args: "", description: "List Commune.town bot commands" },
];

export const interactionsUrl = () => `${window.location.origin}/api/functions/discordInteractions`;