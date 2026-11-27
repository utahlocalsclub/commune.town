import { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, Send, Sparkles, Loader2, Plus, Trash2, RotateCcw } from "lucide-react";

// AI chat for customizing the dashboard. The user describes what they want
// (add/remove/modify sections) and the AI generates section configs that are
// saved to the DashboardConfig entity, morphing the dashboard over time.

export default function DashboardAIChat({ dashboard, onUpdated, onClose }) {
  const ws = useWorkspaceEntities();
  const [messages, setMessages] = useState([
    { role: "assistant", content: "Hi! I can customize your dashboard. Try things like:\n• \"Add a section showing my top 5 deals\"\n• \"Remove the email triage section\"\n• \"Add a fun fact section\"\n• \"Make this an arcade dashboard with games\"" }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef(null);

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");
    const newMsgs = [...messages, { role: "user", content: text }];
    setMessages(newMsgs);
    setLoading(true);
    try {
      const currentSections = (dashboard?.sections || []).map(s => ({ id: s.id, type: s.type, title: s.title, config: s.config }));
      const res = await invokeAi({
        prompt: `You are a dashboard customization AI. The user has a dashboard with these sections:\n${JSON.stringify(currentSections, null, 2)}\n\nThe user says: "${text}"\n\nRespond with the FULL updated sections array (the complete new list of sections for this dashboard). Each section has: id (string), type (one of: kpi_row, chart, list, ai_briefing, quick_links, ranking, custom), title (string), config (object with type-specific settings like entity, sortBy, limit, chartType, dataType, fields, content, embedUrl), ai_prompt (string for AI insight generation).\n\nFor "custom" type sections, you can include config.content (HTML string) or config.embedUrl (URL to embed in an iframe) — this enables fun dashboards, games, arcade emulators, etc.\n\nReturn ONLY the JSON array of sections, no explanation.`,
        response_json_schema: {
          type: "object",
          properties: {
            sections: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  type: { type: "string" },
                  title: { type: "string" },
                  config: { type: "object", additionalProperties: true },
                  ai_prompt: { type: "string" },
                }
              }
            },
            reply: { type: "string", description: "A short friendly reply to the user about what you changed" }
          }
        }
      });

      const updatedSections = (res?.sections || []).map(s => ({ ...s, id: s.id || `sec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}` }));
      const reply = res?.reply || "Updated your dashboard!";

      // Save to DashboardConfig (workspace-scoped)
      if (dashboard?.id) {
        await ws.update("DashboardConfig", dashboard.id, { sections: updatedSections });
        onUpdated?.({ ...dashboard, sections: updatedSections });
      }

      setMessages([...newMsgs, { role: "assistant", content: reply }]);
    } catch (e) {
      setMessages([...newMsgs, { role: "assistant", content: "Sorry, I couldn't process that. " + e.message }]);
    } finally {
      setLoading(false);
      setTimeout(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, 100);
    }
  };

  const reset = async () => {
    if (!dashboard?.id || !confirm("Reset this dashboard to default? Your custom sections will be removed.")) return;
    await ws.delete("DashboardConfig", dashboard.id);
    onUpdated?.(null);
    onClose?.();
  };

  return (
    <div className="fixed bottom-0 right-0 z-50 w-full sm:w-96 h-[60vh] sm:h-[70vh] bg-card border-t sm:border-t-0 sm:border-l border-border flex flex-col shadow-2xl">
      <div className="flex items-center justify-between p-4 border-b border-border bg-gradient-to-r from-primary/10 to-purple-500/10">
        <div className="flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-primary" />
          <div>
            <p className="font-syne font-bold text-sm">Customize Dashboard</p>
            <p className="text-[10px] text-muted-foreground">Ask AI to add, remove, or modify sections</p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={reset} title="Reset to default" className="p-1.5 text-muted-foreground hover:text-destructive rounded hover:bg-muted"><RotateCcw className="w-4 h-4" /></button>
          <button onClick={onClose} className="p-1.5 text-muted-foreground hover:text-foreground rounded hover:bg-muted"><X className="w-4 h-4" /></button>
        </div>
      </div>
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            <div className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap ${m.role === "user" ? "bg-primary text-white rounded-br-md" : "bg-muted text-foreground rounded-bl-md"}`}>
              {m.content}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="bg-muted rounded-2xl rounded-bl-md px-3 py-2 flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: "120ms" }} />
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" style={{ animationDelay: "240ms" }} />
            </div>
          </div>
        )}
      </div>
      <div className="p-3 border-t border-border flex gap-2">
        <input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") send(); }}
          placeholder="Describe what you want..."
          className="flex-1 px-3 py-2 bg-background border border-border rounded-full text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        <button onClick={send} disabled={loading || !input.trim()} className="w-9 h-9 rounded-full bg-primary text-white flex items-center justify-center hover:bg-primary/90 disabled:opacity-50 flex-shrink-0">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}