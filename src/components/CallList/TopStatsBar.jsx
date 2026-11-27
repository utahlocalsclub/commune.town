import { Target, Clock, Calendar } from "lucide-react";
import DailyGoalTracker from "./DailyGoalTracker";

const fmt = (s) => `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;

export default function TopStatsBar({ callsMade, daysGoal, callTimer, listAvg, overallAvg, sessionCallsDone, sessionTotalTime, goalProgress, currentIndex, contactsLength, sessionMeetings = 0 }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
      {/* Daily Goal */}
      <DailyGoalTracker callsMade={callsMade} daysGoal={daysGoal} />

      {/* Timer */}
      <div className="bg-card rounded-2xl p-4 border border-border">
        <h3 className="text-xs font-syne font-bold flex items-center gap-1 mb-2"><Clock className="w-3.5 h-3.5" /> Timer</h3>
        <div className="text-center">
          <div className="text-3xl font-syne font-bold text-primary">{Math.floor(callTimer / 60)}:{String(Math.round(callTimer % 60)).padStart(2, '0')}</div>
          <p className="text-xs text-muted-foreground mt-1">5-Min Pacing</p>
        </div>
        <div className="w-full bg-muted rounded-full h-1.5 mt-2">
          <div className="bg-primary h-full rounded-full transition-all" style={{ width: `${(callTimer / 300) * 100}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-1 pt-2 border-t border-border mt-2">
          <div className="text-center"><p className="text-xs text-muted-foreground">List</p><p className="text-xs font-bold text-blue-600">{fmt(listAvg)}</p></div>
          <div className="text-center"><p className="text-xs text-muted-foreground">Overall</p><p className="text-xs font-bold text-purple-600">{fmt(overallAvg)}</p></div>
        </div>
      </div>

      {/* Booked Meetings */}
      <div className="bg-gradient-to-br from-green-600 to-green-700 text-white rounded-2xl p-4">
        <div className="flex items-center gap-1 mb-1"><Calendar className="w-4 h-4" /><h3 className="text-xs font-syne font-bold">Meetings Booked</h3></div>
        <div className="flex items-end justify-between">
          <div><p className="text-2xl font-syne font-bold">{sessionMeetings}<span className="text-sm opacity-80">/3</span></p><p className="text-xs opacity-90">today</p></div>
          <div className="text-right"><p className="text-sm font-bold">{fmt(sessionTotalTime)}</p><p className="text-xs opacity-90">session time</p></div>
        </div>
        <div className="w-full bg-white/20 rounded-full h-1.5 mt-2"><div className="bg-white h-full rounded-full transition-all" style={{ width: `${Math.min((sessionMeetings / 3) * 100, 100)}%` }} /></div>
        <p className="text-[10px] opacity-90 mt-1">{sessionMeetings >= 5 ? "🎯 Stretch goal hit!" : sessionMeetings >= 3 ? "✅ Goal met! Stretch: 5" : "Goal: 3 · Stretch: 5"}</p>
      </div>

      {/* List Progress */}
      <div className="bg-card rounded-2xl p-4 border border-border">
        <h3 className="text-xs font-syne font-bold mb-2">List Progress</h3>
        <div className="space-y-1 text-xs">
          <div className="flex justify-between"><span className="text-muted-foreground">Current</span><span className="font-semibold">{currentIndex + 1} / {contactsLength}</span></div>
          <div className="flex justify-between"><span className="text-muted-foreground">Remaining</span><span className="font-semibold text-primary">{contactsLength - currentIndex - 1}</span></div>
        </div>
        <div className="w-full bg-muted rounded-full h-1.5 mt-2"><div className="bg-primary h-full rounded-full transition-all" style={{ width: `${((currentIndex + 1) / contactsLength) * 100}%` }} /></div>
      </div>
    </div>
  );
}