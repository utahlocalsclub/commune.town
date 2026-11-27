import { useState, useRef, useEffect } from "react";
import { X, Upload, Loader2, Mic, FileAudio, Sparkles, Save, CheckCircle2, Square } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { invokeAi, invokeAiTranscribe } from "@/lib/aiBackend";

/**
 * CallRecordingModal — upload a call recording (Google Voice export, etc.),
 * transcribe it with Whisper, run an AI sales-coach breakdown, and save the
 * transcript + summary to the contact's activity log + media files.
 */
export default function CallRecordingModal({ contact, onClose, onSaved }) {
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [breakdown, setBreakdown] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordTime, setRecordTime] = useState(0);
  const mediaRecorderRef = useRef(null);
  const recordTimerRef = useRef(null);

  // Cleanup recording on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try { mediaRecorderRef.current.stop(); } catch {}
      }
    };
  }, []);

  const handleFile = async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploading(true); setError("");
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file: f });
      setFile({ url: file_url, name: f.name, size: f.size, type: f.type });
      setTranscript(""); setBreakdown(null); setSaved(false);
    } catch (err) { setError("Upload failed: " + (err?.message || "")); }
    finally { setUploading(false); if (e.target) e.target.value = ""; }
  };

  const transcribe = async () => {
    if (!file) return;
    setTranscribing(true); setError("");
    try {
      const res = await invokeAiTranscribe({ audio_url: file.url });
      setTranscript(res || "");
      if (!res) setError("No speech detected in the recording.");
    } catch (err) { setError("Transcription failed: " + (err?.message || "")); }
    finally { setTranscribing(false); }
  };

  const analyze = async () => {
    if (!transcript) return;
    setAnalyzing(true); setError("");
    try {
      const ctx = contact ? `Contact: ${contact.name}${contact.company ? " at " + contact.company : ""}. Industry: ${contact.category || (contact.industries || []).join(", ") || "unknown"}.` : "";
      const prompt = `You are a sales call coach. Analyze this transcribed sales call transcript.\n${ctx}\n\nTranscript:\n${transcript.slice(0, 8000)}\n\nProduce a structured breakdown: a concise summary, key points discussed, action items (specific next steps with owner if mentioned), recommended next steps for the salesperson, overall sentiment (positive/neutral/negative), and a talk-listen ratio estimate (salesperson vs prospect speaking time, as a short phrase).`;
      const res = await invokeAi({
        prompt,
        response_json_schema: {
          type: "object",
          properties: {
            summary: { type: "string" },
            keyPoints: { type: "array", items: { type: "string" } },
            actionItems: { type: "array", items: { type: "string" } },
            nextSteps: { type: "array", items: { type: "string" } },
            sentiment: { type: "string" },
            talkRatio: { type: "string" },
          },
        },
      });
      setBreakdown(res || {});
    } catch (err) { setError("AI breakdown failed: " + (err?.message || "")); }
    finally { setAnalyzing(false); }
  };

  const save = async () => {
    if (!contact?.id) { onClose(); return; }
    setSaving(true); setError("");
    try {
      const now = new Date().toISOString();
      const summaryText = breakdown?.summary || transcript.slice(0, 200);
      const lines = [`📞 Call Recording — ${new Date().toLocaleString()}`, summaryText];
      if (breakdown?.keyPoints?.length) lines.push("Key points: " + breakdown.keyPoints.join("; "));
      if (breakdown?.actionItems?.length) lines.push("Action items: " + breakdown.actionItems.join("; "));
      if (breakdown?.nextSteps?.length) lines.push("Next steps: " + breakdown.nextSteps.join("; "));
      if (breakdown?.sentiment) lines.push(`Sentiment: ${breakdown.sentiment}`);
      if (breakdown?.talkRatio) lines.push(`Talk/listen: ${breakdown.talkRatio}`);
      const note = lines.join("\n");

      await base44.entities.Activity.create({
        type: "call", subject: `Call Recording — ${contact.name}`,
        description: note, status: "completed",
        contact_id: contact.id, contact_name: contact.name, owner: "me",
      }).catch(() => {});

      const c = await base44.entities.Contact.get(contact.id);
      const log = [...(c.activity_log || []), { type: "call_recording", timestamp: now, note, details: "AI-transcribed call recording" }];
      const media = [...(c.media_files || []), { url: file.url, name: file.name, type: file.type || "audio", uploaded_at: now, tags: ["call recording", "transcript"], comments: [] }];
      await base44.entities.Contact.update(contact.id, {
        activity_log: log,
        media_files: media,
        call_count: (c.call_count || 0) + 1,
        last_call_date: now,
        last_activity: now,
        call_notes: summaryText,
      });
      setSaved(true);
      onSaved?.();
    } catch (err) { setError("Save failed: " + (err?.message || "")); }
    finally { setSaving(false); }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = async () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const fileObj = new File([blob], `recording-${Date.now()}.webm`, { type: "audio/webm" });
        setUploading(true); setError("");
        try {
          const { file_url } = await base44.integrations.Core.UploadFile({ file: fileObj });
          setFile({ url: file_url, name: fileObj.name, size: fileObj.size, type: "audio/webm" });
          setTranscript(""); setBreakdown(null); setSaved(false);
        } catch (err) { setError("Upload failed: " + (err?.message || "")); }
        finally { setUploading(false); }
        stream.getTracks().forEach(t => t.stop());
      };
      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
      setRecordTime(0);
      recordTimerRef.current = setInterval(() => setRecordTime(t => t + 1), 1000);
    } catch (err) { setError("Microphone access denied: " + (err?.message || "")); }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try { mediaRecorderRef.current.stop(); } catch {}
    }
    if (recordTimerRef.current) { clearInterval(recordTimerRef.current); recordTimerRef.current = null; }
    setRecording(false);
  };

  const fmtSize = (b) => b ? (b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`) : "";

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-0 sm:p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-xl w-full border border-border h-full sm:h-auto sm:max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="font-syne font-bold text-lg flex items-center gap-2"><Mic className="w-5 h-5 text-primary" /> Call Recording</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {error && <div className="p-2.5 bg-destructive/10 text-destructive rounded-lg text-xs">{error}</div>}
          {contact && <p className="text-sm text-muted-foreground">Logging to <span className="font-medium text-foreground">{contact.name}</span></p>}

          {!file ? (
            <div className="space-y-3">
              {/* Live record button — uses the phone/desktop microphone */}
              {recording ? (
                <div className="flex items-center justify-center gap-3 p-4 bg-red-50 dark:bg-red-950/20 rounded-xl border border-red-200 dark:border-red-900">
                  <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-sm font-medium text-red-600">Recording… {Math.floor(recordTime / 60)}:{String(recordTime % 60).padStart(2, "0")}</span>
                  <button onClick={stopRecording} className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700">
                    <Square className="w-3 h-3" /> Stop
                  </button>
                </div>
              ) : (
                <button onClick={startRecording} disabled={uploading} className="w-full flex items-center justify-center gap-2 p-4 border-2 border-dashed border-primary/30 rounded-xl text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-50">
                  {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                  {uploading ? "Uploading…" : "Record from microphone"}
                </button>
              )}
              {/* File upload */}
              <label className="flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed border-border rounded-xl cursor-pointer hover:border-primary/40 text-center">
                {uploading ? <Loader2 className="w-6 h-6 animate-spin text-primary" /> : <Upload className="w-6 h-6 text-muted-foreground" />}
                <span className="text-sm font-medium">{uploading ? "Uploading…" : "Upload recording file"}</span>
                <span className="text-xs text-muted-foreground">MP3, WAV, M4A, OGG — max 25 MB</span>
                <input type="file" accept="audio/*" onChange={handleFile} className="hidden" />
              </label>
            </div>
          ) : (
            <div className="flex items-center gap-2 p-3 bg-muted/40 rounded-lg">
              <FileAudio className="w-4 h-4 text-primary flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{file.name}</p>
                <p className="text-xs text-muted-foreground">{fmtSize(file.size)}</p>
              </div>
              <audio controls src={file.url} className="h-8 max-w-[40%]" />
              <button onClick={() => { setFile(null); setTranscript(""); setBreakdown(null); setSaved(false); }} className="text-xs text-muted-foreground hover:text-destructive">Remove</button>
            </div>
          )}

          {file && !transcript && (
            <button onClick={transcribe} disabled={transcribing} className="w-full px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {transcribing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
              {transcribing ? "Transcribing…" : "Transcribe Recording"}
            </button>
          )}

          {transcript && (
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase block mb-1">Transcript</label>
              <div className="p-3 bg-muted/30 rounded-lg border border-border text-sm max-h-40 overflow-y-auto whitespace-pre-wrap">{transcript}</div>
            </div>
          )}

          {transcript && !breakdown && (
            <button onClick={analyze} disabled={analyzing} className="w-full px-4 py-2.5 bg-purple-600 text-white rounded-lg text-sm font-medium hover:bg-purple-700 disabled:opacity-50 flex items-center justify-center gap-2">
              {analyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {analyzing ? "Analyzing…" : "AI Breakdown"}
            </button>
          )}

          {breakdown && (
            <div className="space-y-2.5 p-3 bg-purple-50 dark:bg-purple-950/20 rounded-lg border border-purple-200 dark:border-purple-900">
              {breakdown.summary && <p className="text-sm"><span className="font-semibold">Summary:</span> {breakdown.summary}</p>}
              {breakdown.sentiment && <p className="text-xs text-muted-foreground"><span className="font-semibold">Sentiment:</span> {breakdown.sentiment}{breakdown.talkRatio ? ` · Talk/listen: ${breakdown.talkRatio}` : ""}</p>}
              {breakdown.keyPoints?.length > 0 && <div><p className="text-xs font-semibold mb-0.5">Key Points</p><ul className="text-xs list-disc list-inside space-y-0.5">{breakdown.keyPoints.map((p, i) => <li key={i}>{p}</li>)}</ul></div>}
              {breakdown.actionItems?.length > 0 && <div><p className="text-xs font-semibold mb-0.5">Action Items</p><ul className="text-xs list-disc list-inside space-y-0.5">{breakdown.actionItems.map((p, i) => <li key={i}>{p}</li>)}</ul></div>}
              {breakdown.nextSteps?.length > 0 && <div><p className="text-xs font-semibold mb-0.5">Recommended Next Steps</p><ul className="text-xs list-disc list-inside space-y-0.5">{breakdown.nextSteps.map((p, i) => <li key={i}>{p}</li>)}</ul></div>}
            </div>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 px-4 py-2.5 border border-border rounded-lg text-sm font-medium hover:bg-muted">Close</button>
          {saved ? (
            <div className="flex-1 px-4 py-2.5 bg-green-100 text-green-700 rounded-lg text-sm font-medium flex items-center justify-center gap-2"><CheckCircle2 className="w-4 h-4" /> Saved to contact</div>
          ) : (
            <button onClick={save} disabled={!file || saving} className="flex-1 px-4 py-2.5 bg-primary text-white rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center gap-2">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Save to Contact
            </button>
          )}
        </div>
      </div>
    </div>
  );
}