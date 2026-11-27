import { useMemo } from "react";
import { Bot } from "lucide-react";
import { useSignedUrl } from "@/lib/privateMedia";

/**
 * AgentAvatar — renders an agent's profile media: a looping (muted, autoplay)
 * video/GIF or photo. Supports multiple profile_media entries (picks one stably
 * per agent), falling back to headshot, then to the gradient + sparkle.
 *
 * Props:
 *   agent — { profile_media, headshot_url, profile_video_url, profile_media_type, color, name, id }
 *   className — sizing/rounding classes (e.g. "w-8 h-8 rounded-lg")
 *   iconSize — size class for the fallback Bot (AI) icon
 */
export default function AgentAvatar({ agent, className = "w-8 h-8 rounded-lg", iconSize = "w-4 h-4" }) {
  const list = agent?.profile_media;

  const entry = useMemo(() => {
    // Square icons prefer the square headshot; fall back to profile media, then legacy.
    if (agent?.headshot_url) return { url: agent.headshot_url, type: "image" };
    if (list && list.length) return list[Math.floor(Math.random() * list.length)];
    const video = agent?.profile_video_url;
    const isVideo = agent?.profile_media_type === "video" || agent?.profile_media_type === "gif" || (video && agent?.profile_media_type !== "image");
    if (isVideo && video) return { url: video, type: "video" };
    return null;
  }, [agent?.id, agent?.headshot_url, list?.length]);

  const src = useSignedUrl(entry?.url); // private media loads via signed link
  if (entry && src) {
    const isVid = entry.type === "video" || entry.type === "gif";
    return (
      <div className={`${className} overflow-hidden flex-shrink-0 relative`}>
        {isVid ? (
          <video src={src} className="w-full h-full object-cover" autoPlay loop muted playsInline onError={(e) => { e.currentTarget.style.display = "none"; }} />
        ) : (
          <img src={src} alt={agent?.name || ""} className="w-full h-full object-cover" />
        )}
      </div>
    );
  }
  return (
    <div className={`${className} overflow-hidden flex-shrink-0 bg-muted ring-1 ring-border flex items-center justify-center`}>
      <Bot className={iconSize} />
    </div>
  );
}