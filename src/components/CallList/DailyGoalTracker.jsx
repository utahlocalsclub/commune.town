import { TrendingUp, Target, Zap } from "lucide-react";

export default function DailyGoalTracker({ callsMade, daysGoal = 50 }) {
  const progress = Math.min((callsMade / daysGoal) * 100, 100);
  const remaining = Math.max(daysGoal - callsMade, 0);
  const percentage = Math.round(progress);

  return (
    <div className="bg-gradient-to-br from-primary to-primary/80 text-white rounded-2xl p-6 space-y-4 shadow-xl">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Target className="w-6 h-6" />
        <div>
          <h3 className="text-xl font-syne font-bold">Daily Goal: 50 Calls</h3>
          <p className="text-sm opacity-90">Track your daily outreach</p>
        </div>
      </div>

      {/* Large progress circle */}
      <div className="relative w-32 h-32 mx-auto">
        <svg className="w-full h-full transform -rotate-90" viewBox="0 0 120 120">
          {/* Background circle */}
          <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,0.2)" strokeWidth="8" />
          {/* Progress circle */}
          <circle 
            cx="60" 
            cy="60" 
            r="50" 
            fill="none" 
            stroke="white" 
            strokeWidth="8"
            strokeDasharray={`${(progress / 100) * 314} 314`}
            strokeLinecap="round"
            className="transition-all duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-mono font-bold">{percentage}%</span>
          <span className="text-xs opacity-90">{callsMade}/{daysGoal}</span>
        </div>
      </div>

      {/* Stats */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm">Calls Made</span>
          <span className="text-2xl font-mono font-bold">{callsMade}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-sm">Remaining</span>
          <span className="text-2xl font-mono font-bold text-yellow-200">{remaining}</span>
        </div>
      </div>

      {/* Motivational message */}
      <div className="pt-3 border-t border-white/20">
        {remaining === 0 ? (
          <div className="flex items-center gap-2 text-yellow-200">
            <Zap className="w-4 h-4" />
            <p className="text-sm font-semibold">🎉 Goal reached! Amazing work!</p>
          </div>
        ) : remaining <= 10 ? (
          <div className="flex items-center gap-2 text-yellow-200">
            <TrendingUp className="w-4 h-4" />
            <p className="text-sm font-semibold">Almost there! {remaining} to go!</p>
          </div>
        ) : (
          <p className="text-sm opacity-90">Keep pushing! You're doing great.</p>
        )}
      </div>
    </div>
  );
}