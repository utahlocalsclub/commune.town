import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Sparkles, Pin, PinOff } from "lucide-react";
import { useDraggable } from "@/hooks/useDraggable";
import { subscribeVoiceOnAir } from "@/lib/voiceSessionStore";

/**
 * FloatingChatLauncher — a mini phone mockup showing the active AI's photo on
 * its screen. Opens the floating mini-chat. Draggable anywhere by default
 * (position persists); hovering reveals a pin button that locks it to the
 * right edge, where dragging then moves it up/down only. It stays wherever
 * you leave it until you move it again.
 */
export default function FloatingChatLauncher({ hidden, onOpen }) {
  const [media, setMedia] = useState(null);
  const [popupVisible, setPopupVisible] = useState(false);
  const [pinned, setPinned] = useState(() => localStorage.getItem("phone_launcher_pinned") === "1");
  const launcher = useDraggable("phone_launcher_pos_v2", {
    x: typeof window !== "undefined" ? window.innerWidth - 64 : 1300,
    y: typeof window !== "undefined" ? window.innerHeight - 130 : 600,
  }, { axis: pinned ? "y" : "both" });

  const { user } = useAuth();

  useEffect(() => {
    base44.entities.CustomAgent.list("-updated_date", 100).then(list => {
      const l = list || [];
      // My personal Naomi first, then the platform standard — never another
      // user's private copy.
      const naomi = l.find(a => a.builtin_id === "naomi" && a.created_by_id === user?.id)
        || l.find(a => a.builtin_id === "naomi" && a.is_master);
      const arr = (naomi?.profile_media || []).filter(m => m?.url);
      if (arr.length) { setMedia({ ...arr[Math.floor(Math.random() * arr.length)] }); return; }
      if (naomi?.profile_video_url) { setMedia({ url: naomi.profile_video_url, type: naomi.profile_media_type || "video" }); return; }
      if (naomi?.headshot_url) { setMedia({ url: naomi.headshot_url, type: "image" }); return; }
      setMedia(null);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const h = (e) => setPopupVisible(!!e.detail);
    window.addEventListener("naomi-popup-visibility", h);
    return () => window.removeEventListener("naomi-popup-visibility", h);
  }, []);

  // The launcher only flashes red "LIVE" while a voice session is actually
  // listening; when the phone is off it's a quiet phone, no flashing.
  const [onAir, setOnAir] = useState(false);
  useEffect(() => subscribeVoiceOnAir(setOnAir), []);

  const togglePin = () => {
    const next = !pinned;
    setPinned(next);
    localStorage.setItem("phone_launcher_pinned", next ? "1" : "0");
  };

  if (hidden || popupVisible) return null;
  const isVideo = media && (media.type === "video" || media.type === "gif");
  const posStyle = pinned
    ? { right: 0, top: `${launcher.pos.y}px` }
    : { left: `${launcher.pos.x}px`, top: `${launcher.pos.y}px` };

  return (
    <div className="fixed z-50 group" style={posStyle}>
      <button
        onPointerDown={launcher.onPointerDown}
        onClick={() => { if (!launcher.movedRef.current) onOpen(); }}
        title={pinned ? "Pinned to right edge — drag up/down · tap to open" : "Drag anywhere · tap to open"}
        className="hover:scale-105 transition-transform cursor-grab active:cursor-grabbing touch-none"
        aria-label="Open quick chat"
      >
        {/* Phone frame */}
        <div className="relative w-12 h-20 sm:w-[52px] sm:h-[86px] rounded-[15px] bg-slate-900 p-[2px] shadow-2xl ring-1 ring-black/30">
          {/* Screen */}
          <div className="relative w-full h-full rounded-[12px] overflow-hidden bg-black">
            {media ? (
              isVideo ? (
                <video src={media.url} autoPlay loop muted playsInline className="w-full h-full object-cover" />
              ) : (
                <img src={media.url} alt="Naomi" className="w-full h-full object-cover" />
              )
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-pink-400 to-purple-400 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
            )}
            {/* Notch */}
            <div className="absolute top-[3px] left-1/2 -translate-x-1/2 w-4 h-1 rounded-full bg-slate-900 z-10" />
            {/* Live indicator — red + flashing "LIVE" ONLY while the voice
                session is really listening; a quiet dot when it's off. */}
            {onAir ? (
              <>
                <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-red-500 z-10 animate-pulse" />
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 px-1 rounded bg-red-500 text-white text-[7px] font-bold tracking-wider z-10 animate-pulse">LIVE</span>
              </>
            ) : (
              <div className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-emerald-400 z-10" />
            )}
            {/* Home indicator */}
            <div className="absolute bottom-1 left-1/2 -translate-x-1/2 w-5 h-0.5 rounded-full bg-white/60 z-10" />
          </div>
        </div>
      </button>
      {/* Pin toggle — appears on hover; pins the phone to the right edge */}
      <button
        onClick={(e) => { e.stopPropagation(); togglePin(); }}
        className="absolute right-full top-1/2 -translate-y-1/2 mr-1.5 p-1.5 rounded-full bg-card border border-border shadow-md text-muted-foreground hover:text-primary opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity z-10"
        title={pinned ? "Unpin — move it anywhere" : "Pin to right edge"}
      >
        {pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
}