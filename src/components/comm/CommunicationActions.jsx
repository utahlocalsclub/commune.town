import { useState, useRef, useEffect } from "react";
import { Phone, ChevronDown, MessageCircle, Copy, Check, Ban } from "lucide-react";
import { isValidPhone, formatDisplay, launchTel, launchGoogleVoice, launchWhatsApp } from "@/lib/phone";
import { logCommunicationEvent } from "@/lib/commLog";
import { getDefaultCallAction, setDefaultCallAction } from "@/lib/businessSettings";
import { notifyCallStarted } from "@/lib/crossDevice";
import { openCallNextSteps } from "@/lib/scheduledCalls";

// Unified communication control — a single split button showing the phone
// number. Click the number = your default action. Click ▼ for all options:
// Standard Phone, Google Voice, WhatsApp, Copy number — plus a default chooser.
export default function CommunicationActions({
  contact,
  phone,
  size = "sm",
  sourcePage,
  sourceEntity,
  sourceEntityId,
  className = "",
  onAfterAction,
  timeOnCard,
}) {
  const rawPhone = phone || contact?.phone;
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [defaultAction, setDefaultAction] = useState(getDefaultCallAction());
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const valid = isValidPhone(rawPhone);
  const dnc = contact?.do_not_call;
  const dnw = contact?.do_not_whatsapp;
  const display = formatDisplay(rawPhone);
  // A contact that said no / isn't a fit / is a lost deal is blocked from
  // calling — the call button renders red with a Ban icon so you never dial
  // them by accident. WhatsApp uses its own do_not_whatsapp flag.
  const blockedStatus = contact?.call_list_status === "not_fit" || contact?.call_list_status === "said_no";
  const isLost = (contact?.pipeline_phase || "").toLowerCase() === "lost";
  const callBlocked = dnc || blockedStatus || isLost;
  const blockReason = dnc ? "Do Not Call" : blockedStatus ? (contact?.call_list_status === "not_fit" ? "Not a Good Fit" : "Said No") : isLost ? "Lost Deal" : null;

  const sizeCls = {
    xs: "px-2 py-1 text-[10px] gap-1",
    sm: "px-2.5 py-1.5 text-xs gap-1.5",
    md: "px-3 py-2 text-sm gap-1.5",
    lg: "px-3.5 py-2.5 text-sm gap-2",
  }[size];
  const iconCls = size === "xs" ? "w-3 h-3" : size === "lg" ? "w-4 h-4" : "w-3.5 h-3.5";
  const numMaxW = { xs: "max-w-[100px]", sm: "max-w-[140px]", md: "max-w-[180px]", lg: "max-w-[220px]" }[size];

  const fire = async (channel, action, launcher) => {
    // Log the call event to the contact's activity feed BEFORE launching the
    // dialer. The returned entry is passed to onAfterAction so the parent can
    // refresh its local state (call_count, activity sidebar) instantly.
    const result = await logCommunicationEvent({ contact, channel, action, sourcePage, sourceEntity, sourceEntityId, timeOnCard });
    launcher(rawPhone);
    // Cross-device sync — a call placed here pops the business's Google search
    // on the user's OTHER synced device (same login). Never blocks the call.
    if (channel === "phone" || channel === "google_voice") notifyCallStarted(contact).catch(() => {});
    setOpen(false);
    onAfterAction?.(channel, result);
    // The contact had a scheduled call — ask what's next (call back later,
    // close it out). The activity itself is already marked done.
    if (result?.scheduledCompleted > 0) {
      openCallNextSteps({ contact, completedCount: result.scheduledCompleted });
    }
  };
  const handleStandard = (e) => { e?.stopPropagation(); fire("phone", "initiated", launchTel); };
  const handleGV = (e) => { e?.stopPropagation(); fire("google_voice", "opened", launchGoogleVoice); };
  const handleWhatsApp = (e) => { e?.stopPropagation(); fire("whatsapp", "opened", launchWhatsApp); };
  const handleCopy = (e) => { e?.stopPropagation(); navigator.clipboard?.writeText(display); setCopied(true); setTimeout(() => setCopied(false), 1500); setOpen(false); };

  const makeDefault = (action) => { setDefaultCallAction(action); setDefaultAction(action); };

  const mainHandler = defaultAction === "whatsapp" ? handleWhatsApp : defaultAction === "google_voice" ? handleGV : handleStandard;
  const mainDisabled = defaultAction === "whatsapp" ? dnw : callBlocked;
  const MainIcon = mainDisabled ? Ban : (defaultAction === "whatsapp" ? MessageCircle : Phone);
  const mainColor = defaultAction === "whatsapp"
    ? "bg-green-600 hover:bg-green-700"
    : callBlocked
      ? "bg-red-700 hover:bg-red-800"
      : "bg-primary hover:bg-primary/90";
  const mainLabel = defaultAction === "whatsapp" ? "WhatsApp" : defaultAction === "google_voice" ? "Google Voice" : "Standard Phone";

  if (!valid) {
    return (
      <span className={`inline-flex items-center gap-1 ${sizeCls} rounded-lg bg-muted text-muted-foreground cursor-not-allowed ${className}`} title="No valid phone number">
        <Phone className={iconCls} /> No phone
      </span>
    );
  }

  const itemCls = "w-full text-left px-3 py-2 text-xs hover:bg-muted flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed";
  const defaultBtn = (action, label) => (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); makeDefault(action); }}
      className={`flex-1 px-1.5 py-1 rounded-md text-[10px] font-medium border ${defaultAction === action ? "bg-primary text-white border-primary" : "bg-background text-muted-foreground border-border hover:bg-muted"}`}
      title={`Set ${label} as your default call method`}
    >
      {label}
    </button>
  );

  return (
    // Outer span is the positioning context and is NOT overflow-hidden, so the
    // absolute dropdown can render outside the button. The inner wrapper keeps
    // overflow-hidden only to clip the button's rounded corners.
    <span ref={containerRef} className={`relative inline-flex ${className}`}>
      <span className={`inline-flex items-stretch rounded-lg overflow-hidden border ${mainDisabled ? (callBlocked ? "border-red-700" : "border-muted") : "border-primary"}`}>
        <button
          type="button"
          disabled={mainDisabled}
          onClick={mainHandler}
          className={`inline-flex items-center gap-1.5 ${sizeCls} font-medium transition-colors ${mainDisabled ? (callBlocked ? "bg-red-700 text-white cursor-not-allowed" : "bg-muted text-muted-foreground cursor-not-allowed") : `${mainColor} text-white`}`}
          title={mainDisabled ? (callBlocked ? `${blockReason} — do not call` : "Do Not WhatsApp") : `${display} — ${mainLabel}`}
        >
          <MainIcon className={iconCls} />
          <span className={`truncate ${numMaxW}`}>{callBlocked ? `${blockReason}` : display}</span>
        </button>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
          className={`inline-flex items-center px-1.5 border-l ${mainDisabled ? (callBlocked ? "border-red-800 bg-red-800 text-white" : "border-muted bg-muted text-muted-foreground") : "border-white/20 bg-primary/90 text-white hover:bg-primary"}`}
          title="More options"
        >
          <ChevronDown className={iconCls} />
        </button>
      </span>

      {open && (
        <span className="absolute top-full left-0 mt-1 z-50 w-56 bg-card border border-border rounded-xl shadow-xl py-1">
          <button type="button" disabled={dnc} onClick={handleStandard} className={itemCls}>
            <Phone className="w-3.5 h-3.5 text-green-600" /> Standard Phone
            {defaultAction === "standard" && <Check className="w-3 h-3 ml-auto text-primary" />}
          </button>
          <button type="button" disabled={dnc} onClick={handleGV} className={itemCls}>
            <Phone className="w-3.5 h-3.5 text-blue-600" /> Google Voice
            {defaultAction === "google_voice" && <Check className="w-3 h-3 ml-auto text-primary" />}
          </button>
          <button type="button" disabled={dnw} onClick={handleWhatsApp} className={itemCls}>
            <MessageCircle className="w-3.5 h-3.5 text-green-600" /> WhatsApp
            {defaultAction === "whatsapp" && <Check className="w-3 h-3 ml-auto text-primary" />}
          </button>
          <button type="button" onClick={handleCopy} className={itemCls}>
            {copied ? <Check className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5 text-muted-foreground" />}
            {copied ? "Copied!" : "Copy number"}
          </button>
          <div className="px-3 pt-2 pb-1.5 mt-1 border-t border-border">
            <p className="text-[10px] text-muted-foreground mb-1">Default method (what the number does on click):</p>
            <div className="flex gap-1">
              {defaultBtn("standard", "Standard")}
              {defaultBtn("google_voice", "GV")}
              {defaultBtn("whatsapp", "WhatsApp")}
            </div>
          </div>
        </span>
      )}
    </span>
  );
}