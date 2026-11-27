import { PhoneCall, Voicemail, MessageSquare, Send, AlertCircle, XCircle, ThumbsDown, Workflow, ArrowRight, X, CalendarClock, Check, CalendarCheck, Mail } from "lucide-react";
import OutcomeSplitButton from "./OutcomeSplitButton";

// Outcome buttons mirror the calling-card action grid so the Next modal and
// the contact card always offer the same actions. They TOGGLE active/inactive
// so multiple outcomes can be recorded for the same call.
const OUTCOMES = [
  { id: "spoken_to", label: "Spoke To", icon: PhoneCall, color: "bg-green-600" },
  { id: "left_vm", label: "Left VM", icon: Voicemail, color: "bg-blue-600" },
  { id: "left_message", label: "Left Msg", icon: MessageSquare, color: "bg-indigo-600" },
  { id: "sent_text", label: "Sent Text", icon: Send, color: "bg-purple-600" },
  { id: "comm_error", label: "Comm Error", icon: AlertCircle, color: "bg-orange-600" },
  { id: "not_interested", label: "Not Interested", icon: XCircle, color: "bg-red-600" },
  { id: "not_good_fit", label: "Not a Good Fit", icon: ThumbsDown, color: "bg-gray-600" },
];

// Actions that can also be started right here from the ▼ button.
const ACTION_OUTCOMES = [
  { id: "meeting", label: "Booked a Meeting", icon: CalendarCheck, color: "bg-sky-600", initiateTitle: "Book a meeting now" },
  { id: "callback", label: "Scheduled Call Back", icon: CalendarClock, color: "bg-primary", initiateTitle: "Schedule a call back now" },
  { id: "workflow", label: "Ran a Workflow", icon: Workflow, color: "bg-teal-600", initiateTitle: "Run a workflow now" },
  { id: "template", label: "Sent a Template", icon: Mail, color: "bg-pink-600", initiateTitle: "Send an email template now" },
];

export default function NextCallOutcomeModal({ contactName, selected, onSelectedChange, onConfirm, onSkip, onClose, onInitiate }) {
  const toggle = (id) => onSelectedChange(selected.includes(id) ? selected.filter(x => x !== id) : [...selected, id]);

  return (
    <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-md w-full border border-border overflow-hidden max-h-[95vh] overflow-y-auto">
        <div className="flex items-center justify-between p-4 border-b border-border bg-gradient-to-r from-primary/10 to-transparent">
          <div>
            <h3 className="font-syne font-bold text-base">Record Call Outcome</h3>
            <p className="text-xs text-muted-foreground truncate">{contactName}</p>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-3">
          <p className="text-sm text-muted-foreground text-center">Toggle everything that happened on this call, then go to the next call.</p>
          <div className="grid grid-cols-2 gap-2">
            {OUTCOMES.map(o => {
              const Icon = o.icon;
              const active = selected.includes(o.id);
              return (
                <button key={o.id} onClick={() => toggle(o.id)}
                  className={`flex items-center gap-2 px-3 py-3 rounded-xl text-sm font-medium transition-all border ${active ? `${o.color} text-white border-transparent shadow-md` : "border-border text-foreground hover:bg-muted"}`}>
                  <Icon className="w-4 h-4 flex-shrink-0" />
                  <span className="truncate flex-1 text-left">{o.label}</span>
                  {active && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="pt-2 border-t border-border">
            <p className="text-[11px] text-muted-foreground mb-2">Already done on the card? It's highlighted. Not yet? Use ▼ to do it now.</p>
            <div className="grid grid-cols-2 gap-2">
              {ACTION_OUTCOMES.map(o => (
                <OutcomeSplitButton key={o.id} outcome={o} active={selected.includes(o.id)} onToggle={() => toggle(o.id)} onInitiate={() => onInitiate(o.id)} />
              ))}
            </div>
          </div>
          <div className="pt-2 border-t border-border flex items-center gap-2">
            <button onClick={onSkip}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-border text-sm font-medium text-muted-foreground hover:bg-muted flex-1">
              <ArrowRight className="w-4 h-4" /> Skip without recording
            </button>
            <button onClick={() => onConfirm(selected)}
              className="flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 flex-[1.4]">
              Next Call <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[10px] text-muted-foreground text-center">Next Call records that the call happened (even when dialed on another device) plus your toggles. Skip only records time on the call list.</p>
        </div>
      </div>
    </div>
  );
}