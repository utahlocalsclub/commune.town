import { Sparkles, Bot, Lock, Zap, Search, Brain, Bookmark, X } from "lucide-react";
import { CHAT_PROMPTS } from "@/lib/chatPrompts";

export default function AIHelpModal({ onClose, onFill }) {
  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border max-h-[85vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="font-syne font-bold text-lg flex items-center gap-2"><Sparkles className="w-5 h-5 text-primary" /> AI Agents Guide</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-4 space-y-4 text-sm">
          <div className="flex gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-pink-400 to-purple-400 flex items-center justify-center flex-shrink-0"><Sparkles className="w-5 h-5 text-white" /></div>
            <div>
              <p className="font-semibold">Naomi — Main Chat AI</p>
              <p className="text-xs text-muted-foreground mt-0.5">Your personal AI assistant. Manages all other AIs except Jarvis. Can help with CRM, contacts, emails, calendar, tasks, and more. She's your go-to for day-to-day operations.</p>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-blue-400 to-cyan-400 flex items-center justify-center flex-shrink-0"><Lock className="w-5 h-5 text-white" /></div>
            <div>
              <p className="font-semibold">Jarvis — Website AI <span className="text-[10px] bg-yellow-100 text-yellow-700 px-1.5 py-0.5 rounded-full ml-1">Super Admin Only</span></p>
              <p className="text-xs text-muted-foreground mt-0.5">Deep knowledge of the website and platform. Can make changes to the site, send emails, and manage automations. Only accessible to the Super Admin.</p>
            </div>
          </div>
          <div className="flex gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-400 to-teal-400 flex items-center justify-center flex-shrink-0"><Bot className="w-5 h-5 text-white" /></div>
            <div>
              <p className="font-semibold">Custom Agents</p>
              <p className="text-xs text-muted-foreground mt-0.5">Created by you, trained on your own documents. Specialized for your specific needs.</p>
            </div>
          </div>
          <div className="border-t border-border pt-3 space-y-2.5">
            <p className="font-semibold text-xs uppercase text-muted-foreground">Features</p>
            <div className="flex gap-2"><Zap className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" /><p className="text-xs"><b>Auto-Route:</b> Automatically sends your message to the best AI for the task. Naomi delegates to other agents as needed.</p></div>
            <div className="flex gap-2"><Search className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" /><p className="text-xs"><b>Deep Search:</b> Searches across the website and all AI training files for a more comprehensive response.</p></div>
            <div className="flex gap-2"><Brain className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" /><p className="text-xs"><b>Training:</b> When On, the AI learns from your conversations. When Off, your messages aren't used for learning.</p></div>
            <div className="flex gap-2"><Bookmark className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" /><p className="text-xs"><b>Saved:</b> When On, conversations are saved. When Off, they're ephemeral and won't be stored.</p></div>
          </div>

          <div className="border-t border-border pt-3">
            <p className="font-semibold text-xs uppercase text-muted-foreground mb-2">Prompt examples — click to fill the chat</p>
            <div className="flex flex-col gap-1.5">
              {CHAT_PROMPTS.map((p) => (
                <button
                  key={p.label}
                  onClick={() => { if (onFill) onFill(p.prompt); else onClose(); }}
                  className="flex items-start gap-2 text-left px-2.5 py-2 rounded-lg border border-border hover:border-primary/40 hover:bg-primary/5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold">{p.label}</p>
                    <p className="text-[11px] text-muted-foreground line-clamp-2">{p.prompt}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}