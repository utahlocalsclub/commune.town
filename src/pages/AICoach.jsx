import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { useAuth } from "@/lib/AuthContext";
import { Bot, Send, Loader2, Sparkles, RefreshCw } from "lucide-react";
import ReactMarkdown from "react-markdown";

const SUGGESTED = [
  "How do I create my first deck?",
  "What makes a great sales deck?",
  "How can I improve my deck's completion rate?",
  "How do I connect my deck to Meta Ads?",
  "How does the lead magnet feature work?",
  "Tips for a network marketing pitch deck?",
];

export default function AICoach() {
  const { user } = useAuth();
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      content: `Hey ${user?.full_name?.split(" ")[0] || "there"}! 👋 I'm your DeckFlow AI Coach. I can help you:\n\n**📊 Build better decks** — structure, storytelling, design tips\n**🎯 Close more sales** — objection handling, follow-up strategies\n**⚙️ Use the platform** — setup, automations, integrations\n\nWhat would you like help with today?`
    }
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async (text) => {
    const userMsg = text || input.trim();
    if (!userMsg || loading) return;
    setInput("");
    setMessages(m => [...m, { role: "user", content: userMsg }]);
    setLoading(true);

    const history = messages.slice(-8).map(m => `${m.role === "user" ? "User" : "Coach"}: ${m.content}`).join("\n");

    const response = await invokeAi({
      prompt: `You are DeckFlow AI Coach — an expert in sales decks, digital marketing, network marketing, and the DeckFlow platform. 
You help users build better decks, close more sales, and use DeckFlow effectively.
Keep responses helpful, friendly, and concise. Use bullet points for clarity when listing things.
Don't be overly technical — explain things simply enough for a non-tech-savvy person.

DeckFlow context:
- DeckFlow lets businesses create interactive slide/video decks to share with prospects
- It has deck building (slides, videos, forms, CTAs), CRM, automations (email/SMS/social), analytics, referral program
- Plans: Free (1 deck), Starter $10/m (5 decks), Pro $20/m (20 decks), Unlimited $30/m, Team (custom)
- Referral program pays 50% lifetime commission
- Integrates with Meta Ads and Google Ads on Pro+ plans

Conversation history:
${history}

User: ${userMsg}
Coach:`,
    });

    setMessages(m => [...m, { role: "assistant", content: response }]);
    setLoading(false);
  };

  const resetChat = () => {
    setMessages([{
      role: "assistant",
      content: `Hey ${user?.full_name?.split(" ")[0] || "there"}! 👋 I'm your DeckFlow AI Coach. How can I help you today?`
    }]);
  };

  return (
    <div className="flex flex-col h-full max-w-3xl mx-auto">
      {/* Header */}
      <div className="p-6 border-b border-border flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary to-purple-400 flex items-center justify-center">
            <Bot className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-syne font-bold text-lg">AI Coach</h1>
            <p className="text-xs text-muted-foreground">Product support + sales coaching</p>
          </div>
        </div>
        <button onClick={resetChat} className="p-2 rounded-lg hover:bg-muted transition-colors text-muted-foreground" title="New conversation">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.map((msg, i) => (
          <div key={i} className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}>
            {msg.role === "assistant" && (
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-purple-400 flex items-center justify-center flex-shrink-0 mt-0.5">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
            )}
            <div className={`max-w-[80%] rounded-2xl px-4 py-3 ${
              msg.role === "user"
                ? "bg-primary text-white rounded-tr-sm"
                : "bg-card border border-border rounded-tl-sm"
            }`}>
              {msg.role === "user" ? (
                <p className="text-sm leading-relaxed">{msg.content}</p>
              ) : (
                <ReactMarkdown className="text-sm prose prose-sm max-w-none [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
                  {msg.content}
                </ReactMarkdown>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-primary to-purple-400 flex items-center justify-center flex-shrink-0">
              <Sparkles className="w-4 h-4 text-white" />
            </div>
            <div className="bg-card border border-border rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-primary" />
              <span className="text-sm text-muted-foreground">Thinking...</span>
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Suggestions (show only at start) */}
      {messages.length <= 1 && (
        <div className="px-6 pb-4">
          <p className="text-xs text-muted-foreground mb-2 font-medium">Quick questions:</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED.map(s => (
              <button
                key={s}
                onClick={() => sendMessage(s)}
                className="text-xs px-3 py-1.5 bg-card border border-border rounded-full hover:border-primary hover:text-primary transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Input */}
      <div className="p-4 border-t border-border flex-shrink-0">
        <div className="flex gap-3">
          <input
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === "Enter" && !e.shiftKey && sendMessage()}
            placeholder="Ask me anything about decks, sales, or DeckFlow..."
            className="flex-1 px-4 py-3 bg-card border border-border rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            disabled={loading}
          />
          <button
            onClick={() => sendMessage()}
            disabled={!input.trim() || loading}
            className="w-12 h-12 bg-primary text-white rounded-xl flex items-center justify-center hover:bg-primary/90 transition-all disabled:opacity-50 flex-shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}