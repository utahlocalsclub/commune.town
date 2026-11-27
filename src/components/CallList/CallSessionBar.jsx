import { Target, Clock, ArrowLeft, ArrowRight, X, Mic, Pause, Play, Monitor, Tablet, Smartphone, Calendar, Link2 } from "lucide-react";

const fmt = (s) => `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;

const DEVICE_ICONS = { computer: Monitor, tablet: Tablet, phone: Smartphone };
const DEVICE_CYCLE = ["computer", "tablet", "phone"];

export default function CallSessionBar({ callsMade, daysGoal, callSeconds, listAvg, overallAvg, sessionCallsDone, sessionTotalTime, goalProgress, currentIndex, contactsLength, sessionMeetings = 0, onPrev, onNext, onSpokeTo, device, listName, onEndSession, onUploadRecording, onPause, onResume, paused, pausedSeconds, onSwitchDevice, onBack }) {
  const mm = Math.floor(callSeconds / 60);
  const ss = callSeconds % 60;
  const timerColor = callSeconds >= 600 ? "text-red-200" : callSeconds >= 300 ? "text-red-100" : callSeconds >= 180 ? "text-yellow-100" : "";
  const goalWidth = Math.min((callsMade / Math.max(daysGoal, 1)) * 100, 100);
  const isCompact = device === "tablet" || device === "phone";

  // === TABLET / PHONE: Thin pinned bar with title, timer, End/Upload ===
  if (isCompact) {
    return (
      <div className="sticky top-0 z-20 bg-gradient-to-r from-primary to-primary/80 text-white shadow-md">
        <div className="flex items-center gap-2 px-3 py-1.5">
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-syne font-bold truncate">{listName}</h1>
            <p className="text-[10px] opacity-90 tabular-nums">
              {currentIndex + 1}/{contactsLength} · {mm}:{String(ss).padStart(2, "0")}
              {paused ? " · Paused" : ""}{pausedSeconds > 0 ? ` · ${fmt(pausedSeconds)}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-1 flex-shrink-0">
            {onBack && (
              <button onClick={onBack} className="p-1.5 bg-white/20 rounded-lg hover:bg-white/30" title="Back to call lists">
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
            )}
            {onSwitchDevice && (() => {
              const DeviceIcon = DEVICE_ICONS[device] || Monitor;
              const nextDevice = DEVICE_CYCLE[(DEVICE_CYCLE.indexOf(device) + 1) % DEVICE_CYCLE.length];
              const NextIcon = DEVICE_ICONS[nextDevice];
              return (
                <button onClick={() => onSwitchDevice(nextDevice)} className="p-1.5 bg-white/20 rounded-lg hover:bg-white/30 flex items-center gap-1" title={`Switch to ${nextDevice}`}>
                  <DeviceIcon className="w-3.5 h-3.5" />
                  <NextIcon className="w-3 h-3 opacity-60" />
                </button>
              );
            })()}
            <button onClick={() => { try { navigator.clipboard?.writeText(window.location.href); } catch (e) {} }} className="p-1.5 bg-white/20 rounded-lg hover:bg-white/30" title="Copy link — open on your other device to sync">
              <Link2 className="w-3.5 h-3.5" />
            </button>
            <div className="text-right mr-1">
              <p className="text-[9px] opacity-80 leading-none">Goal</p>
              <p className="text-xs font-bold tabular-nums leading-tight">{callsMade}/{daysGoal}</p>
            </div>
            {paused ? (
              <button onClick={onResume} className="p-1.5 bg-green-600 rounded-lg hover:bg-green-700" title="Resume"><Play className="w-3.5 h-3.5" /></button>
            ) : (
              <button onClick={onPause} className="p-1.5 bg-white/20 rounded-lg hover:bg-white/30" title="Pause"><Pause className="w-3.5 h-3.5" /></button>
            )}
            <button onClick={onUploadRecording} className="p-1.5 bg-white/20 rounded-lg hover:bg-white/30" title="Upload Recording"><Mic className="w-3.5 h-3.5" /></button>
            <button onClick={onEndSession} className="p-1.5 bg-red-600 rounded-lg hover:bg-red-700" title="End Session"><X className="w-3.5 h-3.5" /></button>
          </div>
        </div>
        {/* Thin progress bar */}
        <div className="h-1 bg-white/20">
          <div className="h-full bg-white/60 transition-all" style={{ width: goalWidth + "%" }} />
        </div>
      </div>
    );
  }

  // === COMPUTER: Full bar with stats + Next Call / Spoke To ===
  return (
    <div className="flex items-stretch gap-2 sm:gap-3">
      <button
        onClick={onPrev}
        disabled={currentIndex === 0}
        className="px-3 sm:px-4 rounded-2xl border border-border bg-card hover:bg-muted disabled:opacity-40 flex items-center justify-center gap-1.5 text-muted-foreground transition-colors flex-shrink-0"
        title="Previous"
      >
        <ArrowLeft className="w-5 h-5" />
        <span className="hidden sm:inline text-xs font-medium">Previous</span>
      </button>

      <div className="flex-1 min-w-0 bg-gradient-to-br from-primary to-primary/80 text-white rounded-2xl p-2.5 sm:p-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-4 items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-1 mb-0.5">
              <Target className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <h3 className="text-[10px] sm:text-xs font-syne font-bold">Daily Goal</h3>
            </div>
            <p className="text-lg sm:text-2xl font-syne font-bold leading-tight tabular-nums">
              {callsMade}<span className="text-xs sm:text-sm opacity-80">/{daysGoal}</span>
            </p>
            <div className="w-full bg-white/20 rounded-full h-1 sm:h-1.5 mt-0.5">
              <div className="bg-white h-full rounded-full transition-all" style={{ width: goalWidth + "%" }} />
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1 mb-0.5">
              <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <h3 className="text-[10px] sm:text-xs font-syne font-bold">Timer</h3>
            </div>
            <p className={"text-lg sm:text-2xl font-syne font-bold leading-tight tabular-nums " + timerColor}>
              {mm}:{String(ss).padStart(2, "0")}
            </p>
            <p className="text-[10px] sm:text-xs opacity-90 hidden sm:block">Session {fmt(sessionTotalTime)}</p>
          </div>

          <div className="min-w-0 hidden md:block">
            <div className="flex items-center gap-1 mb-0.5">
              <Calendar className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <h3 className="text-[10px] sm:text-xs font-syne font-bold">Meetings Booked</h3>
            </div>
            <p className="text-lg sm:text-2xl font-syne font-bold leading-tight tabular-nums">
              {sessionMeetings}<span className="text-xs sm:text-sm opacity-80">/3</span>
            </p>
            <div className="w-full bg-white/20 rounded-full h-1 sm:h-1.5 mt-0.5">
              <div className="bg-white h-full rounded-full transition-all" style={{ width: Math.min((sessionMeetings / 3) * 100, 100) + "%" }} />
            </div>
            <p className="text-[10px] sm:text-xs opacity-90 hidden sm:block">{sessionMeetings >= 5 ? "🎯 Stretch goal hit!" : sessionMeetings >= 3 ? "✅ Goal met! Stretch: 5" : `Goal: 3 · Stretch: 5`}</p>
          </div>

          <div className="min-w-0 hidden md:block">
            <h3 className="text-[10px] sm:text-xs font-syne font-bold mb-0.5">List Progress</h3>
            <p className="text-lg sm:text-2xl font-syne font-bold leading-tight tabular-nums">
              {currentIndex + 1}<span className="text-xs sm:text-sm opacity-80">/{contactsLength}</span>
            </p>
            <p className="text-[10px] sm:text-xs opacity-90">List {fmt(listAvg)} · Overall {fmt(overallAvg)}</p>
          </div>
        </div>
      </div>

      <button
        onClick={onNext}
        className="px-4 sm:px-6 py-2 sm:py-3 bg-primary text-white hover:bg-primary/90 rounded-2xl flex items-center justify-center gap-2 transition-colors shadow-lg shadow-primary/20 flex-shrink-0"
      >
        <ArrowRight className="w-5 h-5" />
        <span className="text-sm font-bold">Next Call</span>
      </button>
    </div>
  );
}