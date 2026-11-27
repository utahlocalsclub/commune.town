import { useEffect, useState, useRef, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Clock } from "lucide-react";
import { SlideRenderer, ViewerNav, resolveRouting, useJourneyTracking, getTrackingInfo } from "@/components/decks/SlideViewUtils";

const THEME_PRIMARY = "#0ea5e9";

export default function SharedDeckViewer() {
  const pathParts = window.location.pathname.split("/");
  const token = pathParts[pathParts.length - 1];

  const [link, setLink] = useState(null);
  const [currentDeckId, setCurrentDeckId] = useState(null);
  const [deck, setDeck] = useState(null);
  const [slides, setSlides] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expired, setExpired] = useState(false);
  const [formAnswers, setFormAnswers] = useState({});
  const [deckHistory, setDeckHistory] = useState([]);

  const currentIdxRef = useRef(0);
  const slidesRef = useRef([]);
  const viewRef = useRef(null);
  const slideStartTimeRef = useRef(Date.now());
  const audioRef = useRef(null);
  const videoRef = useRef(null);
  const timerRef = useRef(null);

  const viewerInfo = { name: link?.contact_name, email: link?.contact_email, phone: link?.contact_phone };
  const journey = useJourneyTracking(link?.deck_id, link?.id, viewerInfo, { source: link?.utm_source, medium: link?.utm_medium, campaign: link?.utm_campaign });

  useEffect(() => { currentIdxRef.current = currentIdx; }, [currentIdx]);

  // Track slide view on SlideLinkView
  useEffect(() => {
    if (viewRef.current && currentSlide) {
      const elapsed = Math.round((Date.now() - slideStartTimeRef.current) / 1000);
      slideStartTimeRef.current = Date.now();
      const existing = viewRef.current.slides_viewed || [];
      base44.entities.SlideLinkView.update(viewRef.current.id, {
        slides_viewed: existing.includes(currentSlide.id) ? existing : [...existing, currentSlide.id],
        last_slide_index: currentIdx,
        total_time_seconds: (viewRef.current.total_time_seconds || 0) + elapsed,
      }).then(updated => { if (updated) viewRef.current = { ...viewRef.current, ...updated }; }).catch(() => {});
    }
  }, [currentIdx]);
  useEffect(() => { slidesRef.current = slides; }, [slides]);

  // Load deck + slides
  const loadDeck = useCallback(async (deckId, isTransition = false) => {
    setLoading(true);
    const res = await base44.functions.invoke("publicShare", { action: "linked", token, deckId }).catch(() => null);
    const data = res?.data || {};
    if (!data.deck) { setLoading(false); return; }
    const allSlides = data.slides || [];
    setDeck(data.deck);
    let filtered = allSlides;
    // Only apply slide_ids filter to the initial deck (from the link), not branched decks
    if (!isTransition && link?.slide_ids?.length > 0) {
      filtered = link.slide_ids.map(id => allSlides.find(s => s.id === id)).filter(Boolean);
    }
    setSlides(filtered);
    setCurrentIdx(0);
    slidesRef.current = filtered;

    if (isTransition) journey.trackDeckTransition(deckId, data.deck.title);
    setLoading(false);
  }, [link, journey, token]);

  useEffect(() => {
    if (!token) return;
    base44.functions.invoke("publicShare", { action: "link", token }).then(async (res) => {
      const sl = res?.data?.link;
      if (!sl || sl.is_active === false) { setLoading(false); setExpired(true); return; }
      setLink(sl);
      setDeck(res.data.deck);
      let filtered = res.data.slides || [];
      if (sl.slide_ids?.length > 0) {
        filtered = sl.slide_ids.map(id => filtered.find(s => s.id === id)).filter(Boolean);
      }
      setSlides(filtered);
      slidesRef.current = filtered;
      setCurrentDeckId(sl.deck_id);
      setCurrentIdx(0);
      setLoading(false);

      const tracking = await getTrackingInfo().catch(() => ({}));
      const view = await base44.entities.SlideLinkView.create({
        slide_link_id: sl.id, deck_id: sl.deck_id, opened_at: new Date().toISOString(),
        slides_viewed: [], total_time_seconds: 0, last_slide_index: 0,
        ...tracking,
      });
      viewRef.current = view;
      slideStartTimeRef.current = Date.now();
      journey.initJourney();
    }).catch(() => { setExpired(true); setLoading(false); });
  }, [token]);

  const currentSlide = slides[currentIdx];
  const parsedElements = (() => {
    if (!currentSlide) return [];
    try { return JSON.parse(currentSlide.content || "[]"); } catch { return []; }
  })();

  const handleNext = useCallback(() => {
    if (currentIdx < slides.length - 1) {
      journey.trackSlideView(currentDeckId, currentIdx, currentSlide?.title);
      setCurrentIdx(i => i + 1);
    }
  }, [currentIdx, slides.length, currentSlide, currentDeckId, journey]);

  const handlePrev = useCallback(() => {
    if (currentIdx > 0) { journey.trackSlideView(currentDeckId, currentIdx, currentSlide?.title); setCurrentIdx(i => i - 1); }
  }, [currentIdx, currentDeckId, currentSlide, journey]);

  const handleDotNav = useCallback((i) => { journey.trackSlideView(currentDeckId, currentIdx, currentSlide?.title); setCurrentIdx(i); }, [currentDeckId, currentIdx, currentSlide, journey]);

  // Handle button click
  const handleButtonClick = (el) => {
    journey.trackButtonClick(currentDeckId, currentIdx, el.content, el.action, el.targetDeckId);
    if (el.action === "url") {
      const url = el.href?.trim();
      if (url) { const full = /^https?:\/\//i.test(url) ? url : `https://${url}`; window.open(full, "_blank"); }
    } else if (el.action === "deck" && el.targetDeckId) {
      setDeckHistory(prev => [...prev, currentDeckId]);
      setCurrentDeckId(el.targetDeckId);
      loadDeck(el.targetDeckId, true);
    } else if (el.action === "end") {
      setCurrentIdx(slides.length - 1);
    }
  };

  // Handle form answer
  const handleFormAnswer = (question, answer) => {
    const newAnswers = { ...formAnswers, [question.id]: answer };
    setFormAnswers(newAnswers);
    try {
      base44.functions.invoke("publicShare", { action: "lead", deckId: currentDeckId, slide_link_id: link?.id, name: link?.contact_name || "Shared Link Viewer", form_responses: JSON.stringify(newAnswers) }).catch(() => {});
    } catch {}
    if (question.routing?.notify_sender) {
      base44.functions.invoke("notifyDeckResponse", { deckId: currentDeckId, deckTitle: deck?.title, question: question.label, answer, fromName: link?.contact_name || "Anonymous" }).catch(() => {});
    }
    const { action, targetDeckId } = resolveRouting(question, answer);
    journey.trackFormSubmission(currentDeckId, currentIdx, question.label, answer, action === "deck" ? targetDeckId : null);
    setTimeout(() => {
      if (action === "end") setCurrentIdx(slides.length - 1);
      else if (action === "deck" && targetDeckId) { setDeckHistory(prev => [...prev, currentDeckId]); setCurrentDeckId(targetDeckId); loadDeck(targetDeckId, true); }
      else if (action === "next") handleNext();
    }, 600);
  };

  // Audio autoplay + advance
  useEffect(() => {
    if (audioRef.current) {
      if (currentSlide?.audio_autoplay) audioRef.current.play().catch(() => {});
      audioRef.current.onended = currentSlide?.audio_advance_on_complete ? () => handleNext() : null;
    }
  }, [currentIdx, currentSlide?.audio_autoplay, currentSlide?.audio_advance_on_complete, handleNext]);

  // Video advance on complete
  useEffect(() => {
    if (videoRef.current) {
      const videoEl = parsedElements.find(e => e.type === "video" && e.src && e.advanceOnComplete);
      if (videoEl) videoRef.current.onended = () => handleNext();
    }
  }, [currentIdx, handleNext]);

  // Slide auto-advance timer
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    const secs = currentSlide?.auto_advance_seconds;
    if (secs && secs > 0) timerRef.current = setTimeout(() => handleNext(), secs * 1000);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [currentIdx, currentSlide?.auto_advance_seconds, handleNext]);

  // Track on unmount
  useEffect(() => {
    const handler = () => {
      journey.trackSlideView(currentDeckId, currentIdxRef.current, slidesRef.current[currentIdxRef.current]?.title);
      journey.finalizeJourney();
      if (viewRef.current) {
        const exitSlide = slidesRef.current[currentIdxRef.current];
        base44.entities.SlideLinkView.update(viewRef.current.id, {
          closed_at: new Date().toISOString(),
          completed: currentIdxRef.current >= (slidesRef.current.length - 1),
          exit_slide_title: exitSlide?.title || "",
          drop_off_slide_title: exitSlide?.title || "",
          drop_off_slide_id: exitSlide?.id || "",
          last_slide_index: currentIdxRef.current,
        }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [currentDeckId, journey]);

  if (loading) return (
    <div className="fixed inset-0 flex items-center justify-center bg-black"><Loader2 className="w-8 h-8 animate-spin text-white" /></div>
  );

  if (expired || !deck) return (
    <div className="fixed inset-0 flex items-center justify-center bg-black text-white text-center p-6">
      <div>
        <Clock className="w-16 h-16 mx-auto mb-4 text-white/40" />
        <h1 className="text-2xl font-bold mb-2">{expired ? "This link has expired" : "Link not found"}</h1>
        <p className="text-gray-400">This shared link is no longer available.</p>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black flex flex-col">
      {currentSlide?.audio_url && <audio ref={audioRef} src={currentSlide.audio_url} className="hidden" />}

      {/* Progress bar */}
      <div className="fixed top-0 left-0 right-0 z-50 h-0.5 bg-white/10">
        <div className="h-full bg-primary transition-all duration-500" style={{ width: `${((currentIdx + 1) / slides.length) * 100}%` }} />
      </div>
      <div className="absolute top-3 right-4 z-40 text-sm font-medium text-white/40">{currentIdx + 1} / {slides.length}</div>
      {deckHistory.length > 0 && (
        <div className="absolute top-3 left-4 z-40 text-white/40 text-xs">↳ Jumped from {deckHistory.length} deck{deckHistory.length > 1 ? "s" : ""}</div>
      )}

      {/* Slide content */}
      <div className="flex-1 flex items-center justify-center">
        {currentSlide ? (
          <div className="w-full h-full relative">
            {currentSlide.type === "slide" && (
              <SlideRenderer slide={currentSlide} deck={deck} parsedElements={parsedElements} formAnswers={formAnswers}
                onFormAnswer={handleFormAnswer} onButtonClick={handleButtonClick} videoRef={videoRef} audioRef={audioRef} />
            )}
            {currentSlide.type === "video" && currentSlide.media_url && (
              <div className="w-full h-full bg-black"><iframe src={currentSlide.media_url} className="w-full h-full" allowFullScreen allow="autoplay" /></div>
            )}
          </div>
        ) : <p className="text-gray-400">No slides available.</p>}
      </div>

      <ViewerNav currentIdx={currentIdx} total={slides.length} onPrev={handlePrev} onNext={handleNext} onDotNav={handleDotNav} accentColor={deck.brand_color} />
    </div>
  );
}