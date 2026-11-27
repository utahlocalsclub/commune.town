import { useState } from "react";
import { BookOpen, ChevronDown } from "lucide-react";
import { IF_CONDITIONS, THEN_ACTIONS } from "@/lib/automationConditions";

const GLOSSARY = [
  {
    title: "Triggers",
    items: [
      { name: "Manual / On Demand", desc: "Starts only when you click the Run Workflow button on a contact card." },
      { name: "New Contact Added", desc: "Fires automatically when a new contact is created in the CRM." },
      { name: "Pipeline Stage Change", desc: "Fires when a contact is moved to a new pipeline stage (e.g. Interested → Proposal)." },
      { name: "Meeting Completed", desc: "Fires when a meeting is marked as completed on the calendar or contact card." },
      { name: "Task Completed", desc: "Fires when a to-do item is marked as completed." },
      { name: "Deck is Viewed", desc: "Fires when a prospect opens a shared slide deck link." },
      { name: "Deck is Completed", desc: "Fires when a prospect finishes viewing all slides in a deck." },
      { name: "Lead is Captured", desc: "Fires when a lead submits their info through a deck lead-capture form." },
      { name: "Form is Submitted", desc: "Fires when a Google Form or internal form is submitted." },
      { name: "Scheduled", desc: "Runs on a recurring schedule (cron). Use for drip campaigns and check-ins." },
    ],
  },
  {
    title: "Step Types",
    items: [
      { name: "Send Email", desc: "Sends an email using a saved template or a custom subject + body typed right on the card. Merge tags like {{first_name}} and {{company}} are auto-filled." },
      { name: "Wait", desc: "Pauses the workflow for a set number of hours before continuing to the next step. The engine checks for replies during the wait." },
      { name: "If / Then", desc: "A conditional gate. If the contact matches the condition (e.g. pipeline phase is Proposal), the THEN action runs. If not, the step is skipped and the workflow continues." },
      { name: "Add Tag", desc: "Adds a tag to the contact record (e.g. 'Hot Lead', 'Follow-Up Needed')." },
      { name: "Internal Note", desc: "Logs an internal note on the contact's activity feed. Visible to your team but not sent to the contact." },
      { name: "Review Request", desc: "Sends a customer review request via email or SMS with a unique review link." },
    ],
  },
  {
    title: "Connection Dots (Handles)",
    items: [
      { name: "Bottom dot (blue)", desc: "Drag from the bottom of a card to the top of another card to chain them in sequence (Step 1 → Step 2)." },
      { name: "Top dot (blue)", desc: "Drop target — when you drag from another card's bottom dot onto this top dot, they connect." },
      { name: "Right dot (blue)", desc: "Drag from the right side of a card to the left side of another card to branch sideways (useful for parallel paths or if/then branches)." },
      { name: "Left dot (blue)", desc: "Drop target for sideways connections from another card's right dot." },
      { name: "Delete a wire", desc: "Hover over a solid connecting line (it turns red) and click to delete it. The disconnected card auto-reattaches to the trigger." },
    ],
  },
  {
    title: "Reply Behavior",
    items: [
      { name: "Stop & Review (default)", desc: "When a contact replies, the workflow stops immediately and an activity is created so you can review the account." },
      { name: "Stop Silently", desc: "Stops the workflow when a reply is detected, but no activity is created." },
      { name: "Continue", desc: "The workflow keeps running even after a reply. Use when you want every step to fire regardless." },
      { name: "Notify Only", desc: "Creates an activity for review but does NOT stop the workflow." },
    ],
  },
  {
    title: "Stop Conditions",
    items: [
      { name: "Lost", desc: "If checked, the workflow halts when the contact is moved to the Lost pipeline phase." },
      { name: "Not Interested", desc: "If checked, the workflow halts when the 'Not Interested' button is clicked on the contact card." },
      { name: "Not a Good Fit", desc: "If checked, the workflow halts when the 'Not a Good Fit' button is clicked." },
      { name: "Do Not Call", desc: "If checked, the workflow halts when the contact is flagged Do Not Call." },
    ],
  },
];

export default function WorkflowGlossary() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(null);

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-2 px-3 py-2.5 bg-muted/40 hover:bg-muted transition-colors text-left">
        <BookOpen className="w-4 h-4 text-primary flex-shrink-0" />
        <span className="text-xs font-semibold">Glossary & How-To</span>
        <ChevronDown className={`w-3.5 h-3.5 ml-auto transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="p-3 space-y-3 max-h-[400px] overflow-y-auto">
          {GLOSSARY.map(section => (
            <div key={section.title}>
              <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mb-1">{section.title}</p>
              <div className="space-y-1">
                {section.items.map(item => (
                  <div key={item.name} className="text-[11px] leading-relaxed">
                    <button onClick={() => setExpanded(expanded === item.name ? null : item.name)} className="text-left w-full">
                      <span className="font-semibold text-foreground">{item.name}</span>
                      {expanded === item.name && <span className="text-muted-foreground"> — {item.desc}</span>}
                      {expanded !== item.name && <span className="text-muted-foreground/60"> (click to expand)</span>}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {/* IF Conditions reference */}
          <div>
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mb-1">IF Conditions (for If/Then steps)</p>
            <div className="space-y-0.5">
              {IF_CONDITIONS.map(c => (
                <div key={c.key} className="text-[11px]">
                  <span className="font-semibold">{c.label}</span>
                  <span className="text-muted-foreground"> — {c.valueType === "none" ? "no value needed" : c.valueType === "select" ? `choose from: ${c.options?.join(", ")}` : "type a value"}</span>
                </div>
              ))}
            </div>
          </div>
          {/* THEN Actions reference */}
          <div>
            <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wide mb-1">THEN Actions</p>
            <div className="space-y-0.5">
              {THEN_ACTIONS.map(a => (
                <div key={a.key} className="text-[11px]">
                  <span className="font-semibold">{a.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}