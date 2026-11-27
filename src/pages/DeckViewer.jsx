import { useEffect, useState, useRef, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { X, Loader2, CalendarClock } from "lucide-react";
import DeckBookingModal from "@/components/decks/DeckBookingModal";
import { SlideRenderer, ViewerNav, normalizeUrl, resolveRouting, useJourneyTracking } from "@/components/decks/SlideViewUtils";

const THEME_PRIMARY = "#0ea5e9";

export default function DeckViewer() {
  const urlParams = new URLSearchParams(window.location.search);
  const pathParts = window.location.pathname.split("/");
  const shareToken = pathParts[pathParts.length - 1];

  const [currentDeckId, setCurrentDeckId] = useState(null);
  const [deck, setDeck] = useState(null);
  const [slides, setSlides] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [leadForm, setLeadForm] = useState({ name: "", email: "", phone: "" });
  const [leadCaptured, setLeadCaptured] = useState(false);
  const [showLeadForm, setShowLeadForm] = useState(false);
  const [formAnswers, setFormAnswers] = useState({});
  const [deckHistory, setDeckHistory] = useState([]);
  const [showBooking, setShowBooking] = useState(false);

  const audioRef = useRef(null);
  const videoRef = useRef(null);
  const timerRef = useRef(null);
  const currentIdxRef = useRef(0);
  const slidesRef = useRef([]);

  const journey = useJourneyTracking(currentDeckId, null, leadForm, {
    source: urlParams.get("utm_source"), medium: urlParams.get("utm_medium"), campaign: urlParams.get("utm_campaign"),
  });

  useEffect(() => { currentIdxRef.current = currentIdx; }, [currentIdx]);
  useEffect(() => { slidesRef.current = slides; }, [slides]);

  // Load deck + slides
  const loadDeck = useCallback(async (idOrToken, isTransition = false) => {
    setLoading(true);
    const payload = String(idOrToken || "").startsWith("dk_")
      ? { action: "deck", token: idOrToken }
      : { action: "linked", token: shareToken, deckId: idOrToken };
    const res = await base44.functions.invoke("publicShare", payload).catch(() => null);
    const data = res?.data || {};
    if (!data.deck) { setLoading(false); return; }
    const loadedSlides = data.slides || [];
    setCurrentDeckId(data.deck.id);
    setDeck(data.deck);
    setSlides(loadedSlides);
    setCurrentIdx(0);
    slidesRef.current = loadedSlides;

    if (isTransition) {
      journey.trackDeckTransition(deckId, data.deck.title);
    }

    // Auto-fill lead info from previous deck
    if (leadCaptured || (leadForm.name || leadForm.email)) {
      // Skip lead form — already captured
      setShowLeadForm(false);
    } else if (data.deck.collect_lead_info) {
      setShowLeadForm(true);
    }

    if (!isTransition) {
      journey.initJourney();
    }
    setLoading(false);
  }, [leadCaptured, leadForm, journey, shareToken]);

  useEffect(() => {
    if (!shareToken || shareToken === "view" || !String(shareToken).startsWith("dk_")) return;
    loadDeck(shareToken);
  }, [shareToken]);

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
    if (currentIdx > 0) {
      journey.trackSlideView(currentDeckId, currentIdx, currentSlide?.title);
      setCurrentIdx(i => i - 1);
    }
  }, [currentIdx, currentDeckId, currentSlide, journey]);

  const handleDotNav = useCallback((i) => {
    journey.trackSlideView(currentDeckId, currentIdx, currentSlide?.title);
    setCurrentIdx(i);
  }, [currentDeckId, currentIdx, currentSlide, journey]);

  const submitLeadForm = async () => {
    if (!leadForm.email && deck?.require_email) return;
    await base44.functions.invoke("publicShare", {
      action: "lead", token: shareToken, name: leadForm.name, email: leadForm.email, phone: leadForm.phone,
      utm_source: urlParams.get("utm_source") || "", utm_medium: urlParams.get("utm_medium") || "", utm_campaign: urlParams.get("utm_campaign") || "",
    });
    setLeadCaptured(true);
    setShowLeadForm(false);
  };

  // Handle button click — supports URL, deck navigation, and end
  const handleButtonClick = (el) => {
    journey.trackButtonClick(currentDeckId, currentIdx, el.content, el.action, el.targetDeckId);

    if (el.action === "url") {
      const url = normalizeUrl(el.href);
      if (url) window.open(url, "_blank");
    } else if (el.action === "deck" && el.targetDeckId) {
      setDeckHistory(prev => [...prev, currentDeckId]);
      setCurrentDeckId(el.targetDeckId);
      loadDeck(el.targetDeckId, true);
    } else if (el.action === "end") {
      setCurrentIdx(slides.length - 1);
    }
  };

  // Handle form answer — supports capture-only and routing (including deck navigation)
  const handleFormAnswer = (question, answer) => {
    const newAnswers = { ...formAnswers, [question.id]: answer };
    setFormAnswers(newAnswers);

    // Save lead data
    try {
      base44.functions.invoke("publicShare", {
        action: "lead", token: shareToken, name: leadForm.name || "Anonymous", email: leadForm.email || "",
        form_responses: JSON.stringify(newAnswers),
      }).catch(() => {});
    } catch {}

    // Resolve routing
    const { action, targetDeckId } = resolveRouting(question, answer);
    journey.trackFormSubmission(currentDeckId, currentIdx, question.label, answer, action === "deck" ? targetDeckId : null);

    // Notify sender
    if (question.routing?.notify_sender) {
      base44.functions.invoke("notifyDeckResponse", {
        deckId: deck?.id, deckTitle: deck?.title, question: question.label, answer,
        fromName: leadForm.name || "Anonymous", fromEmail: leadForm.email || "",
      }).catch(() => {});
    }

    // Execute routing
    setTimeout(() => {
      if (action === "end") {
        setCurrentIdx(slides.length - 1);
      } else if (action === "deck" && targetDeckId) {
        setDeckHistory(prev => [...prev, currentDeckId]);
        setCurrentDeckId(targetDeckId);
        loadDeck(targetDeckId, true);
      } else if (action === "next") {
        handleNext();
      }
      // If action === "capture", do nothing — just recorded the data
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
    const handler = () => { journey.trackSlideView(currentDeckId, currentIdxRef.current, slidesRef.current[currentIdxRef.current]?.title); journey.finalizeJourney(); };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [currentDeckId, journey]);

  if (loading) return (
    <div className="fixed inset-0 flex items-center justify-center bg-black"><Loader2 className="w-8 h-8 animate-spin text-white" /></div>
  );

  if (!deck) return (
    <div className="fixed inset-0 flex items-center justify-center bg-black text-white text-center">
      <div><h1 className="text-2xl font-bold mb-2">Deck not found</h1><p className="text-gray-400">This deck may have been removed or the link is incorrect.</p></div>
    </div>
  );

  // Lead capture gate
  if (showLeadForm && !leadCaptured) {
    return (
      <div className="fixed inset-0 flex items-center justify-center p-4" style={{ backgroundColor: deck.brand_color || THEME_PRIMARY }}>
        <div className="bg-white rounded-2xl p-8 w-full max-w-md shadow-2xl">
          {deck.logo_url && <img src={deck.logo_url} alt="Logo" className="h-12 object-contain mb-6" />}
          <h1 className="font-syne font-bold text-2xl mb-2">{deck.lead_magnet_title || "Access This Deck"}</h1>
          <p className="text-gray-500 text-sm mb-6">{deck.lead_magnet_description || "Enter your info to view this presentation."}</p>
          <div className="space-y-3">
            {deck.require_name && <input value={leadForm.name} onChange={e => setLeadForm(f => ({ ...f, name: e.target.value }))} placeholder="Your name" className="w-full px-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />}
            {deck.require_email && <input value={leadForm.email} onChange={e => setLeadForm(f => ({ ...f, email: e.target.value }))} placeholder="Your email" type="email" className="w-full px-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />}
            {deck.require_phone && <input value={leadForm.phone} onChange={e => setLeadForm(f => ({ ...f, phone: e.target.value }))} placeholder="Your phone" className="w-full px-4 py-3 border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />}
          </div>
          <button onClick={submitLeadForm} style={{ backgroundColor: deck.brand_color || THEME_PRIMARY }} className="mt-4 w-full py-3 rounded-xl text-white font-semibold hover:opacity-90 transition-opacity">View Presentation →</button>
          <p className="text-xs text-gray-400 text-center mt-3">We respect your privacy. No spam.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black flex flex-col">
      {currentSlide?.audio_url && <audio ref={audioRef} src={currentSlide.audio_url} className="hidden" />}

      {/* Progress bar */}
      <div className="fixed top-0 left-0 right-0 z-50 h-0.5 bg-white/20">
        <div className="h-full bg-white transition-all duration-500" style={{ width: `${((currentIdx + 1) / slides.length) * 100}%` }} />
      </div>
      <div className="absolute top-3 right-4 z-40 text-white/50 text-sm font-medium">{currentIdx + 1} / {slides.length}</div>
      <a href="/decks" className="absolute top-3 left-4 z-40 text-white/50 hover:text-white text-sm flex items-center gap-1"><X className="w-4 h-4" /> Exit</a>

      {/* Deck transition breadcrumb */}
      {deckHistory.length > 0 && (
        <div className="absolute top-3 left-20 z-40 text-white/40 text-xs flex items-center gap-1">
          {deckHistory.length > 0 && <span>↳ Jumped from {deckHistory.length} deck{deckHistory.length > 1 ? "s" : ""}</span>}
        </div>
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
            {currentSlide.type === "cta" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-8 text-center" style={{ backgroundColor: deck.brand_color || THEME_PRIMARY }}>
                {currentSlide.title && <h1 className="font-syne font-bold text-4xl lg:text-5xl mb-4 drop-shadow">{currentSlide.title}</h1>}
                {deck.cta_url && <a href={normalizeUrl(deck.cta_url)} target="_blank" rel="noreferrer" className="inline-block px-10 py-4 rounded-xl font-bold text-lg shadow-2xl hover:scale-105 transition-transform" style={{ backgroundColor: "white", color: deck.brand_color || THEME_PRIMARY }}>{deck.cta_text || "Get Started →"}</a>}
              </div>
            )}
          </div>
        ) : <div className="text-center text-white"><h1 className="font-syne font-bold text-3xl">This deck has no slides yet.</h1></div>}
      </div>

      {/* End-of-deck booking offer — appears when the lead reaches the last slide */}
      {currentIdx === slides.length - 1 && slides.length > 0 && (
        <button
          onClick={() => setShowBooking(true)}
          className="absolute bottom-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-5 py-2.5 rounded-full bg-white shadow-2xl hover:scale-105 transition-transform font-semibold text-sm whitespace-nowrap"
          style={{ color: deck.brand_color || THEME_PRIMARY }}
        >
          <CalendarClock className="w-4 h-4" /> Ready to talk? Book a call
        </button>
      )}
      {showBooking && <DeckBookingModal deck={deck} leadForm={leadForm} onClose={() => setShowBooking(false)} />}

      <ViewerNav currentIdx={currentIdx} total={slides.length} onPrev={handlePrev} onNext={handleNext} onDotNav={handleDotNav} accentColor={deck.brand_color} />
    </div>
  );
}