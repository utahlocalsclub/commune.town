import { useState, useRef, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { ChevronLeft, ChevronRight, X, Loader2, Clock } from "lucide-react";

const THEME_PRIMARY = "#0ea5e9";

export function normalizeUrl(href) {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^mailto:|^tel:/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

// Parse form question answer routing for a given answer
export function resolveRouting(question, answer) {
  if (!question.routing || question.routing.mode !== "route") {
    return { action: "capture", targetDeckId: null };
  }
  if (question.type === "yesno") {
    const opts = question.routing.yesno_options || [{ label: "Yes" }, { label: "No" }];
    const opt = opts.find(o => o.label === answer);
    return { action: opt?.action || "next", targetDeckId: opt?.targetDeckId || null };
  }
  if (question.type === "either_or" || question.type === "single") {
    const opt = (question.options || []).find(o => o.label === answer);
    return { action: opt?.action || "next", targetDeckId: opt?.targetDeckId || null };
  }
  return { action: "next", targetDeckId: null };
}

// Shared slide renderer — renders elements identically in both viewers
export function SlideRenderer({ slide, deck, parsedElements, formAnswers, onFormAnswer, onButtonClick, videoRef, audioRef }) {
  const slideBg = slide.background_color || deck?.brand_color || THEME_PRIMARY;
  const elements = parsedElements;

  return (
    <div className="w-full h-full relative overflow-hidden" style={{ backgroundColor: slideBg }}>
      {elements.length === 0 ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-white p-8 text-center">
          {slide.title && <h1 className="font-syne font-bold text-4xl lg:text-5xl mb-4 drop-shadow">{slide.title}</h1>}
        </div>
      ) : (
        [...elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0)).map(el => {
          const isFill = el.fillSlide && (el.type === "image" || el.type === "video");
          return (
            <div key={el.id} className="absolute" style={{
              left: `${(el.x / 800) * 100}%`, top: `${(el.y / 450) * 100}%`,
              width: `${(el.w / 800) * 100}%`, height: `${(el.h / 450) * 100}%`,
              zIndex: (el.zIndex || 0) + 1,
            }}>
              {el.type === "text" && (
                <p className="w-full h-full overflow-hidden leading-tight whitespace-pre-wrap"
                  style={{ fontSize: `${(el.fontSize || 24) * 0.125}vw`, color: el.color || "#000", fontWeight: el.bold ? "bold" : "normal", textAlign: el.align || "left", fontFamily: el.fontFamily || "Inter" }}>
                  {el.content}
                </p>
              )}
              {el.type === "image" && el.src && (
                <img src={el.src} alt="" className="w-full h-full" style={{ objectFit: "contain" }} />
              )}
              {el.type === "button" && (
                <button onClick={() => onButtonClick?.(el)}
                  className="w-full h-full flex items-center justify-center rounded-xl font-semibold shadow-lg hover:opacity-90 transition-opacity"
                  style={{ backgroundColor: el.bgColor || "#fff", color: el.textColor || THEME_PRIMARY, fontSize: el.fontSize || 14, fontFamily: el.fontFamily || "Inter", fontWeight: el.bold ? "bold" : "normal" }}>
                  {el.content}
                </button>
              )}
              {el.type === "video" && el.src && (
                <div className="w-full h-full overflow-hidden bg-black">
                  {el.videoType === "youtube" || el.videoType === "vimeo"
                    ? <iframe src={el.src} className="w-full h-full" allowFullScreen allow="autoplay" />
                    : <video ref={videoRef} src={el.src} className="w-full h-full" style={{ objectFit: "contain" }} controls autoPlay />}
                </div>
              )}
              {el.type === "shape" && (
                (() => {
                  const shapeStyle = { width: "100%", height: "100%", backgroundColor: el.fillColor || THEME_PRIMARY, border: el.borderWidth > 0 ? `${el.borderWidth}px solid ${el.borderColor || "#000"}` : "none", borderRadius: el.shape === "circle" ? "50%" : el.shape === "rectangle" ? (el.borderRadius || 0) : 0, opacity: el.opacity ?? 1 };
                  if (el.shape === "triangle") {
                    return <div className="w-full h-full flex items-center justify-center">
                      <div style={{ width: 0, height: 0, borderLeft: `${el.w / 2}px solid transparent`, borderRight: `${el.w / 2}px solid transparent`, borderBottom: `${el.h}px solid ${el.fillColor || THEME_PRIMARY}`, opacity: el.opacity ?? 1 }} />
                    </div>;
                  }
                  return <div style={shapeStyle} />;
                })()
              )}
              {el.type === "form" && (
                <FormRenderer questions={el.questions || []} answers={formAnswers} onAnswer={onFormAnswer} />
              )}
            </div>
          );
        })
      )}
    </div>
  );
}

// Shared form renderer
export function FormRenderer({ questions, answers, onAnswer }) {
  const [textValues, setTextValues] = useState({});

  return (
    <div className="w-full h-full bg-white rounded-xl p-3 overflow-y-auto">
      <div className="space-y-3">
        {questions.map((q, i) => (
          <div key={q.id || i}>
            <label className="text-xs font-semibold text-gray-800 block mb-1.5">{q.label}</label>
            {q.type === "text" && (
              <input value={textValues[q.id] || ""} onChange={e => setTextValues(v => ({ ...v, [q.id]: e.target.value }))}
                onBlur={() => textValues[q.id] && onAnswer?.(q, textValues[q.id])}
                className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" placeholder="Type your answer..." />
            )}
            {(q.type === "single" || q.type === "yesno" || q.type === "either_or") && (
              <div className="flex gap-1.5 flex-wrap">
                {(q.type === "yesno" ? [{ label: "Yes" }, { label: "No" }] : q.options || []).map((opt, j) => (
                  <button key={j} onClick={() => onAnswer?.(q, opt.label)}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-medium transition-all ${answers[q.id] === opt.label ? "border-primary bg-primary text-white" : "border-gray-300 text-gray-700 hover:border-primary/50"}`}>
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// Shared navigation bar
export function ViewerNav({ currentIdx, total, onPrev, onNext, onDotNav, accentColor }) {
  return (
    <div className="flex items-center justify-center gap-4 pb-6 pt-2 flex-shrink-0">
      <button onClick={onPrev} disabled={currentIdx === 0}
        className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-20">
        <ChevronLeft className="w-5 h-5" />
      </button>
      <div className="flex gap-1.5">
        {Array.from({ length: total }).map((_, i) => (
          <button key={i} onClick={() => onDotNav(i)}
            className={`h-1.5 rounded-full transition-all ${i === currentIdx ? "w-6" : "w-1.5 bg-white/30"}`}
            style={{ backgroundColor: i === currentIdx ? (accentColor || THEME_PRIMARY) : undefined }} />
        ))}
      </div>
      <button onClick={onNext} disabled={currentIdx === total - 1}
        className="w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-20">
        <ChevronRight className="w-5 h-5" />
      </button>
    </div>
  );
}

// Get tracking info (IP, device, location)
export async function getTrackingInfo() {
  const ua = navigator.userAgent;
  const isMobile = /Mobile|Android|iPhone|iPod/i.test(ua);
  const isTablet = /iPad|Tablet/i.test(ua);
  const deviceType = isTablet ? "tablet" : isMobile ? "mobile" : "desktop";
  let browser = "Unknown";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\//.test(ua)) browser = "Opera";
  else if (/Chrome\//.test(ua)) browser = "Chrome";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Safari\//.test(ua) && !/Chrome/.test(ua)) browser = "Safari";
  let ip = "", city = "", region = "", country = "";
  try {
    const res = await fetch("https://ipapi.co/json/");
    const data = await res.json();
    ip = data.ip || ""; city = data.city || ""; region = data.region || ""; country = data.country_name || "";
  } catch {}
  return {
    ip_address: ip, device_type: deviceType, browser,
    location_city: city, location_region: region, location_country: country,
    referrer: document.referrer || "",
  };
}

// Hook for journey tracking
export function useJourneyTracking(entryDeckId, slideLinkId, viewerInfo, utmParams) {
  const journeyRef = useRef(null);
  const slideStartTime = useRef(Date.now());
  const deckStartTime = useRef(Date.now());

  const initJourney = async () => {
    const token = `j_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const tracking = await getTrackingInfo().catch(() => ({}));
    try {
      const journey = await base44.entities.ViewerJourney.create({
        session_token: token,
        entry_deck_id: entryDeckId,
        slide_link_id: slideLinkId || "",
        viewer_name: viewerInfo?.name || "",
        viewer_email: viewerInfo?.email || "",
        viewer_phone: viewerInfo?.phone || "",
        deck_visits: [{ deck_id: entryDeckId, deck_title: "", entered_at: new Date().toISOString(), slides_viewed: 0, completed: false }],
        decks_viewed: [entryDeckId],
        total_slides_viewed: 0,
        total_time_seconds: 0,
        utm_source: utmParams?.source || "",
        utm_medium: utmParams?.medium || "",
        utm_campaign: utmParams?.campaign || "",
        created_at: new Date().toISOString(),
        last_active_at: new Date().toISOString(),
        ...tracking,
      });
      journeyRef.current = journey;
      return journey;
    } catch (e) {
      console.error("Journey init error:", e);
      return null;
    }
  };

  const trackSlideView = (deckId, slideIndex, slideTitle) => {
    if (!journeyRef.current) return;
    const elapsed = Math.round((Date.now() - slideStartTime.current) / 1000);
    slideStartTime.current = Date.now();
    base44.entities.ViewerJourney.update(journeyRef.current.id, {
      slide_views: [...(journeyRef.current.slide_views || []), { deck_id: deckId, slide_index: slideIndex, slide_title: slideTitle, time_seconds: elapsed, viewed_at: new Date().toISOString() }],
      total_slides_viewed: (journeyRef.current.total_slides_viewed || 0) + 1,
      last_active_at: new Date().toISOString(),
    }).then(updated => { if (updated) journeyRef.current = { ...journeyRef.current, ...updated }; }).catch(() => {});
  };

  const trackButtonClick = (deckId, slideIndex, buttonLabel, action, targetDeckId) => {
    if (!journeyRef.current) return;
    base44.entities.ViewerJourney.update(journeyRef.current.id, {
      button_clicks: [...(journeyRef.current.button_clicks || []), { deck_id: deckId, slide_index: slideIndex, button_label: buttonLabel, action, target_deck_id: targetDeckId || "", clicked_at: new Date().toISOString() }],
      last_active_at: new Date().toISOString(),
    }).then(updated => { if (updated) journeyRef.current = { ...journeyRef.current, ...updated }; }).catch(() => {});
  };

  const trackFormSubmission = (deckId, slideIndex, questionLabel, answer, routedToDeckId) => {
    if (!journeyRef.current) return;
    base44.entities.ViewerJourney.update(journeyRef.current.id, {
      form_submissions: [...(journeyRef.current.form_submissions || []), { deck_id: deckId, slide_index: slideIndex, question_label: questionLabel, answer, routed_to_deck_id: routedToDeckId || "", submitted_at: new Date().toISOString() }],
      last_active_at: new Date().toISOString(),
    }).then(updated => { if (updated) journeyRef.current = { ...journeyRef.current, ...updated }; }).catch(() => {});
  };

  const trackDeckTransition = async (newDeckId, newDeckTitle) => {
    if (!journeyRef.current) return;
    const elapsed = Math.round((Date.now() - deckStartTime.current) / 1000);
    deckStartTime.current = Date.now();
    const visits = [...(journeyRef.current.deck_visits || [])];
    if (visits.length > 0) { visits[visits.length - 1].exited_at = new Date().toISOString(); visits[visits.length - 1].time_spent_seconds = elapsed; }
    visits.push({ deck_id: newDeckId, deck_title: newDeckTitle, entered_at: new Date().toISOString(), slides_viewed: 0, completed: false });
    const decksViewed = [...new Set([...(journeyRef.current.decks_viewed || []), newDeckId])];
    await base44.entities.ViewerJourney.update(journeyRef.current.id, {
      deck_visits: visits, decks_viewed: decksViewed, last_active_at: new Date().toISOString(),
    }).then(updated => { if (updated) journeyRef.current = { ...journeyRef.current, ...updated }; }).catch(() => {});
  };

  const finalizeJourney = () => {
    if (!journeyRef.current) return;
    const totalSecs = Math.round((Date.now() - deckStartTime.current) / 1000) + (journeyRef.current.total_time_seconds || 0);
    base44.entities.ViewerJourney.update(journeyRef.current.id, {
      total_time_seconds: totalSecs, last_active_at: new Date().toISOString(), completed: true,
      exit_slide_title: journeyRef.current.slide_views?.slice(-1)[0]?.slide_title || "",
    }).catch(() => {});
  };

  return { initJourney, trackSlideView, trackButtonClick, trackFormSubmission, trackDeckTransition, finalizeJourney, journeyRef };
}