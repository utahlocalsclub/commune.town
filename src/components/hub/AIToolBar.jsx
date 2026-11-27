import { MessageSquare, Image as ImageIcon, Video, Volume2, FileSpreadsheet } from "lucide-react";

export const AI_TOOLS = [
  { id: "chat", label: "Chat", icon: MessageSquare, hint: "Ask anything — text response" },
  { id: "image", label: "Image", icon: ImageIcon, hint: "Generate an image from a prompt" },
  { id: "video", label: "Video", icon: Video, hint: "Generate a video from a prompt" },
  { id: "speech", label: "Speech", icon: Volume2, hint: "Convert text to speech audio" },
  { id: "extract", label: "Extract", icon: FileSpreadsheet, hint: "Pull structured data from an attached file" },
];

export const TOOL_PLACEHOLDERS = {
  chat: (name) => "Message " + name + "...",
  image: () => "Describe the image to generate...",
  video: () => "Describe the video to generate...",
  speech: () => "Type text to convert to speech...",
  extract: () => "Describe what to extract from the attached file...",
};

export default function AIToolBar({ tool, setTool }) {
  return (
    <div className="px-2 py-1.5 border-b border-border flex items-center gap-1 overflow-x-auto flex-shrink-0">
      {AI_TOOLS.map(t => {
        const Icon = t.icon;
        const active = tool === t.id;
        return (
          <button
            key={t.id}
            onClick={() => setTool(t.id)}
            title={t.hint}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium whitespace-nowrap flex-shrink-0 transition-colors ${active ? "bg-primary text-white" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            <Icon className="w-3 h-3" /> {t.label}
          </button>
        );
      })}
    </div>
  );
}