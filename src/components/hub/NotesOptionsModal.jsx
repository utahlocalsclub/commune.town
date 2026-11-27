import { useState } from "react";
import { X, NotebookPen, FileText, Mic, Video, Lock, Loader2, ArrowRight } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

// Notes-start popup — before the AI starts listening, choose what to capture:
// the word-for-word transcript, an audio recording, and (Gold / team / admin)
// a video recording from the front or back camera. Video preferred: set the
// phone up in a meeting and record the whole thing; audio is kept either way.

export function canRecordVideo(user) {
  return !!(user && (user.plan === "unlimited" || user.team_id || user.role === "admin" || user.role === "super_admin"));
}

export default function NotesOptionsModal({ onClose, onStart, notesCount = 0 }) {
  const { user } = useAuth();
  const videoAllowed = canRecordVideo(user);
  const [transcript, setTranscript] = useState(true);
  const [audio, setAudio] = useState(true);
  const [video, setVideo] = useState(false);
  const [camera, setCamera] = useState("environment");

  const Row = ({ checked, onToggle, icon: Icon, title, desc, disabled, locked }) => (
    <button type="button" disabled={disabled}
      onClick={() => !disabled && onToggle(!checked)}
      className={`w-full flex items-start gap-2.5 p-2.5 rounded-lg border text-left transition-colors ${disabled ? "opacity-50 cursor-not-allowed border-border" : checked ? "border-primary/40 bg-primary/5" : "border-border hover:bg-muted"}`}>
      <Icon className={`w-4 h-4 mt-0.5 flex-shrink-0 ${checked && !disabled ? "text-primary" : "text-muted-foreground"}`} />
      <span className="flex-1 min-w-0">
        <span className="block text-xs font-semibold text-foreground flex items-center gap-1.5">{title}
          {locked && <Lock className="w-3 h-3 text-amber-500" title="Gold members, team members, and admins only" />}
        </span>
        <span className="block text-[10px] text-muted-foreground leading-snug">{desc}</span>
      </span>
      <span className={`w-8 h-4 rounded-full flex items-center px-0.5 flex-shrink-0 mt-0.5 transition-colors ${checked && !disabled ? "bg-primary justify-end" : "bg-muted justify-start"}`}>
        <span className="w-3 h-3 rounded-full bg-white" />
      </span>
    </button>
  );

  return (
    <div className="absolute inset-2 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/70 rounded-2xl" onClick={onClose} />
      <div className="relative w-full max-w-xs bg-card border border-border rounded-2xl shadow-2xl overflow-hidden max-h-[85%] flex flex-col">
        <div className="flex items-center justify-between px-3 py-2.5 border-b border-border flex-shrink-0">
          <p className="text-xs font-bold flex items-center gap-1.5"><NotebookPen className="w-4 h-4 text-amber-500" /> Start taking notes</p>
          <button onClick={onClose} className="p-1 text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-3 space-y-2 overflow-y-auto">
          {notesCount > 0 && (
            <p className="text-[10px] text-muted-foreground">Continuing this session — {notesCount} lines already captured.</p>
          )}
          <Row checked={transcript} onToggle={setTranscript} icon={FileText}
            title="Word-for-word transcript"
            desc="Everything the AI hears, written down line by line." />
          <Row checked={audio} onToggle={setAudio} icon={Mic}
            title="Audio recording"
            desc="Record the audio of the whole session — kept with your notes." />
          <Row checked={video && videoAllowed} onToggle={v => setVideo(v)} icon={Video}
            disabled={!videoAllowed} locked={!videoAllowed}
            title="Video recording"
            desc={videoAllowed ? "Record from your camera the whole time — set the phone up for a meeting, or film a drive for YouTube later." : "Video recording is available on the Gold plan, for team members, and for admins."} />
          {videoAllowed && (
            <div className="flex items-center gap-1.5 pl-8">
              {["environment", "user"].map(c => (
                <button key={c} type="button" onClick={() => setCamera(c)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${camera === c ? "bg-primary text-white border-primary" : "border-border text-muted-foreground hover:bg-muted"}`}>
                  {c === "environment" ? "Back camera" : "Front camera"}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="p-3 pt-0 flex-shrink-0">
          <button
            onClick={() => { if (!transcript && !audio && !(video && videoAllowed)) return; onStart({ transcript, audio, video: video && videoAllowed, camera }); }}
            disabled={!transcript && !audio && !(video && videoAllowed)}
            className="w-full py-2.5 bg-amber-500 text-white rounded-xl text-sm font-bold hover:bg-amber-600 disabled:opacity-40 flex items-center justify-center gap-1.5">
            <Loader2 className="hidden" /><ArrowRight className="w-4 h-4" /> Start notes
          </button>
          <p className="text-[9px] text-muted-foreground text-center mt-1.5">Press the Notes button again to stop — you'll get the transcript, a recap, and your recordings.</p>
        </div>
      </div>
    </div>
  );
}