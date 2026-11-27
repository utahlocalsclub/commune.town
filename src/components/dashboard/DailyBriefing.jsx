import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAiSpeak } from "@/lib/aiBackend";
import { X, Loader2, Volume2 } from "lucide-react";

// One briefing per day, keyed PER USER so switching accounts still shows
// each user their own briefing the first time they hit the dashboard that day.
const keyFor = (userId) => `daily_briefing_last_shown_${userId}`;
const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

/**
 * DailyBriefing — the first time you reach the dashboard each day (any time
 * of day), Naomi pops up in a video-call card and gives you a spoken +
 * written rundown: past-due tasks, things due today, today's meetings, and
 * what's coming up — in her own voice.
 */
export default function DailyBriefing({ user }) {
  const [open, setOpen] = useState(false);
  const [naomi, setNaomi] = useState(null);
  const [briefing, setBriefing] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const audioRef = useRef(null);
  const videoRef = useRef(null);

  // Show once per day per user — their first dashboard visit of the day.
  // Brand-new users (not yet onboarded) skip it: they get the first-login
  // welcome flow instead, and the briefing starts the next day.
  // Once per day — the very FIRST login of the day, on any device. The day is
  // remembered on the user profile (cross-device) AND in localStorage
  // (instant), so later logins that same day stay quiet. The dashboard's
  // "hear it again" button opens it on demand anytime.
  useEffect(() => {
    if (!user?.id || user.onboarded === false) return;
    const key = keyFor(user.id);
    let shown = null;
    try { shown = localStorage.getItem(key); } catch {}
    const today = todayKey();
    if (shown === today || user.last_daily_briefing === today) return;
    try { localStorage.setItem(key, today); } catch {}
    base44.auth.updateMe({ last_daily_briefing: today }).catch(() => {});
    setOpen(true);
  }, [user?.id, user?.onboarded]);

  // On-demand — the AI briefing card (or anything else) can request it.
  useEffect(() => {
    const h = () => setOpen(true);
    window.addEventListener("request-daily-briefing", h);
    return () => window.removeEventListener("request-daily-briefing", h);
  }, []);

  useEffect(() => {
    if (!open) return;
    let active = true;
    (async () => {
      try {
        const agents = await base44.entities.CustomAgent.list("-updated_date", 100).catch(() => []);
        const l = agents || [];
        // My personal Naomi first, then the platform standard — never another
        // user's private copy.
        const n = l.find(a => a.builtin_id === "naomi" && a.created_by_id === user?.id)
          || l.find(a => a.builtin_id === "naomi" && a.is_master);
        if (active) setNaomi(n || null);

        const now = new Date();
        const todayStr = now.toISOString().split("T")[0];
        const [todos, events] = await Promise.all([
          base44.entities.TodoItem.list("-due_date", 200).catch(() => []),
          base44.entities.CalendarEvent.list("-date", 200).catch(() => []),
        ]);
        const openTodos = (todos || []).filter(t => t.status !== "completed");
        const overdue = openTodos.filter(t => t.due_date && new Date(t.due_date) < now).sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
        const dueToday = openTodos.filter(t => t.due_date && t.due_date.slice(0, 10) === todayStr);
        const todaysEvents = (events || []).filter(e => e.status === "scheduled" && e.date === todayStr).sort((a, b) => (a.time || "").localeCompare(b.time || ""));
        const upcoming = (events || []).filter(e => e.status === "scheduled" && e.date && e.date > todayStr).sort((a, b) => (a.date || "").localeCompare(b.date || "")).slice(0, 3);

        const first = user?.full_name?.split(" ")[0] || "there";
        const greet = now.getHours() < 12 ? "Good morning" : now.getHours() < 18 ? "Good afternoon" : "Good evening";
        const lines = [];
        if (todaysEvents.length) {
          const fe = todaysEvents[0];
          lines.push(`You have ${todaysEvents.length} ${todaysEvents.length === 1 ? "thing" : "meetings and events"} on the calendar today, starting with ${fe?.title || "your first event"}${fe?.time ? ` at ${fe.time}` : ""}.`);
        } else {
          lines.push("Your calendar is clear today.");
        }
        if (overdue.length) lines.push(`${overdue.length} ${overdue.length === 1 ? "task is" : "tasks are"} past due${overdue[0]?.title ? ` — the oldest is ${overdue[0].title}` : ""}.`);
        if (dueToday.length) lines.push(`${dueToday.length} ${dueToday.length === 1 ? "task is" : "tasks are"} due today.`);
        if (!overdue.length && !dueToday.length) lines.push("Nothing overdue and nothing due today — a great spot to get ahead on your pipeline.");
        if (upcoming.length) lines.push(`Coming up: ${upcoming[0].title || "an event"} on ${new Date(upcoming[0].date + "T12:00").toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })}.`);
        const text = `${greet}, ${first}! Here's your rundown for today. ${lines.join(" ")} Let's make it a great day — I'm right here whenever you need me.`;
        if (active) setBriefing({ text, overdue, dueToday, todaysEvents, upcoming });

        // Her voice — cloned voice if she has one, otherwise the platform voice.
        try {
          if (n?.custom_voice_id) {
            const res = await base44.functions.invoke("waveSpeedTTS", { text: text.slice(0, 4000), voice_id: n.custom_voice_id, model: n.voice_clone_model });
            const u = res?.data?.url || res?.url;
            if (u && active) setAudioUrl(u);
          } else {
            const res = await invokeAiSpeak({ text: text.slice(0, 4000), voice: n?.voice || "river" });
            if (res?.url && active) setAudioUrl(res.url);
          }
        } catch {}
      } catch {}
    })();
    return () => { active = false; try { audioRef.current?.pause(); } catch {} };
  }, [open, user?.full_name]);

  // Try to play automatically; if the browser blocks audio until a tap,
  // offer a play button instead.
  useEffect(() => {
    if (!audioUrl || !open || playing) return;
    const t = setTimeout(() => speakNow(true), 600);
    return () => clearTimeout(t);
  }, [audioUrl, open]);

  // Replay = the whole thing again: her video restarts AND her voice plays.
  const replayBriefing = () => {
    try {
      if (videoRef.current) { videoRef.current.currentTime = 0; videoRef.current.play(); }
    } catch {}
    speakNow(false);
  };

  const speakNow = async (auto) => {
    if (!audioUrl) return;
    try {
      // Download the whole clip first, then play the local copy — no skipping
      // on a spotty connection.
      let src = audioUrl;
      try { const r = await fetch(audioUrl); if (r.ok) src = URL.createObjectURL(await r.blob()); } catch {}
      const a = new Audio(src);
      audioRef.current = a;
      a.onended = () => setPlaying(false);
      a.onerror = () => setPlaying(false);
      await a.play();
      setPlaying(true);
      setAudioBlocked(false);
    } catch {
      setPlaying(false);
      if (auto) setAudioBlocked(true);
    }
  };

  if (!open) return null;

  const mediaVid = (naomi?.profile_media || []).find(m => m.type === "video" || m.type === "gif");
  const video = mediaVid?.url || (naomi?.profile_video_url && naomi?.profile_media_type !== "image" ? naomi.profile_video_url : null);
  const headshot = naomi?.headshot_url || (naomi?.profile_media || [])[0]?.url || null;

  return (
    <div className="fixed inset-0 z-[55] bg-black/50 flex items-end sm:items-center justify-center p-3 sm:p-6" onClick={() => setOpen(false)}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-sm border border-border overflow-hidden" onClick={e => e.stopPropagation()}>
        {/* Naomi "video call" header */}
        {/* The video shows at its natural size — the WHOLE frame, never a
            cropped square — like a real video call. */}
        <div className="relative w-full bg-black flex justify-center">
          {video ? (
            <video ref={videoRef} src={video} autoPlay loop muted playsInline className="h-[min(55vh,420px)] w-auto max-w-full object-contain" />
          ) : headshot ? (
            <img src={headshot} alt="Naomi" className="h-[min(55vh,420px)] w-auto max-w-full object-contain" />
          ) : (
            <div className="h-[min(55vh,420px)] w-full bg-gradient-to-br from-primary/60 to-purple-500/60 flex items-center justify-center text-white font-syne font-bold text-xl">Naomi</div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
          <div className="absolute bottom-2.5 left-3 flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-green-400 animate-pulse" />
            <p className="text-white font-semibold text-sm">Naomi · your daily rundown</p>
          </div>
          <button onClick={() => setOpen(false)} className="absolute top-2 right-2 p-1.5 rounded-full bg-black/50 text-white hover:bg-black/70" title="Close">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Rundown */}
        <div className="p-4 space-y-3 max-h-[55vh] overflow-y-auto">
          {!briefing ? (
            <div className="flex items-center justify-center gap-2 py-6 text-muted-foreground text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Pulling together your day…</div>
          ) : (
            <>
              <p className="text-sm text-foreground leading-relaxed">{briefing.text}</p>
              <div className="space-y-1.5 text-xs">
                {briefing.todaysEvents.length > 0 && (
                  <div>
                    <p className="font-semibold text-foreground mb-0.5">📅 Today</p>
                    {briefing.todaysEvents.slice(0, 3).map(e => (
                      <p key={e.id} className="text-muted-foreground truncate">{e.time ? `${e.time} — ` : ""}{e.title}</p>
                    ))}
                  </div>
                )}
                {briefing.overdue.length > 0 && (
                  <div>
                    <p className="font-semibold text-destructive mb-0.5">⚠️ Past due ({briefing.overdue.length})</p>
                    {briefing.overdue.slice(0, 3).map(t => (
                      <p key={t.id} className="text-muted-foreground truncate">{t.title}</p>
                    ))}
                  </div>
                )}
                {briefing.dueToday.length > 0 && (
                  <div>
                    <p className="font-semibold text-foreground mb-0.5">✅ Due today ({briefing.dueToday.length})</p>
                    {briefing.dueToday.slice(0, 3).map(t => (
                      <p key={t.id} className="text-muted-foreground truncate">{t.title}</p>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
          <div className="flex items-center gap-2 pt-1">
            {audioUrl && !playing && (
              <button onClick={replayBriefing} className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-medium hover:bg-primary/90">
                <Volume2 className="w-3.5 h-3.5" /> {audioBlocked ? "Hear your briefing" : "Replay briefing (video + voice)"}
              </button>
            )}
            {playing && <p className="flex-1 text-center text-xs text-primary font-medium flex items-center justify-center gap-1.5"><Volume2 className="w-3.5 h-3.5 animate-pulse" /> Naomi is talking…</p>}
            <button onClick={() => setOpen(false)} className="px-3 py-2 border border-border rounded-xl text-xs font-medium hover:bg-muted">Got it</button>
          </div>
        </div>
      </div>
    </div>
  );
}