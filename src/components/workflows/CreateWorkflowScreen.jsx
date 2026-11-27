import { useState } from "react";
import { ChevronLeft, Clock, Database, Zap, Mail, GitBranch, Check, Tag as TagIcon, Clipboard, Plus } from "lucide-react";

const TRIGGER_GROUPS = [
  {
    group: "Scheduled",
    icon: Clock,
    items: [
      { label: "Recurring", trigger: "schedule", desc: "Runs on a recurring schedule" },
      { label: "One time", trigger: "schedule", desc: "Runs once at a set time" },
      { label: "On an interval", trigger: "schedule", desc: "Runs every N hours or days" },
    ],
  },
  {
    group: "Events",
    icon: Database,
    items: [
      { label: "New Contact Added", trigger: "new_contact", desc: "When a contact is created" },
      { label: "Pipeline Stage Change", trigger: "pipeline_stage_change", desc: "When a deal moves stages" },
      { label: "Deck is Viewed", trigger: "deck_viewed", desc: "When a prospect opens a deck" },
      { label: "Deck is Completed", trigger: "deck_completed", desc: "When a prospect finishes a deck" },
      { label: "Lead is Captured", trigger: "lead_captured", desc: "When a lead form is captured" },
      { label: "Form is Submitted", trigger: "form_submitted", desc: "When a Google Form is submitted" },
      { label: "Manual / On Demand", trigger: "manual", desc: "Run only when you trigger it" },
    ],
  },
];

export default function CreateWorkflowScreen({ onPick, onBack, suggestions }) {
  const [open, setOpen] = useState(true);

  return (
    <div className="min-h-screen bg-muted/30 p-4 md:p-8">
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground mb-6">
        <ChevronLeft className="w-4 h-4" /> Back to Workflows
      </button>

      <div className="max-w-2xl mx-auto text-center mb-8">
        <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center mx-auto mb-3"><Zap className="w-6 h-6 text-primary" /></div>
        <h1 className="text-xl font-bold">Create a new workflow</h1>
        <p className="text-sm text-muted-foreground mt-1">Add another workflow to your app — start from a trigger or pick a suggestion.</p>
      </div>

      {/* Suggestion shortcuts */}
      {suggestions && suggestions.length > 0 && (
        <div className="max-w-2xl mx-auto mb-6">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2">Start from a suggestion</p>
          <div className="grid sm:grid-cols-3 gap-2">
            {suggestions.map(s => (
              <button key={s.key} onClick={() => onPick(s.draft)} className="text-left bg-card border border-border rounded-lg p-3 hover:border-primary/40 hover:bg-primary/5 transition-colors">
                <p className="text-xs font-semibold leading-snug">{s.title}</p>
                <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">{s.description}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Trigger picker */}
      <div className="max-w-2xl mx-auto">
        <div className="bg-card rounded-xl border border-border shadow-sm">
          <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between px-4 py-3">
            <div className="text-left">
              <p className="text-sm font-semibold">Add trigger</p>
              <p className="text-xs text-muted-foreground">What triggers this workflow</p>
            </div>
            <ChevronLeft className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "-rotate-90" : ""}`} />
          </button>
          {open && (
            <div className="border-t border-border max-h-80 overflow-y-auto">
              {TRIGGER_GROUPS.map(grp => {
                const GIcon = grp.icon;
                return (
                  <div key={grp.group} className="py-1">
                    <p className="px-4 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wide flex items-center gap-1.5">
                      <GIcon className="w-3 h-3" /> {grp.group}
                    </p>
                    {grp.items.map(it => (
                      <button key={it.label} onClick={() => onPick({ trigger: it.trigger, name: "", category: grp.group === "Scheduled" ? "scheduled" : "crm", steps: [], _label: it.label })} className="w-full flex items-center gap-3 px-4 py-2 hover:bg-muted text-left">
                        <div className="w-7 h-7 rounded-lg bg-muted flex items-center justify-center flex-shrink-0"><TriggerGlyph trigger={it.trigger} /></div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium">{it.label}</p>
                          <p className="text-xs text-muted-foreground truncate">{it.desc}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function TriggerGlyph({ trigger }) {
  const map = { schedule: Clock, new_contact: Plus, pipeline_stage_change: GitBranch, deck_viewed: Mail, deck_completed: Check, lead_captured: TagIcon, form_submitted: Clipboard, manual: Zap };
  const Icon = map[trigger] || Zap;
  return <Icon className="w-3.5 h-3.5 text-muted-foreground" />;
}