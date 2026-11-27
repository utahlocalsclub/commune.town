import { useEffect, useState } from "react";
import { MicOff } from "lucide-react";
import { subscribeVoiceOnAir } from "@/lib/voiceSessionStore";

/**
 * GlobalOnAirButton — the universal OFF switch for AI listening.
 *
 * Whenever ANY AI is actively listening (live voice call, notes mode, call
 * recording), this pill floats on screen on every page — independent of the
 * sidebar (collapsed or hidden) and of the phone window (open or minimized).
 * One tap stops ALL AI listening: the live voice session ends, notes mode
 * and call recording stop, and dictation stands down.
 */
export default function GlobalOnAirButton() {
  const [onAir, setOnAir] = useState(false);
  useEffect(() => subscribeVoiceOnAir(setOnAir), []);

  if (!onAir) return null;

  const stopAllListening = () => {
    // Ends the live voice session(s) + notes mode + call recording…
    window.dispatchEvent(new CustomEvent("voice-end-session"));
    // …and makes any other mic surface (dictation, a paused second session) stand down.
    window.dispatchEvent(new CustomEvent("voice-mic-takeover", { detail: { token: "global-stop" } }));
  };

  return (
    <button
      onClick={stopAllListening}
      title="ON AIR — an AI is listening. Tap to stop ALL AI listening."
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[90] flex items-center gap-2 px-4 py-2.5 rounded-full bg-red-500 text-white text-xs font-bold shadow-2xl ring-2 ring-white/50 hover:bg-red-600 transition-colors"
    >
      <span className="relative flex items-center justify-center">
        <span className="absolute w-2.5 h-2.5 rounded-full bg-white animate-ping" />
        <span className="w-2 h-2 rounded-full bg-white" />
      </span>
      ON AIR — AI is listening
      <MicOff className="w-4 h-4" />
      <span className="font-semibold opacity-90">tap to stop</span>
    </button>
  );
}