import { Phone, PhoneCall, Voicemail, MessageSquare, MessageCircle, AlertTriangle, Calendar, Mail } from "lucide-react";

/**
 * Interaction counters for the contact card. Each entry:
 *  key        — marker stored on activity_log entries (entry.counter)
 *  countField — Contact/Opportunity count field it increments
 *  logType    — activity_log type used when pressed (existing feed types)
 */
export const METRIC_COUNTERS = [
  { key: "called", label: "Called", icon: Phone, countField: "call_count", logType: "call", note: "Called", color: "text-primary" },
  { key: "spoke_to", label: "Spoke To", icon: PhoneCall, countField: "spoken_to_count", logType: "call", note: "Spoke to contact", color: "text-emerald-600" },
  { key: "left_vm", label: "Left VM", icon: Voicemail, countField: "left_vm_count", logType: "left_vm", note: "Left voicemail", color: "text-slate-600" },
  { key: "left_message", label: "Left Msg", icon: MessageSquare, countField: "left_message_count", logType: "left_message", note: "Left message with person", color: "text-teal-600" },
  { key: "sent_text", label: "Sent Text", icon: MessageCircle, countField: "texts_sent_count", logType: "text", note: "Sent text message", color: "text-cyan-600" },
  { key: "comm_error", label: "Comm Error", icon: AlertTriangle, countField: "comm_errors_count", logType: "comm_error", note: "Communication error logged", color: "text-red-500" },
  { key: "meeting", label: "Meeting", icon: Calendar, countField: "meetings_count", logType: "meeting", note: "Meeting held", color: "text-green-600" },
  { key: "email", label: "Email", icon: Mail, countField: "emails_count", logType: "email", note: "Email sent", color: "text-blue-600" },
];

const RECENT_MS = 24 * 60 * 60 * 1000;

// Highlight shows for 24h after the last press of this counter.
export function isRecentlyPressed(activityLog, key) {
  const latest = (activityLog || [])
    .filter(e => e && e.counter === key && !e.removed && e.timestamp)
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))[0];
  return !!latest && (Date.now() - new Date(latest.timestamp).getTime()) < RECENT_MS;
}

/**
 * One pill = two sibling buttons: the icon side logs the action (count goes up),
 * the number opens the history popup. Highlighted for 24h after the last press.
 */
export default function ContactMetricsBar({ form, activityLog, onPress, onOpenHistory }) {
  return (<>
    {METRIC_COUNTERS.map(cfg => {
      const Icon = cfg.icon;
      const count = form[cfg.countField] || 0;
      const recent = isRecentlyPressed(activityLog, cfg.key);
      return (
        <div
          key={cfg.key}
          title={`Click to log "${cfg.label}" — click the number for history`}
          className={`text-xs px-1 py-0.5 rounded-lg flex items-center gap-0.5 border transition-colors ${recent ? "bg-primary/10 border-primary text-primary" : "bg-muted border-transparent text-foreground hover:border-primary/40"}`}
        >
          <button onClick={() => onPress(cfg)} aria-label={`Log ${cfg.label}`} className="flex items-center px-0.5">
            <Icon className={`w-2.5 h-2.5 ${recent ? "text-primary" : cfg.color}`} />
          </button>
          <button onClick={() => onOpenHistory(cfg)} title="Timestamps + manual adjust" className="font-semibold hover:underline">
            {count}
          </button>
        </div>
      );
    })}
  </>);
}