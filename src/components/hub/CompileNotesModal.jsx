import { useState, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { invokeAi } from "@/lib/aiBackend";
import { X, Mic, Loader2, Copy, Send, Trash2, Sparkles, FileText, CheckCircle2 } from "lucide-react";

/**
 * CompileNotesModal — capture a long, rambling, off-the-cuff voice monologue
 * (the "all over the place" notes the user remembers aloud), then compile it
 * into clean, organized, readable notes via an LLM. The mic stays live across
 * pauses so the user can think mid-sentence without being cut off.
 *
 * Result can be copied, sent into the active chat (so the agent can act on /
 * save it), or cleared to start over.
 */
export default function CompileNotesModal({ activeAgent, onClose, onInsertIntoChat }) {
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [compiled, setCompiled] = useState("");
  const [compiling, setCompiling] = useState(false);
  const [copied, setCopied] = useState(false);

  const recRef = useRef(null);
  const listeningRef = useRef(false);
  const bufferRef = useRef("");

  const startListening = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Voice input isn't supported in this browser. Try Chrome or Edge."); return; }
    const r = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.lang = "en-US";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) bufferRef.current += res[0].transcript + " ";
        else interim += res[0].transcript;
      }
      setTranscript((bufferRef.current + interim).trim());
    };
    r.onend = () => { if (listeningRef.current) { try { r.start(); } catch {} } else setListening(false); };
    r.onerror = (e) => { if (e.error === "not-allowed") { listeningRef.current = false; setListening(false); } };
    recRef.current = r;
    listeningRef.current = true;
    setListening(true);
    try { r.start(); } catch {}
  };

  const stopListening = () => {
    listeningRef.current = false;
    if (recRef.current) { try { recRef.current.stop(); } catch {} }
    setListening(false);
  };

  const compile = async () => {
    const raw = (bufferRef.current || transcript).trim();
    if (!raw) return;
    stopListening();
    setCompiling(true);
    try {
      const res = await invokeAi({
        prompt:
          "The user spoke the following notes aloud, off the cuff. They may be rambling, repetitive, out of order, or nonsensical. " +
          "Compile everything into clean, well-organized, easy-to-read notes. Keep ALL the information and intent, fix the flow, use headings/bullets where helpful, and write it so the user can understand it later. Don't add anything that wasn't said.\n\n" +
          "Spoken notes:\n" + raw,
      });
      const out = typeof res === "string" ? res : res?.response || "";
      setCompiled(out.trim());
    } catch (e) {
      setCompiled("Sorry, I couldn't compile those notes. " + (e.message || ""));
    } finally {
      setCompiling(false);
    }
  };

  const copy = () => {
    navigator.clipboard.writeText(compiled);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const reset = () => {
    bufferRef.current = "";
    setTranscript("");
    setCompiled("");
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-lg w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border bg-gradient-to-r from-purple-50 to-transparent dark:from-purple-950/20">
          <h2 className="text-lg font-syne font-bold flex items-center gap-2"><Sparkles className="w-5 h-5 text-purple-500" /> Compile My Notes</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-6 space-y-4 overflow-y-auto">
          <p className="text-xs text-muted-foreground">Speak your notes aloud — rambling is fine. Pause as long as you like; the mic won't cut off. When you're done, tap <span className="font-semibold text-purple-600">Compile</span> and I'll clean it into readable notes.</p>

          {/* Mic */}
          {!compiled && (
            <div className="flex flex-col items-center gap-3 py-4">
              <button onClick={listening ? stopListening : startListening} className={`relative w-20 h-20 rounded-full flex items-center justify-center transition-all shadow-lg ${listening ? "bg-purple-500" : "bg-primary hover:bg-primary/90"}`}>
                {listening && <span className="absolute inset-0 rounded-full border-4 border-purple-300 animate-ping" />}
                {listening ? (
                  <span className="flex items-end gap-1 h-8 origin-bottom">
                    {[0, 1, 2, 3, 4].map(i => <span key={i} className="w-1 bg-white rounded-full origin-bottom animate-voice-wave" style={{ height: "100%", animationDelay: `${i * 130}ms` }} />)}
                  </span>
                ) : <Mic className="w-8 h-8 text-white" />}
              </button>
              <p className="text-xs font-medium">{listening ? "Listening... take your time" : "Tap to start speaking"}</p>
              {transcript && (
                <div className="w-full bg-muted/40 border border-border rounded-lg p-3 max-h-40 overflow-y-auto">
                  <p className="text-xs text-muted-foreground italic whitespace-pre-wrap">{transcript}</p>
                </div>
              )}
            </div>
          )}

          {/* Compiled result */}
          {compiled && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm font-medium text-green-600"><CheckCircle2 className="w-4 h-4" /> Compiled notes</div>
              <textarea value={compiled} onChange={e => setCompiled(e.target.value)} rows={10} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-y" />
              <div className="flex gap-2 flex-wrap">
                <button onClick={copy} className="flex items-center gap-1.5 px-3 py-2 bg-muted border border-border rounded-lg text-xs font-medium hover:bg-muted/80">
                  {copied ? <CheckCircle2 className="w-3.5 h-3.5 text-green-600" /> : <Copy className="w-3.5 h-3.5" />} {copied ? "Copied" : "Copy"}
                </button>
                {onInsertIntoChat && (
                  <button onClick={() => { onInsertIntoChat(compiled); onClose(); }} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-lg text-xs font-medium hover:bg-primary/90">
                    <Send className="w-3.5 h-3.5" /> Send to {activeAgent?.name || "AI"}
                  </button>
                )}
                <button onClick={reset} className="flex items-center gap-1.5 px-3 py-2 border border-border rounded-lg text-xs font-medium hover:bg-muted">
                  <Trash2 className="w-3.5 h-3.5" /> Start over
                </button>
              </div>
            </div>
          )}
        </div>

        {!compiled && (
          <div className="flex gap-3 p-6 border-t border-border bg-muted/30">
            <button onClick={onClose} className="flex-1 px-4 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
            <button onClick={compile} disabled={(!transcript.trim() && !bufferRef.current.trim()) || compiling} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-purple-600 text-white rounded-xl text-sm font-medium hover:bg-purple-700 disabled:opacity-50">
              {compiling ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
              {compiling ? "Compiling..." : "Compile into notes"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}