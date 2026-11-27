import { Plus, Mail, GitBranch, Eye } from "lucide-react";

// Suggested workflow templates — clicking one opens the editor prefilled.
export const SUGGESTIONS = [
  {
    key: "referral-nurture",
    title: "Automated Referral Nurture Sequence",
    description: "Automatically send a personalized email via Gmail when a new referral is added to the system.",
    icon: Mail,
    draft: { name: "Referral Nurture Sequence", trigger: "new_contact", category: "crm", steps: [] },
  },
  {
    key: "no-reply-nurture",
    title: "3-Touch No-Reply Nurture",
    description: "Send a first email, follow up 24h later, then again 2 days later if they still haven't replied — stops the moment they respond.",
    icon: Mail,
    draft: { name: "No-Reply Nurture Sequence", trigger: "manual", category: "crm", steps: [
      { id: "n1", type: "email", template_id: "", template_name: "", subject: "", body: "" },
      { id: "w1", type: "wait", delay_hours: 24, delay_label: "24 hours" },
      { id: "n2", type: "email", template_id: "", template_name: "", subject: "", body: "" },
      { id: "w2", type: "wait", delay_hours: 48, delay_label: "2 days" },
      { id: "n3", type: "email", template_id: "", template_name: "", subject: "", body: "" },
    ] },
  },
  {
    key: "viewer-journey",
    title: "Viewer Journey Engagement Score",
    description: "Track prospect engagement and automatically move them through the Kanban funnel based on slide views.",
    icon: Eye,
    draft: { name: "Viewer Journey Engagement", trigger: "deck_viewed", category: "website", steps: [] },
  },
];

export default function SuggestedWorkflows({ onUse }) {
  return (
    <div>
      <h2 className="text-sm font-semibold mb-2">Suggested workflows</h2>
      <div className="grid sm:grid-cols-3 gap-3">
        {SUGGESTIONS.map(s => {
          const Icon = s.icon;
          return (
            <div key={s.key} className="bg-card rounded-xl border border-border p-4 flex flex-col">
              <div className="flex items-start justify-between mb-2">
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center"><Icon className="w-4 h-4 text-primary" /></div>
                <button onClick={() => onUse(s.draft)} className="p-1 rounded-lg hover:bg-muted" title="Use this template"><Plus className="w-4 h-4 text-muted-foreground hover:text-primary" /></button>
              </div>
              <h3 className="text-sm font-semibold leading-snug">{s.title}</h3>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed flex-1">{s.description}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}