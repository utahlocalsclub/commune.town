import { useState } from "react";
import { Phone, MapPin, Briefcase, Mail, AlertCircle } from "lucide-react";

export default function CallCard({
  lead,
  index,
  total,
  onDone,
  onNoFit,
  onSaidNo,
  onNoAnswer,
  onBookMeeting,
  selectedGoals,
  onGoalToggle,
}) {
  const [showNotes, setShowNotes] = useState(false);
  const [notes, setNotes] = useState("");

  const handleSaidNo = () => {
    onSaidNo(notes);
    setNotes("");
    setShowNotes(false);
  };

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-lg">
      {/* Header */}
      <div className="bg-gradient-to-r from-primary/10 to-primary/5 p-4 border-b border-border">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-2xl md:text-3xl font-syne font-bold">{lead.name}</h2>
          <div className="text-right">
            <p className="text-sm font-medium text-primary">{index} of {total}</p>
            <div className="w-32 h-2 bg-muted rounded-full overflow-hidden mt-1">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{ width: `${(index / total) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Contact Info */}
      <div className="p-6 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {lead.phone && (
            <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-xl cursor-pointer hover:bg-muted transition-colors group">
              <Phone className="w-5 h-5 text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <a href={`tel:${lead.phone}`} className="text-sm font-medium text-primary group-hover:underline">
                  {lead.phone}
                </a>
                {lead.phone_type && <p className="text-xs text-muted-foreground">{lead.phone_type}</p>}
              </div>
            </div>
          )}
          {lead.email && (
            <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-xl">
              <Mail className="w-5 h-5 text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <a href={`mailto:${lead.email}`} className="text-sm font-medium text-primary hover:underline">
                  {lead.email.slice(0, 20)}...
                </a>
              </div>
            </div>
          )}
          {lead.company && (
            <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-xl">
              <Briefcase className="w-5 h-5 text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{lead.company}</p>
                {lead.job_position && <p className="text-xs text-muted-foreground">{lead.job_position}</p>}
              </div>
            </div>
          )}
          {lead.city && (
            <div className="flex items-center gap-3 p-3 bg-muted/50 rounded-xl">
              <MapPin className="w-5 h-5 text-primary flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">{lead.city}{lead.state ? `, ${lead.state}` : ""}</p>
              </div>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex gap-2 flex-wrap pt-2">
          <button
            onClick={onBookMeeting}
            className="flex-1 md:flex-none px-4 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-medium hover:bg-blue-700 transition-all shadow-lg shadow-blue-600/20"
          >
            📅 Book Meeting
          </button>
          <button
            onClick={onDone}
            className="flex-1 md:flex-none px-4 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium hover:bg-green-700 transition-all shadow-lg shadow-green-600/20"
          >
            ✅ Done
          </button>
        </div>
      </div>

      {/* Outcome buttons */}
      <div className="p-6 border-t border-border space-y-2">
        <p className="text-xs font-semibold text-muted-foreground uppercase">Call Outcome</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <button
            onClick={onNoAnswer}
            className="px-3 py-2.5 bg-yellow-100 text-yellow-700 rounded-lg text-xs font-medium hover:bg-yellow-200 transition-colors"
          >
            ⏰ No Answer
          </button>
          <button
            onClick={() => setShowNotes(!showNotes)}
            className="px-3 py-2.5 bg-orange-100 text-orange-700 rounded-lg text-xs font-medium hover:bg-orange-200 transition-colors"
          >
            ❌ Said No
          </button>
          <button
            onClick={onNoFit}
            className="px-3 py-2.5 bg-red-100 text-red-700 rounded-lg text-xs font-medium hover:bg-red-200 transition-colors"
          >
            🚫 Not Fit
          </button>
        </div>

        {showNotes && (
          <div className="mt-3 p-3 bg-muted/50 rounded-xl space-y-2">
            <p className="text-xs font-semibold text-muted-foreground">Why did they say no?</p>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="e.g. Already working with competitor, budget constraints..."
              rows={2}
              className="w-full px-3 py-2 text-xs bg-background border border-border rounded-lg focus:outline-none resize-none"
            />
            <button
              onClick={handleSaidNo}
              className="w-full px-3 py-2 bg-orange-600 text-white rounded-lg text-xs font-medium hover:bg-orange-700 transition-colors"
            >
              Save & Move On
            </button>
          </div>
        )}
      </div>
    </div>
  );
}