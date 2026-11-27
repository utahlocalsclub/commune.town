import { Sparkles, Loader2, Copy, FileText, Download } from "lucide-react";
import ReactMarkdown from "react-markdown";
import ToolCall from "./ToolCall";
import MediaMessage from "./MediaMessage";

const SIZE_MAP = { S: "text-xs", M: "text-sm", L: "text-base" };

export default function ChatRightPane({ activeAgent, messages, loading, textSize, setTextSize, copyConversation, exportPDF, exportWord }) {
  return (
    <div className="flex-1 min-w-0 flex flex-col bg-muted/20">
      <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-card flex-shrink-0">
        <p className="text-xs font-semibold">{activeAgent.name} — Response</p>
        <div className="flex items-center gap-1">
          <div className="flex items-center gap-0.5 bg-muted rounded p-0.5">
            {["S", "M", "L"].map((s) => (
              <button
                key={s}
                onClick={() => setTextSize(s)}
                className={`w-5 h-5 rounded text-[9px] font-bold ${textSize === s ? "bg-primary text-white" : "text-muted-foreground hover:text-foreground"}`}
              >
                {s}
              </button>
            ))}
          </div>
          <button onClick={copyConversation} className="p-1.5 rounded hover:bg-muted text-muted-foreground" title="Copy">
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button onClick={exportPDF} className="p-1.5 rounded hover:bg-muted text-muted-foreground" title="Export PDF">
            <FileText className="w-3.5 h-3.5" />
          </button>
          <button onClick={exportWord} className="p-1.5 rounded hover:bg-muted text-muted-foreground" title="Export Word">
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 && !loading && (
          <div className="flex gap-2">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-primary to-purple-400 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-3 h-3 text-white" />
            </div>
            <div className="bg-card border border-border rounded-md rounded-tl-sm px-3 py-2">
              <p className="text-sm">
                Hi! I'm <b>{activeAgent.name}</b>. How can I help you today?
              </p>
            </div>
          </div>
        )}
        {messages.map((msg, i) => {
          if (msg.role === "system") {
            return (
              <div key={i} className="flex justify-center">
                <div className="bg-amber-50 border border-amber-200 rounded-md px-3 py-1.5 max-w-[85%]">
                  <div className="text-[11px] text-amber-800">
                    <ReactMarkdown components={{ a: ({ node, ...props }) => <a {...props} className="text-primary underline font-medium" /> }}>
                      {msg.content}
                    </ReactMarkdown>
                  </div>
                </div>
              </div>
            );
          }
          const isUser = msg.role === "user";
          return (
            <div key={i} className={`flex gap-2 ${isUser ? "justify-end" : "justify-start"}`}>
              {!isUser && (
                <div className="w-6 h-6 rounded-md bg-gradient-to-br from-primary to-purple-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <Sparkles className="w-3 h-3 text-white" />
                </div>
              )}
              <div className={isUser ? "max-w-[80%]" : "flex-1 min-w-0 max-w-[80%]"}>
                {msg.content && (
                  <div className={`rounded-md px-3 py-2 ${isUser ? "bg-primary text-white rounded-tr-sm" : "bg-card border border-border rounded-tl-sm"}`}>
                    {isUser ? (
                      <p className={SIZE_MAP[textSize]}>{msg.content}</p>
                    ) : (
                      <ReactMarkdown className={SIZE_MAP[textSize] + " prose prose-sm max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0"}>
                        {msg.content}
                      </ReactMarkdown>
                    )}
                  </div>
                )}
                {msg.tool_calls?.map((tc, j) => (
                  <ToolCall key={j} toolCall={tc} />
                ))}
                {msg.media && (
                  <div className="mt-2">
                    <MediaMessage media={msg.media} />
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {loading && (
          <div className="flex gap-2">
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-primary to-purple-400 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-3 h-3 text-white" />
            </div>
            <div className="bg-card border border-border rounded-md rounded-tl-sm px-3 py-2 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
              <span className="text-sm text-muted-foreground">{activeAgent.name} is thinking...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}