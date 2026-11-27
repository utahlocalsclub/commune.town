import { Presentation, Link2, Clock, CheckCircle2 } from "lucide-react";

const fmtTime = (s) => s ? `${Math.floor(s / 60)}m ${s % 60}s` : "0s";

export default function DeckEngagementSection({ decks, links }) {
  const totalViews = decks?.totalViews || 0;
  const completion = totalViews ? Math.round(((decks.completedViews || 0) / totalViews) * 100) : 0;
  const linkOpens = links?.opens || 0;
  const linkCompletion = linkOpens ? Math.round(((links.completed || 0) / linkOpens) * 100) : 0;
  return (
    <div className="bg-card rounded-2xl border border-border p-5 shadow-sm">
      <h3 className="font-semibold mb-1 flex items-center gap-2"><Presentation className="w-4 h-4 text-primary" /> Deck &amp; Shared Link Engagement</h3>
      <p className="text-xs text-muted-foreground mb-4">How prospects engage with the decks and links your users send out — across all users.</p>
      <div className="grid grid-cols-2 gap-3 mb-4">
        {[
          { label: "Deck views", value: `${totalViews.toLocaleString()}${decks?.capped ? "+" : ""}`, icon: Presentation },
          { label: "Deck completion rate", value: `${completion}%`, icon: CheckCircle2 },
          { label: "Avg view time", value: fmtTime(decks?.avgTimeSec || 0), icon: Clock },
          { label: "Link opens (completed)", value: `${linkOpens.toLocaleString()}${links?.capped ? "+" : ""} (${linkCompletion}%)`, icon: Link2 },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="bg-muted/50 rounded-xl p-3">
            <Icon className="w-4 h-4 text-primary mb-1" />
            <p className="text-lg font-bold">{value}</p>
            <p className="text-[11px] text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      {(decks?.top || []).length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-muted-foreground uppercase border-b border-border">
                <th className="px-2 py-1.5">Deck</th>
                <th className="px-2 py-1.5 text-right">Views</th>
                <th className="px-2 py-1.5 text-right">Completed</th>
                <th className="px-2 py-1.5 text-right">Engagement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {decks.top.map((d, i) => (
                <tr key={i}>
                  <td className="px-2 py-1.5 font-medium truncate max-w-[200px]">{d.deck}</td>
                  <td className="px-2 py-1.5 text-right">{d.views.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right">{d.completed.toLocaleString()}</td>
                  <td className="px-2 py-1.5 text-right text-primary font-medium">{d.views ? Math.round((d.completed / d.views) * 100) : 0}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No deck views recorded yet.</p>
      )}
    </div>
  );
}