import { X } from "lucide-react";
import { useSignedUrl } from "@/lib/privateMedia";

/**
 * CallParticipants — one tile per AI on a live call (up to 8): their looping
 * video during a video call, otherwise their photo. The AI that is speaking
 * is highlighted with a "TALKING" badge and a glow, so a group call always
 * shows exactly who is listening and who is talking.
 */
function Tile({ agent, speaking, videoOn, onRemove }) {
  const media = (agent?.profile_media || []).find(m => m.type === "video" || m.type === "gif")
    || (agent?.profile_video_url && agent?.profile_media_type !== "image" ? { url: agent.profile_video_url, type: "video" } : null);
  const photo = agent?.headshot_url || (agent?.profile_media || []).find(m => m.type === "image")?.url || (agent?.profile_media || [])[0]?.url || null;
  const videoSrc = useSignedUrl(media?.url);
  const photoSrc = useSignedUrl(media ? null : photo);
  const showVideo = videoOn && media && videoSrc;
  return (
    <div title={agent.name}
      className={`relative w-16 h-16 rounded-xl overflow-hidden bg-black ring-2 transition-all flex-shrink-0 ${speaking ? "ring-primary scale-105 shadow-lg shadow-primary/40" : "ring-white/15"}`}>
      {showVideo ? (
        <video src={videoSrc} className="w-full h-full object-cover" autoPlay loop muted playsInline />
      ) : photoSrc ? (
        <img src={photoSrc} alt={agent.name} className="w-full h-full object-cover" />
      ) : (
        <div className="w-full h-full bg-gradient-to-br from-primary/60 to-purple-500/60 flex items-center justify-center text-white font-bold text-lg">{(agent.name || "?").charAt(0)}</div>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-1 pt-2.5 pb-0.5">
        <p className="text-[9px] text-white font-semibold truncate text-center">{agent.name}</p>
      </div>
      {speaking && (
        <span className="absolute top-1 left-1 flex items-center gap-0.5 px-1 py-0.5 rounded-full bg-green-500 text-white text-[8px] font-bold">
          <span className="w-1 h-1 rounded-full bg-white animate-pulse" /> TALKING
        </span>
      )}
      {onRemove && (
        <button onClick={() => onRemove(agent.id)} title={`Remove ${agent.name} from the call`}
          className="absolute top-1 right-1 w-4 h-4 rounded-full bg-destructive text-white flex items-center justify-center">
          <X className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  );
}

export default function CallParticipants({ participants = [], speakingId, videoOn, onRemove }) {
  if (participants.length < 2) return null;
  return (
    <div className="relative z-20 flex flex-wrap justify-center gap-2 px-3 py-2 flex-shrink-0">
      {participants.map((a, i) => (
        <Tile key={a.id} agent={a} speaking={speakingId === a.id} videoOn={videoOn} onRemove={i === 0 ? null : onRemove} />
      ))}
    </div>
  );
}