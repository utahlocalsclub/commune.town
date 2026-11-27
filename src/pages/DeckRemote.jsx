import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Loader2, ChevronLeft, ChevronRight, Monitor, X } from "lucide-react";

/**
 * DeckRemote — the PHONE remote. Shows prev/next controls and the current
 * slide number; tapping next/prev updates the DeckSession, which the monitor
 * (DeckPresent) subscribes to in realtime.
 */
export default function DeckRemote() {
  const { sessionId } = useParams();
  const [session, setSession] = useState(null);
  const [slides, setSlides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    let unsub = () => {};
    (async () => {
      try {
        const res = await base44.functions.invoke("publicShare", { action: "present", sessionId });
        const data = res?.data || {};
        if (!active) return;
        if (!data.session) { setSession(null); return; }
        setSession(data.session);
        setSlides(data.slides || []);
        unsub = base44.entities.DeckSession.subscribe((ev) => {
          if (ev.id === sessionId) {
            base44.entities.DeckSession.get(sessionId).then(ns => active && setSession(ns)).catch(() => {});
          }
        });
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; unsub(); };
  }, [sessionId]);

  const idx = Math.max(0, Math.min(session?.current_slide || 0, Math.max(0, slides.length - 1)));
  const slide = slides[idx];

  const go = async (delta) => {
    const next = Math.max(0, Math.min(slides.length - 1, idx + delta));
    if (next === idx || busy) return;
    setBusy(true);
    try {
      await base44.entities.DeckSession.update(sessionId, { current_slide: next });
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-slate-900"><Loader2 className="w-7 h-7 animate-spin text-white" /></div>;
  if (!session) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white text-center">
      <div>
        <p className="text-lg font-semibold">Session not found</p>
        <Link to="/decks" className="text-primary mt-2 inline-block">Back to decks</Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-900 text-white flex flex-col">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <Link to="/decks" className="text-white/60 hover:text-white flex items-center gap-1 text-sm"><X className="w-4 h-4" /> Exit</Link>
        <span className="text-xs text-white/60 flex items-center gap-1"><Monitor className="w-3.5 h-3.5" /> Remote control</span>
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center">
        <p className="text-xs uppercase tracking-wide text-white/50">{session.deck_title || "Deck"}</p>
        <p className="text-6xl font-bold mt-2 leading-none">
          {idx + 1}<span className="text-white/40 text-3xl"> / {slides.length}</span>
        </p>
        <p className="text-white/80 mt-4 text-sm line-clamp-3 max-w-xs">{slide?.title || `Slide ${idx + 1}`}</p>

        <div className="flex gap-1.5 mt-6 flex-wrap justify-center max-w-xs">
          {slides.map((_, i) => (
            <button
              key={i}
              onClick={() => go(i - idx)}
              className={`w-2.5 h-2.5 rounded-full transition-colors ${i === idx ? "bg-primary" : "bg-white/25 hover:bg-white/40"}`}
              aria-label={`Go to slide ${i + 1}`}
            />
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 p-4 max-w-md mx-auto w-full">
        <button
          onClick={() => go(-1)}
          disabled={idx === 0 || busy}
          className="flex items-center justify-center gap-2 py-5 rounded-2xl bg-white/10 hover:bg-white/20 disabled:opacity-30 font-semibold text-lg transition-colors"
        >
          <ChevronLeft className="w-6 h-6" /> Prev
        </button>
        <button
          onClick={() => go(1)}
          disabled={idx >= slides.length - 1 || busy}
          className="flex items-center justify-center gap-2 py-5 rounded-2xl bg-primary hover:bg-primary/90 disabled:opacity-30 font-semibold text-lg transition-colors"
        >
          Next <ChevronRight className="w-6 h-6" />
        </button>
      </div>
    </div>
  );
}