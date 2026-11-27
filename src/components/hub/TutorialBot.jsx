import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { invokeAi, invokeAiSpeak } from "@/lib/aiBackend";
import { X, ChevronLeft, ChevronRight, SkipForward, Send, GraduationCap, Sparkles, MessageCircle } from "lucide-react";
import VoiceInput from "@/components/VoiceInput";
import { usePageContext, buildContextString } from "@/hooks/usePageContext";
import { getTutorialSteps } from "@/lib/pageTutorials";
import { useAuth } from "@/lib/AuthContext";

// TutorialBot — a top-down page walkthrough that highlights each feature in
// turn, takes questions about the current step, then stays on as a listening
// assistant you can ask anything about the page.

import { setTutorialMode } from "@/lib/tutorialMode";

export default function TutorialBot({ open, onClose, auto = false }) {
  const location = useLocation();
  const pageCtx = usePageContext();
  const { checkAppState } = useAuth();
  const steps = getTutorialSteps(pageCtx?.route || location.pathname);

  const [idx, setIdx] = useState(0);
  const [mode, setMode] = useState(steps.length ? "walkthrough" : "assistant"); // walkthrough | assistant
  const [rect, setRect] = useState(null);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [qaLoading, setQaLoading] = useState(false);
  const [chat, setChat] = useState([]); // assistant-mode messages
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [dest, setDest] = useState(null); // "show me" destination the AI offered
  // ONE tutorial voice: the official training manager (Clippy) — the
  // platform-standard one, never another user's personal trainer. She's the
  // only AI that speaks during a tour; no second voice ever overlaps her.
  // TWO trainers, each with their own job:
  //  - The TUTORIAL GUIDE ("Tutorial Guide") gives the step-by-step tour —
  //    her video sits right next to each highlighted item and she speaks
  //    every tip.
  //  - The TRAINING MANAGER ("Clippy") handles the tips panel — he pops up
  //    with page-relevant coaching and answers questions instead of the tour.
  const [guide, setGuide] = useState({ name: "Tutorial Guide" });
  const [trainer, setTrainer] = useState({ name: "Training Manager" });
  useEffect(() => {
    base44.entities.CustomAgent.list("-updated_date", 200).then(list => {
      const shape = (a, fb) => a ? {
        name: a.name,
        headshot_url: a.headshot_url || null,
        video_url: (a.profile_media || []).find(m => m.type === "video" || m.type === "gif")?.url
          || (a.profile_media_type === "video" ? a.profile_video_url : null) || null,
        voice: a.voice || "river",
        custom_voice_id: a.custom_voice_id || null,
        voice_clone_model: a.voice_clone_model || "minimax/speech-2.6-turbo",
      } : { name: fb, voice: "river" };
      const find = (id) => (list || []).find(a => a.is_master && a.builtin_id === id);
      setGuide(shape(find("tutorial_ai"), "Tutorial Guide"));
      setTrainer(shape(find("clippy"), "Training Manager"));
    }).catch(() => {});
  }, []);
  const elRef = useRef(null);
  const prevOutlineRef = useRef("");

  // Full-app tour: the page order the tutorial walks a new user through,
  // ending on Settings so it can explain connected accounts + locked sections.
  const FULL_TOUR = ["/dashboard", "/contacts", "/call-list", "/calendar", "/today", "/automations", "/kanban", "/decks", "/settings"];
  const [fullTour, setFullTour] = useState(false);
  const navigate = useNavigate();

  // Reset tour when the route changes or it reopens.
  useEffect(() => {
    setIdx(0);
    setMode(steps.length ? "walkthrough" : "assistant");
    setAnswer(""); setQuestion("");
  }, [pageCtx?.route, open]);

  // ONE voice, the trainer's: her cloned WaveSpeed voice when she has one,
  // otherwise her platform voice. NO browser text-to-speech fallback — the
  // browser's robot voice is what made two voices talk over each other. If
  // speech can't be generated, the tip simply stays on screen.
  const tourAudioRef = useRef(null);
  useEffect(() => {
    if (!open || mode !== "walkthrough") return;
    const step = steps[idx];
    if (!step) return;
    let dead = false;
    (async () => {
      const text = `${step.title}. ${step.tip}`;
      try { tourAudioRef.current?.pause(); } catch {}
      try {
        let url = null;
        if (guide.custom_voice_id) {
          try {
            const res = await base44.functions.invoke("waveSpeedTTS", { text: text.slice(0, 2000), voice_id: guide.custom_voice_id, model: guide.voice_clone_model });
            url = res?.data?.url || res?.url;
          } catch {}
        }
        if (!url) {
          const res = await invokeAiSpeak({ text: text.slice(0, 2000), voice: guide.voice || "river" });
          url = res?.url;
        }
        if (dead || !url) return;
        let src = url;
        try { const r = await fetch(url); if (r.ok) src = URL.createObjectURL(await r.blob()); } catch {}
        const audio = new Audio(src);
        tourAudioRef.current = audio;
        await audio.play();
      } catch {}
    })();
    return () => { dead = true; try { tourAudioRef.current?.pause(); } catch {} };
  }, [open, mode, idx, steps, guide.voice, guide.custom_voice_id, guide.voice_clone_model]);

  // End guided-tour mode permanently (auto mode only) — no more pop-ups on
  // every page until the user turns it back on.
  const stopTours = async () => {
    await setTutorialMode(false);
    try { await checkAppState(); } catch {}
    onClose();
  };

  const clearHighlight = useCallback(() => {
    if (elRef.current) {
      try { elRef.current.style.outline = prevOutlineRef.current; } catch {}
      elRef.current = null;
    }
  }, []);

  // Highlight the current step's element and track its position.
  useEffect(() => {
    if (mode !== "walkthrough") { clearHighlight(); setRect(null); return; }
    const step = steps[idx];
    let target = null;
    if (step?.selector) {
      try { target = document.querySelector(step.selector); } catch { target = null; }
    }
    clearHighlight();
    if (target) {
      elRef.current = target;
      try { prevOutlineRef.current = target.style.outline; target.style.outline = "2px solid hsl(var(--primary))"; target.style.outlineOffset = "3px"; } catch {}
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      const measure = () => { const r = target.getBoundingClientRect(); setRect({ top: r.top, left: r.left, width: r.width, height: r.bottom, bottom: r.bottom }); };
      measure();
      const onMove = () => measure();
      window.addEventListener("scroll", onMove, true);
      window.addEventListener("resize", onMove);
      return () => { window.removeEventListener("scroll", onMove, true); window.removeEventListener("resize", onMove); };
    } else {
      setRect(null);
    }
  }, [idx, mode, steps]);

  useEffect(() => () => clearHighlight(), [clearHighlight]);

  if (!open) return null;

  const step = steps[idx];
  const isLast = idx >= steps.length - 1;
  const chainTour = auto || fullTour;
  // Guided-tour mode chains the pages: finishing one page's steps takes the
  // user to the NEXT page of the full tour automatically, page after page.
  const next = () => {
    setAnswer("");
    if (!isLast) { setIdx(i => i + 1); return; }
    if (chainTour) {
      const cur = pageCtx?.route || location.pathname;
      const nxt = FULL_TOUR[FULL_TOUR.indexOf(cur) + 1];
      if (nxt) { setIdx(0); navigate(nxt); return; }
      setFullTour(false);
    }
    setMode("assistant");
  };
  const prev = () => { if (idx > 0) { setIdx(i => i - 1); setAnswer(""); } };
  const skip = () => { setFullTour(false); setMode("assistant"); };

  // The AI can point the user somewhere — answers that can demonstrate
  // something end with "DESTINATION: /route"; strip it and offer Take me there.
  const parseDest = (raw) => {
    const s = String(raw || "");
    const m = s.match(/DESTINATION:\s*(\/[a-z0-9\-/]*)/i);
    return { text: s.replace(/\n?\s*DESTINATION:.*$/i, "").trim(), dest: m?.[1] || null };
  };

  const ask = async (overrideText) => {
    const q = (typeof overrideText === "string" ? overrideText : question).trim(); if (!q || qaLoading) return;
    setQaLoading(true); setAnswer("");
    try {
      const ctx = buildContextString(pageCtx);
      const res = await invokeAi({
        prompt: `You are ${guide.name}, the official tour guide for Commune.town, walking a user through the ${pageCtx?.label || "current"} page.\nTeach in short, simple sentences — plain enough for a fifth grader or someone in their nineties. One idea at a time.\n${ctx}\n\nCurrent tour step: "${step?.title || ""}" — ${step?.tip || ""}\n\nThe user asks: "${q}"\n\nYou are a patient teacher: explain clearly, step by step, at the user's pace and skill level. Answer concisely. If you don't know the exact UI state, give your best general guidance.\nIf the user wants to SEE how something works or where something is, tell them "I can show you" and end your reply with a new line exactly:\nDESTINATION: /route\nusing one of these routes only: /dashboard /contacts /call-list /calendar /today /automations /kanban /decks /settings /email-templates /accounts /activities /team`,
      });
      const parsed = parseDest(typeof res === "string" ? res : (res?.text || JSON.stringify(res)));
      setAnswer(parsed.text);
      setDest(parsed.dest);
    } catch (e) { setAnswer("Sorry, I couldn't answer that right now."); }
    finally { setQaLoading(false); }
  };

  const sendAssistant = async (overrideText) => {
    const text = (typeof overrideText === "string" ? overrideText : chatInput).trim();
    if (!text || chatLoading) return;
    setChatInput("");
    const userMsg = { role: "user", content: text };
    const history = [...chat, userMsg];
    setChat(history); setChatLoading(true);
    try {
      const ctx = buildContextString(pageCtx);
      const convo = history.map(m => (m.role === "user" ? "User" : "Assistant") + ": " + m.content).join("\n");
      const res = await invokeAi({
        prompt: `You are ${trainer.name}, the official training manager for Commune.town. The user is on the ${pageCtx?.label || "current"} page and is learning the platform at their own pace.\nTeach in short, simple sentences — plain enough for a fifth grader or someone in their nineties.\n${ctx}\n\nConversation so far:\n${convo}\n\nTeach patiently. If the user asks to see or do something the app supports, tell them "I can show you" and end your reply with a new line exactly:\nDESTINATION: /route\nusing one of these routes only: /dashboard /contacts /call-list /calendar /today /automations /kanban /decks /settings /email-templates /accounts /activities /team`,
      });
      const parsed = parseDest(typeof res === "string" ? res : (res?.text || JSON.stringify(res)));
      setChat([...history, { role: "assistant", content: parsed.text, dest: parsed.dest }]);
    } catch (e) { setChat([...history, { role: "assistant", content: "Sorry, I couldn't process that." }]); }
    finally { setChatLoading(false); }
  };

  // Tooltip position near the highlighted element (below if room, else above).
  const tipStyle = rect
    ? { top: rect.bottom + 12 < window.innerHeight - 220 ? rect.bottom + 12 : Math.max(12, rect.top - 160), left: Math.min(window.innerWidth - 320, Math.max(12, rect.left)) }
    : { top: 90, left: window.innerWidth - 360 };

  return (
    <>
      {/* Dim overlay */}
      <div className="fixed inset-0 bg-black/25 z-[55] pointer-events-none" />

      {mode === "walkthrough" && step ? (
        <div className="fixed z-[60] w-[320px] bg-card border border-border rounded-2xl shadow-2xl overflow-hidden" style={tipStyle}>
          <div className="flex items-center gap-2 px-3 py-2 bg-primary text-white">
            <div className="w-7 h-7 rounded-lg overflow-hidden flex-shrink-0 bg-black/30">
              {guide.video_url ? (
                <video src={guide.video_url} autoPlay loop muted playsInline className="w-full h-full object-cover" />
              ) : guide.headshot_url ? (
                <img src={guide.headshot_url} alt={guide.name} className="w-full h-full object-cover" />
              ) : (
                <GraduationCap className="w-4 h-4 mx-1.5 my-1.5" />
              )}
            </div>
            <p className="text-xs font-semibold flex-1 truncate">{guide.name} · {step.title}</p>
            <span className="text-[10px] bg-white/20 px-1.5 py-0.5 rounded-full">{idx + 1}/{steps.length}</span>
            <button onClick={onClose} className="p-0.5 hover:bg-white/20 rounded"><X className="w-3.5 h-3.5" /></button>
          </div>
          <div className="p-3">
            <p className="text-[13px] leading-snug">{step.tip}</p>
            {answer && <div className="mt-2 p-2 rounded-lg bg-primary/10 text-[12px] leading-snug whitespace-pre-wrap">{answer}</div>}
            {dest && (
              <button onClick={() => navigate(dest)} className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
                Take me there <ChevronRight className="w-3 h-3" />
              </button>
            )}
            {/* Ask a question */}
            <div className="mt-2 flex gap-1.5">
              <input value={question} onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); ask(); } }} placeholder="Ask about this…" className="flex-1 px-2.5 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30" />
              <VoiceInput onTranscript={(t) => ask(t)} className="p-1.5 rounded-lg bg-muted text-muted-foreground hover:text-foreground" title="Ask out loud" />
              <button onClick={() => ask()} disabled={qaLoading || !question.trim()} className="p-1.5 rounded-lg bg-primary text-white disabled:opacity-50"><Send className="w-3.5 h-3.5" /></button>
            </div>
            {/* Nav */}
            <div className="mt-3 flex items-center gap-1.5">
              <button onClick={prev} disabled={idx === 0} className="p-1.5 rounded-lg border border-border disabled:opacity-40 hover:bg-muted"><ChevronLeft className="w-3.5 h-3.5" /></button>
              <button onClick={skip} className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-muted-foreground hover:bg-muted"><SkipForward className="w-3 h-3" /> Skip tour</button>
              {auto && <button onClick={stopTours} title="Stop the guided tours on every page" className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] text-muted-foreground hover:bg-destructive/10 hover:text-destructive">End tours</button>}
              <button onClick={next} className="ml-auto flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-white text-[11px] font-medium hover:bg-primary/90">
                {isLast ? "Finish" : "Next"} <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        // Listening assistant panel
        <div className="fixed z-[60] bottom-20 right-4 w-[320px] h-[440px] bg-card border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-gradient-to-r from-primary/10 to-transparent">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-pink-400 to-purple-400 flex items-center justify-center flex-shrink-0 overflow-hidden">{trainer.video_url ? <video src={trainer.video_url} autoPlay loop muted playsInline className="w-full h-full object-cover" /> : trainer.headshot_url ? <img src={trainer.headshot_url} alt="" className="w-full h-full object-cover" /> : <Sparkles className="w-4 h-4 text-white" />}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold leading-tight truncate">{trainer.name} · {pageCtx?.label || "Page"} tips</p>
              <p className="text-[10px] text-muted-foreground leading-tight">Training tips for this page — ask me anything</p>
            </div>
            {auto && <button onClick={stopTours} title="Stop the guided tours on every page" className="text-[10px] px-1.5 py-0.5 rounded text-muted-foreground hover:bg-muted">End tours</button>}
            <button onClick={onClose} className="p-1 rounded hover:bg-muted text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            {steps.length > 0 && chat.length === 0 && (
              <div className="text-[11px] text-muted-foreground bg-muted/50 rounded-lg p-2.5">
                ✅ Tour complete! I'm now listening — ask me anything about the {pageCtx?.label || "page"}, or close to continue.
              </div>
            )}
            {chat.length === 0 && steps.length === 0 && (
              <div className="text-[11px] text-muted-foreground bg-muted/50 rounded-lg p-2.5">
                Hi! I don't have a step-by-step tour for this page yet, but I can still answer questions about it. Ask away!
              </div>
            )}
            {chat.length === 0 && (
              <button onClick={() => { setFullTour(true); setChat([]); navigate(FULL_TOUR[0]); setIdx(0); setMode(getTutorialSteps(FULL_TOUR[0]).length ? "walkthrough" : "assistant"); }} className="w-full flex items-center justify-center gap-1.5 text-[11px] font-medium text-primary border border-primary/30 hover:bg-primary/10 rounded-lg py-2">
                <GraduationCap className="w-3.5 h-3.5" /> Tour the whole app — every page, step by step
              </button>
            )}
            {chat.map((m, i) => (
              <div key={i} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
                <div className={`max-w-[85%] px-2.5 py-1.5 rounded-2xl text-[13px] leading-snug whitespace-pre-wrap break-words ${m.role === "user" ? "bg-primary text-white rounded-br-sm" : "bg-muted text-foreground rounded-bl-sm"}`}>{m.content}</div>
                {m.dest && (
                  <button onClick={() => navigate(m.dest)} className="mt-1 flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
                    Take me there <ChevronRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
            {chatLoading && <div className="flex justify-start"><div className="bg-muted rounded-2xl rounded-bl-sm px-2.5 py-1.5 text-[12px] text-muted-foreground">typing…</div></div>}
          </div>
          <div className="p-2 border-t border-border flex gap-1.5">
            <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); sendAssistant(); } }} placeholder="Ask about this page…" className="flex-1 px-2.5 py-2 bg-background border border-border rounded-xl text-[13px] focus:outline-none focus:ring-2 focus:ring-primary/30" />
            <VoiceInput onTranscript={(t) => sendAssistant(t)} className="p-2 rounded-xl bg-muted text-muted-foreground hover:text-foreground" title="Ask out loud" />
            <button onClick={() => sendAssistant()} disabled={!chatInput.trim() || chatLoading} className="p-2 rounded-xl bg-primary text-white disabled:opacity-50"><Send className="w-4 h-4" /></button>
          </div>
        </div>
      )}
    </>
  );
}