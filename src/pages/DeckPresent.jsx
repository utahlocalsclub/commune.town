import { useEffect, useState, useRef } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Loader2, X, Smartphone, Check } from "lucide-react";
import { SlideRenderer } from "@/components/decks/SlideViewUtils";

/**
 * DeckPresent — the MONITOR view (computer). Subscribes to a DeckSession in
 * realtime and renders whichever slide the phone remote has advanced to.
 */
export default function DeckPresent() {
  const { sessionId } = useParams();
  const [session, setSession] = useState(null);
  const [deck, setDeck] = useState(null);
  const [slides, setSlides] = useState([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const videoRef = useRef(null);
  const audioRef = useRef(null);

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
        setDeck(data.deck || null);
        const sl = data.slides || [];
        setSlides(sl);
        if (sl.length && (data.session.total_slides || 0) !== sl.length) {
          base44.entities.DeckSession.update(sessionId, { total_slides: sl.length }).catch(() => {});
        }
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
  const parsed = (() => { try { return JSON.parse(slide?.content || "[]"); } catch { return []; } })();
  const remoteUrl = `${window.location.origin}/remote/${sessionId}`;
  const copy = () => { navigator.clipboard?.writeText(remoteUrl); setCopied(true); setTimeout(() => setCopied(false), 1500); };

  if (loading) return <div className="fixed inset-0 flex items-center justify-center bg-black"><Loader2 className="w-8 h-8 animate-spin text-white" /></div>;
  if (!session) return (
    <div className="fixed inset-0 flex items-center justify-center bg-black text-white text-center">
      <div>
        <p className="text-lg font-semibold">Session not found</p>
        <Link to="/decks" className="text-primary mt-2 inline-block">Back to decks</Link>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black flex flex-col">
      {slide?.audio_url && <audio ref={audioRef} src={slide.audio_url} className="hidden" />}

      {/* Top bar */}
      <div className="absolute top-0 left-0 right-0 z-40 flex items-center justify-between px-4 py-3 bg-gradient-to-b from-black/60 to-transparent">
        <Link to={`/decks/${session.deck_id}`} className="text-white/70 hover:text-white flex items-center gap-1 text-sm"><X className="w-4 h-4" /> Exit</Link>
        <div className="text-white/80 text-sm font-medium truncate max-w-[40%] text-center">{deck?.title} · {idx + 1}/{slides.length}</div>
        <div className="flex items-center gap-2">
          <span className="text-white/50 text-xs hidden sm:inline">Code {session.join_code}</span>
          <button onClick={copy} className="flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 text-white px-2.5 py-1.5 rounded-lg">
            {copied ? <Check className="w-3.5 h-3.5" /> : <Smartphone className="w-3.5 h-3.5" />}
            {copied ? "Copied" : "Phone remote"}
          </button>
        </div>
      </div>

      {/* Slide */}
      <div className="flex-1 flex items-center justify-center">
        {slide ? (
          <div className="w-full h-full relative">
            {slide.type === "slide" && (
              <SlideRenderer slide={slide} deck={deck} parsedElements={parsed} videoRef={videoRef} audioRef={audioRef} />
            )}
            {slide.type === "video" && slide.media_url && (
              <div className="w-full h-full bg-black"><iframe src={slide.media_url} className="w-full h-full" allowFullScreen allow="autoplay" /></div>
            )}
            {slide.type === "cta" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-8 text-center" style={{ backgroundColor: deck?.brand_color || "#0ea5e9" }}>
                {slide.title && <h1 className="font-syne font-bold text-4xl lg:text-5xl mb-4">{slide.title}</h1>}
                {deck?.cta_url && <a href={deck.cta_url} target="_blank" rel="noreferrer" className="px-10 py-4 rounded-xl font-bold text-lg bg-white" style={{ color: deck.brand_color || "#0ea5e9" }}>{deck.cta_text || "Get Started"}</a>}
              </div>
            )}
          </div>
        ) : (
          <div className="text-white text-center"><p>This deck has no slides yet.</p></div>
        )}
      </div>
    </div>
  );
}