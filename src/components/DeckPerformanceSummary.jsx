import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Eye, Users, Share2, TrendingUp, Clock, ChevronDown, ChevronUp } from "lucide-react";

export default function DeckPerformanceSummary({ deckId }) {
  const [slides, setSlides] = useState([]);
  const [views, setViews] = useState([]);
  const [deck, setDeck] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    Promise.all([
      base44.entities.Deck.filter({ id: deckId }),
      base44.entities.Slide.filter({ deck_id: deckId }),
      base44.entities.SlideLinkView.filter({ deck_id: deckId })
    ]).then(([decks, s, v]) => {
      setDeck(decks[0]);
      setSlides(s);
      setViews(v);
      setLoading(false);
    });
  }, [deckId]);

  if (loading) return <div className="text-xs text-muted-foreground">Loading...</div>;
  if (!deck) return null;

  const totalViews = deck.total_views || 0;
  const totalShares = deck.total_shares || 0;
  const totalLeads = deck.total_leads || 0;
  const avgTimeSpent = views.length > 0 
    ? Math.round(views.reduce((sum, v) => sum + (v.total_time_seconds || 0), 0) / views.length / 60)
    : 0;

  // Calculate slide performance
  const slideStats = slides.map(slide => {
    const slideViews = views.filter(v => v.slides_viewed?.includes(slide.id));
    return {
      id: slide.id,
      title: slide.title || `Slide ${slide.order}`,
      views: slideViews.length,
      avgTime: slideViews.length > 0 
        ? Math.round(slideViews.reduce((sum, v) => {
            const timeStr = v.time_per_slide;
            if (!timeStr) return sum;
            const times = typeof timeStr === 'string' ? JSON.parse(timeStr) : timeStr;
            return sum + (times[slide.id] || 0);
          }, 0) / slideViews.length)
        : 0,
      dropoffs: views.filter(v => v.drop_off_slide_id === slide.id).length
    };
  }).sort((a, b) => b.views - a.views);

  return (
    <div className="bg-card rounded-xl border border-border p-4 space-y-3">
      {/* Summary stats */}
      <div className="grid grid-cols-4 gap-2 text-xs">
        <div className="bg-muted/50 rounded-lg p-2.5">
          <p className="text-muted-foreground flex items-center gap-1"><Eye className="w-3 h-3" />Views</p>
          <p className="text-lg font-bold">{totalViews}</p>
        </div>
        <div className="bg-muted/50 rounded-lg p-2.5">
          <p className="text-muted-foreground flex items-center gap-1"><Share2 className="w-3 h-3" />Shares</p>
          <p className="text-lg font-bold">{totalShares}</p>
        </div>
        <div className="bg-muted/50 rounded-lg p-2.5">
          <p className="text-muted-foreground flex items-center gap-1"><Users className="w-3 h-3" />Leads</p>
          <p className="text-lg font-bold">{totalLeads}</p>
        </div>
        <div className="bg-muted/50 rounded-lg p-2.5">
          <p className="text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />Avg Time</p>
          <p className="text-lg font-bold">{avgTimeSpent}m</p>
        </div>
      </div>

      {/* Slide performance toggle */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full flex items-center justify-between py-2 px-3 bg-muted/30 rounded-lg hover:bg-muted/50 transition-colors text-xs font-semibold"
      >
        <span className="flex items-center gap-2"><TrendingUp className="w-3.5 h-3.5" />Slide Performance</span>
        {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>

      {/* Slide details */}
      {expanded && (
        <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
          {slideStats.length === 0 ? (
            <p className="text-muted-foreground italic">No slide data yet</p>
          ) : (
            slideStats.map(stat => (
              <div key={stat.id} className="bg-muted/20 rounded-lg p-2.5 border border-border/50">
                <div className="flex justify-between items-start mb-1">
                  <p className="font-medium truncate">{stat.title}</p>
                  <span className="text-muted-foreground ml-2 flex-shrink-0">{stat.views} views</span>
                </div>
                <div className="flex gap-2 text-muted-foreground text-xs">
                  <span>⏱ {stat.avgTime}s avg</span>
                  {stat.dropoffs > 0 && <span className="text-destructive">↓ {stat.dropoffs} drop-offs</span>}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}