import { useState, useRef, useEffect } from "react";
import {
  Send, Loader2, Plus, SlidersHorizontal, Mic, Headphones, HelpCircle,
  X, Paperclip, Bookmark, Brain, Zap, Trash2, CornerDownLeft, Monitor,
  Library, Sparkles, Wand2,
} from "lucide-react";
import Recommendations from "./Recommendations";
import CompileNotesModal from "./CompileNotesModal";
import VoiceInput from "../VoiceInput";
import { AI_TOOLS, TOOL_PLACEHOLDERS } from "./AIToolBar";

export default function ChatComposer(props) {
  const {
    activeAgent, input, setInput, handleSend, loading, enterToSend, setEnterToSend,
    savedOn, setSavedOn, trainingOn, setTrainingOn, autoRoute, setAutoRoute,
    handleDelete, handleAttach, fileInputRef, attachedUrl, setAttachedUrl,
    showLibrary, setShowLibrary, startVoice, listening, cycleVoiceMode, voiceMode, handleToggle,
    tool, setTool, onOpenHelp,
  } = props;

  const [activePopup, setActivePopup] = useState(null);
  const [showCompile, setShowCompile] = useState(false);
  const [explainPending, setExplainPending] = useState(false);
  const containerRef = useRef(null);
  const textareaRef = useRef(null);

  const adjustTextareaHeight = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 220) + "px";
  };

  useEffect(() => {
    if (textareaRef.current && !input) {
      textareaRef.current.style.height = "auto";
    } else if (textareaRef.current) {
      adjustTextareaHeight();
    }
  }, [input]);

  useEffect(() => {
    const handler = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) setActivePopup(null);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  useEffect(() => {
    if (explainPending && attachedUrl) {
      setExplainPending(false);
      handleSend("Please explain this document — summarize what it's about, the key points, and anything I should know or do about it.");
    }
  }, [explainPending, attachedUrl]);

  const togglePopup = (name) => setActivePopup(prev => prev === name ? null : name);

  return (
    <div className="flex-shrink-0 border-t border-border bg-card flex flex-col" ref={containerRef}>
      {/* Recommendations — 3 random prompts that fill the input (not auto-send) */}
      <Recommendations
        agentName={activeAgent.name}
        onFill={(text) => setInput(text)}
        onOpenHelp={() => { if (onOpenHelp) onOpenHelp(); else togglePopup('help'); }}
      />

      {/* Attached file indicator */}
      {attachedUrl && (
        <div className="flex items-center gap-1 text-[10px] text-primary px-3 py-1 border-t border-border">
          <Paperclip className="w-2.5 h-2.5" /> Attached file
          <button onClick={() => setAttachedUrl("")} className="text-destructive ml-auto"><X className="w-2.5 h-2.5" /></button>
        </div>
      )}

      {/* Input + actions — textarea on top (full width), buttons in a row below */}
      <div className="relative p-2 flex flex-col gap-1.5">
        {/* Textarea — full width, no buttons on the sides */}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onInput={adjustTextareaHeight}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && enterToSend) { e.preventDefault(); handleSend(); } }}
          placeholder={(TOOL_PLACEHOLDERS[tool] || TOOL_PLACEHOLDERS.chat)(activeAgent.name)}
          rows={1}
          className="w-full min-h-[40px] max-h-56 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-primary/30 resize-none overflow-y-auto"
        />

        {/* Action buttons — below the text box */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-0.5">
            <button onClick={() => togglePopup('toggles')} className={"p-1.5 rounded-md " + (activePopup === 'toggles' ? "bg-primary/15 text-primary" : "hover:bg-muted text-muted-foreground")} title="Options">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => togglePopup('plus')} className={"p-1.5 rounded-md " + (activePopup === 'plus' ? "bg-primary/15 text-primary" : "hover:bg-muted text-muted-foreground")} title="Upload">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-0.5">
            <VoiceInput onTranscript={(t) => setInput(prev => (prev || "") + t)} className="p-1.5 rounded-md hover:bg-muted" title="Speak to type" />
            <button onClick={cycleVoiceMode} className={"p-1.5 rounded-md " + (voiceMode === "twoway" ? "bg-primary/15 text-primary" : "hover:bg-muted text-muted-foreground")} title="Two-way voice chat">
              <Headphones className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => togglePopup('help')} className={"p-1.5 rounded-md " + (activePopup === 'help' ? "bg-primary/15 text-primary" : "hover:bg-muted text-muted-foreground")} title="AI capabilities">
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleSend}
              disabled={!input || !input.trim() || loading}
              className="flex items-center justify-center w-8 h-8 bg-primary text-white rounded-md hover:bg-primary/90 disabled:opacity-40 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <input ref={fileInputRef} type="file" className="hidden" onChange={handleAttach} />

        {/* Toggle popup */}
        {activePopup === 'toggles' && (
          <div className="absolute bottom-full left-0 mb-1 bg-card border border-border rounded-md shadow-lg z-30 min-w-48 overflow-hidden">
            <button onClick={() => handleToggle("savedOn", savedOn, setSavedOn)} className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-muted border-b border-border">
              <span className="flex items-center gap-2 text-muted-foreground"><Bookmark className="w-3 h-3" /> Save chats</span>
              <span className={savedOn ? "text-green-600 font-medium" : "text-muted-foreground"}>{savedOn ? "On" : "Off"}</span>
            </button>
            <button onClick={() => handleToggle("trainingOn", trainingOn, setTrainingOn)} className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-muted border-b border-border">
              <span className="flex items-center gap-2 text-muted-foreground"><Brain className="w-3 h-3" /> AI training</span>
              <span className={trainingOn ? "text-green-600 font-medium" : "text-muted-foreground"}>{trainingOn ? "On" : "Off"}</span>
            </button>
            <button onClick={() => handleToggle("autoRoute", autoRoute, setAutoRoute)} className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-muted border-b border-border">
              <span className="flex items-center gap-2 text-muted-foreground"><Zap className="w-3 h-3" /> Auto-route</span>
              <span className={autoRoute ? "text-green-600 font-medium" : "text-muted-foreground"}>{autoRoute ? "On" : "Off"}</span>
            </button>
            <button onClick={() => setEnterToSend(!enterToSend)} className="w-full flex items-center justify-between px-3 py-2 text-xs hover:bg-muted border-b border-border">
              <span className="flex items-center gap-2 text-muted-foreground"><CornerDownLeft className="w-3 h-3" /> Enter to send</span>
              <span className={enterToSend ? "text-green-600 font-medium" : "text-muted-foreground"}>{enterToSend ? "On" : "Off"}</span>
            </button>
            <button onClick={() => { handleDelete(); setActivePopup(null); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs text-destructive hover:bg-destructive/10 border-t border-border">
              <Trash2 className="w-3 h-3" /> Delete chat history
            </button>
          </div>
        )}

        {/* Plus popup */}
        {activePopup === 'plus' && (
          <div className="absolute bottom-full left-0 mb-1 bg-card border border-border rounded-md shadow-lg z-30 min-w-48 overflow-hidden">
            <button onClick={() => { fileInputRef.current && fileInputRef.current.click(); setActivePopup(null); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted border-b border-border text-left">
              <Monitor className="w-3 h-3" /> Upload from PC
            </button>
            <button onClick={() => { setShowLibrary(true); setActivePopup(null); }} className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-muted text-left">
              <Library className="w-3 h-3" /> Upload from Library
            </button>
          </div>
        )}

        {/* Help popup */}
        {activePopup === 'help' && (
          <div className="absolute bottom-full right-0 mb-1 bg-card border border-border rounded-md shadow-lg z-30 p-3 w-56 text-[11px] text-muted-foreground space-y-1">
            <div className="flex items-center justify-between mb-1">
              <p className="font-semibold text-foreground text-xs">AI Capabilities</p>
              <button onClick={() => setActivePopup(null)}><X className="w-3 h-3" /></button>
            </div>
            <p className="font-semibold text-foreground text-[11px] pt-1">Quick actions (chips above the box):</p>
            <p>• <b>Compile my notes</b> — speak rambling notes aloud, I clean them up</p>
            <p>• <b>Explain a document</b> — upload a file, I summarize it</p>
            <p>• <b>Draft an email / Add a contact / Make a to-do</b> — guided flows</p>
            <p className="font-semibold text-foreground text-[11px] pt-1">Just ask me anything:</p>
            <p>• Deep web search — "search the web for..."</p>
            <p>• Search your CRM data and files</p>
            <p>• Generate images — "create an image of..."</p>
            <p>• Create documents — "write a document about..."</p>
            <p>• Download files — "create a downloadable file..."</p>
            <p>• Voice: tap the mic to speak-to-type, or headphones for a live two-way voice call (stays listening through long pauses — take your time)</p>
            <p className="text-[10px] italic pt-1 border-t border-border mt-2">No toggles needed — just ask!</p>
          </div>
        )}
      </div>

      {showCompile && (
        <CompileNotesModal
          activeAgent={activeAgent}
          onClose={() => setShowCompile(false)}
          onInsertIntoChat={(text) => handleSend("Here are notes I just compiled by voice:\n\n" + text + "\n\nHelp me put these somewhere useful — save to a contact's notes, draft an email, or create a task. Ask me where.")}
        />
      )}
    </div>
  );
}