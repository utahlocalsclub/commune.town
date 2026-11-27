import { BarChart3, TrendingUp, Target } from "lucide-react";

export default function DailyMetricsPanel({ stats }) {
  const progress = ((stats?.meetingsScheduled || 0) / 5) * 100;

  return (
    <div className="bg-card rounded-2xl border border-border overflow-hidden">
      <div className="bg-gradient-to-r from-purple-50 to-purple-50/50 dark:from-purple-950/20 dark:to-purple-950/10 p-4 border-b border-border">
        <h3 className="text-sm font-syne font-bold flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-purple-600" />
          Today's Progress
        </h3>
      </div>

      <div className="p-4 space-y-4">
        {/* Meeting progress bar */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-muted-foreground">Meetings Today</p>
            <p className="text-sm font-bold text-primary">{stats?.meetingsScheduled || 0}/5</p>
          </div>
          <div className="w-full h-3 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-blue-500 to-blue-600 transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground mt-1">{progress.toFixed(0)}% of daily goal</p>
        </div>

        {/* Call summary */}
        <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
          <span className="text-xs text-muted-foreground">Calls Made</span>
          <span className="text-lg font-bold text-green-600">{stats?.callsMade || 0}</span>
        </div>

        {/* Date */}
        <div className="text-center pt-2 border-t border-border">
          <p className="text-xs text-muted-foreground">{stats?.date}</p>
        </div>
      </div>
    </div>
  );
}