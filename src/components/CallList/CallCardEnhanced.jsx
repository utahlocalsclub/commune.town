import { useState, useEffect } from "react";
import { Phone, Clock, Mail, MapPin, Globe, Building2, User, CheckCircle2, X, ChevronRight, SkipForward, Ban } from "lucide-react";

export default function CallCardEnhanced({ lead, index, total, onDone, onNoFit, onSaidNo, onNoAnswer, onBookMeeting, onSkip }) {
  const [callStartTime, setCallStartTime] = useState(null);
  const [callDuration, setCallDuration] = useState(0);
  const [notes, setNotes] = useState("");
  const [showNoteInput, setShowNoteInput] = useState(false);

  const blockedStatus = lead?.call_list_status === "not_fit" || lead?.call_list_status === "said_no";
  const isLost = (lead?.pipeline_phase || "").toLowerCase() === "lost";
  const isBlocked = lead?.do_not_call || blockedStatus || isLost;
  const blockReason = lead?.do_not_call ? "Do Not Call" : blockedStatus ? (lead?.call_list_status === "not_fit" ? "Not a Good Fit" : "Said No") : isLost ? "Lost Deal" : null;

  useEffect(() => {
    const now = new Date();
    setCallStartTime(now);
    const timer = setInterval(() => {
      setCallDuration(Math.floor((new Date() - now) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [lead?.id]);

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleComplete = (action, actionNotes = "") => {
    const activity = {
      contact_name: lead.name,
      contact_id: lead.id,
      duration: callDuration,
      timestamp: new Date().toISOString(),
      action,
      notes: actionNotes,
    };
    
    if (action === "said_no") {
      onSaidNo(actionNotes);
    } else if (action === "no_fit") {
      onNoFit();
    } else if (action === "no_answer") {
      onNoAnswer();
    } else {
      onDone();
    }
  };

  return (
    <div className={`bg-gradient-to-br from-card to-card/80 rounded-2xl border overflow-hidden shadow-lg ${isBlocked ? "border-red-700" : "border-primary/30"}`}>
      {/* Blocked banner — red so you never accidentally call a not-fit / said-no / lost contact */}
      {isBlocked && (
        <div className="bg-red-700 text-white px-4 py-2 flex items-center gap-2 text-sm font-semibold">
          <Ban className="w-4 h-4 flex-shrink-0" />
          {blockReason} — do not call this contact
        </div>
      )}
      {/* Header with timer and progress */}
      <div className={`p-6 ${isBlocked ? "bg-gradient-to-r from-red-800 to-red-700" : "bg-gradient-to-r from-primary to-primary/80"} text-white`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-sm opacity-90">Contact {index} of {total}</p>
            <h2 className="text-3xl font-syne font-bold">{lead.name}</h2>
          </div>
          <div className="text-right">
            <div className="text-4xl font-mono font-bold mb-1">{formatTime(callDuration)}</div>
            <p className="text-sm opacity-90">Call Duration</p>
          </div>
        </div>
        
        {/* Progress bar */}
        <div className="w-full h-2 bg-white/30 rounded-full overflow-hidden">
          <div 
            className="h-full bg-white transition-all"
            style={{ width: `${(index / total) * 100}%` }}
          />
        </div>
      </div>

      {/* Contact Details */}
      <div className="p-6 space-y-4">
        {/* Company & Position */}
        {lead.company && (
          <div className="flex items-start gap-3 p-3 bg-primary/5 rounded-lg">
            <Building2 className="w-5 h-5 text-primary flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-muted-foreground uppercase font-semibold">Company</p>
              <p className="text-sm font-medium">{lead.company}</p>
              {lead.job_position && <p className="text-xs text-muted-foreground mt-0.5">{lead.job_position}</p>}
            </div>
          </div>
        )}

        {/* Contact Info Grid */}
        <div className="grid grid-cols-2 gap-3">
          {lead.email && (
            <a href={`mailto:${lead.email}`} className="flex items-start gap-2 p-2.5 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors">
              <Mail className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Email</p>
                <p className="text-xs font-medium truncate text-blue-600 hover:underline">{lead.email}</p>
              </div>
            </a>
          )}

          {lead.phone && (
            <a href={`tel:${lead.phone}`} className="flex items-start gap-2 p-2.5 bg-green-50 hover:bg-green-100 rounded-lg transition-colors">
              <Phone className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Phone</p>
                <p className="text-xs font-medium truncate text-green-600 hover:underline">{lead.phone}</p>
              </div>
            </a>
          )}

          {lead.phone_secondary && (
            <a href={`tel:${lead.phone_secondary}`} className="flex items-start gap-2 p-2.5 bg-green-50 hover:bg-green-100 rounded-lg transition-colors">
              <Phone className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Phone 2</p>
                <p className="text-xs font-medium truncate text-green-600 hover:underline">{lead.phone_secondary}</p>
              </div>
            </a>
          )}

          {lead.website && (
            <a href={lead.website} target="_blank" rel="noreferrer" className="flex items-start gap-2 p-2.5 bg-purple-50 hover:bg-purple-100 rounded-lg transition-colors">
              <Globe className="w-4 h-4 text-purple-600 flex-shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">Website</p>
                <p className="text-xs font-medium truncate text-purple-600 hover:underline">{lead.website.replace(/^https?:\/\//, "")}</p>
              </div>
            </a>
          )}
        </div>

        {/* Address */}
        {(lead.city || lead.state || lead.country) && (
          <div className="flex items-start gap-3 p-3 bg-orange-50 rounded-lg">
            <MapPin className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-xs text-muted-foreground uppercase font-semibold">Location</p>
              <p className="text-sm font-medium">
                {[lead.city, lead.state, lead.country].filter(Boolean).join(", ")}
              </p>
              {lead.street && <p className="text-xs text-muted-foreground mt-0.5">{lead.street} {lead.zip && `${lead.zip}`}</p>}
            </div>
          </div>
        )}

        {/* Additional Info */}
        <div className="grid grid-cols-2 gap-2">
          {lead.call_list_industry && (
            <div className="p-2.5 bg-muted rounded-lg">
              <p className="text-xs text-muted-foreground">Industry</p>
              <p className="text-xs font-medium text-foreground">{lead.call_list_industry}</p>
            </div>
          )}
          {lead.sub_industry && (
            <div className="p-2.5 bg-muted rounded-lg">
              <p className="text-xs text-muted-foreground">Sub Industry</p>
              <p className="text-xs font-medium text-foreground">{lead.sub_industry}</p>
            </div>
          )}
          {lead.source && (
            <div className="p-2.5 bg-muted rounded-lg">
              <p className="text-xs text-muted-foreground">Source</p>
              <p className="text-xs font-medium text-foreground">{lead.source}</p>
            </div>
          )}
          {lead.priority && (
            <div className="p-2.5 bg-muted rounded-lg">
              <p className="text-xs text-muted-foreground">Priority</p>
              <p className="text-xs font-medium text-foreground capitalize">{lead.priority}</p>
            </div>
          )}
          {lead.engagement && (
            <div className="p-2.5 bg-muted rounded-lg">
              <p className="text-xs text-muted-foreground">Engagement</p>
              <p className="text-xs font-medium text-foreground capitalize">{lead.engagement}</p>
            </div>
          )}
        </div>

        {/* Notes */}
        {lead.notes && (
          <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
            <p className="text-xs text-muted-foreground font-semibold mb-1">Notes</p>
            <p className="text-sm text-foreground">{lead.notes}</p>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="p-6 border-t border-border space-y-3">
        {/* Main actions */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => onBookMeeting()}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 py-3 rounded-xl font-semibold hover:from-blue-700 hover:to-blue-800 transition-all shadow-lg shadow-blue-600/30"
          >
            <CheckCircle2 className="w-5 h-5" />
            Book Meeting
          </button>
          <button
            onClick={() => handleComplete("done")}
            className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-green-600 to-green-700 text-white px-4 py-3 rounded-xl font-semibold hover:from-green-700 hover:to-green-800 transition-all shadow-lg shadow-green-600/30"
          >
            <Phone className="w-5 h-5" />
            Called
          </button>
        </div>

        {/* Secondary actions */}
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => setShowNoteInput(true)}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-red-100 text-red-700 hover:bg-red-200 rounded-lg font-medium transition-colors text-xs"
          >
            <X className="w-4 h-4" />
            Said No
          </button>
          <button
            onClick={() => handleComplete("no_fit")}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-orange-100 text-orange-700 hover:bg-orange-200 rounded-lg font-medium transition-colors text-xs"
          >
            <ChevronRight className="w-4 h-4" />
            Not Fit
          </button>
          <button
            onClick={() => handleComplete("no_answer")}
            className="flex items-center justify-center gap-1.5 px-3 py-2.5 bg-gray-100 text-gray-700 hover:bg-gray-200 rounded-lg font-medium transition-colors text-xs"
          >
            <Clock className="w-4 h-4" />
            No Answer
          </button>
        </div>

        {/* Skip button */}
        <button
          onClick={onSkip}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 border-2 border-dashed border-muted-foreground/30 text-muted-foreground hover:border-muted-foreground/50 hover:text-foreground rounded-xl font-medium transition-colors text-sm"
        >
          <SkipForward className="w-4 h-4" />
          Skip This Contact
        </button>
      </div>

      {/* Said No Modal */}
      {showNoteInput && (
        <div className="absolute inset-0 bg-black/40 rounded-2xl flex items-center justify-center p-4">
          <div className="bg-background rounded-xl border border-border p-6 space-y-4 w-full max-w-sm">
            <h3 className="font-syne font-bold text-lg">Why did they say no?</h3>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Enter reason for rejection..."
              rows={3}
              className="w-full px-3 py-2 bg-card border border-border rounded-lg text-sm focus:outline-none resize-none"
            />
            <div className="flex gap-2">
              <button
                onClick={() => setShowNoteInput(false)}
                className="flex-1 px-3 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  handleComplete("said_no", notes);
                  setShowNoteInput(false);
                }}
                className="flex-1 px-3 py-2 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}