import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Upload, Link, Youtube, Loader2 } from "lucide-react";

const MEDIA_TYPES = ["image", "video", "youtube", "vimeo"];

export default function SlideEditor({ slide, onChange, brandColor }) {
  const [uploading, setUploading] = useState(false);
  const [formQuestions, setFormQuestions] = useState([]);

  useEffect(() => {
    if (slide.type === "form") {
      try { setFormQuestions(JSON.parse(slide.content || "[]")); } catch { setFormQuestions([]); }
    }
  }, [slide.content, slide.type]);

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    onChange({ media_url: file_url, media_type: file.type.startsWith("video") ? "video" : "image" });
    setUploading(false);
  };

  const addQuestion = () => {
    const newQ = [...formQuestions, { id: Date.now(), label: "New Question", type: "text", options: [], logic: [] }];
    setFormQuestions(newQ);
    onChange({ content: JSON.stringify(newQ) });
  };

  const updateQuestion = (idx, data) => {
    const updated = formQuestions.map((q, i) => i === idx ? { ...q, ...data } : q);
    setFormQuestions(updated);
    onChange({ content: JSON.stringify(updated) });
  };

  const removeQuestion = (idx) => {
    const updated = formQuestions.filter((_, i) => i !== idx);
    setFormQuestions(updated);
    onChange({ content: JSON.stringify(updated) });
  };

  const addOption = (qIdx) => {
    const updated = formQuestions.map((q, i) => i === qIdx
      ? { ...q, options: [...(q.options || []), { label: "Option", shows_slides: [], hides_slides: [] }] }
      : q
    );
    setFormQuestions(updated);
    onChange({ content: JSON.stringify(updated) });
  };

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Preview */}
      <div className="flex-1 bg-muted/50 flex items-center justify-center p-8">
        <div
          className="w-full max-w-2xl aspect-video rounded-2xl shadow-2xl overflow-hidden relative border border-border"
          style={{ backgroundColor: slide.background_color || brandColor || "#0ea5e9" }}
        >
          {slide.media_url && slide.media_type === "image" && (
            <img src={slide.media_url} alt="" className="absolute inset-0 w-full h-full object-cover" />
          )}
          {slide.media_url && slide.media_type === "video" && (
            <video src={slide.media_url} className="absolute inset-0 w-full h-full object-cover" muted loop autoPlay />
          )}
          {(slide.media_type === "youtube" || slide.media_type === "vimeo") && slide.media_url && (
            <iframe
              src={slide.media_type === "youtube"
                ? `https://www.youtube.com/embed/${slide.media_url.split("v=")[1]}`
                : `https://player.vimeo.com/video/${slide.media_url.split("/").pop()}`}
              className="absolute inset-0 w-full h-full"
              allowFullScreen
            />
          )}
          <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-white">
            {slide.title && (
              <h2 className="font-syne font-bold text-2xl lg:text-3xl text-center mb-3 drop-shadow">
                {slide.title}
              </h2>
            )}
            {slide.type !== "form" && slide.type !== "video" && slide.content && (
              <p className="text-sm lg:text-base text-center text-white/80 max-w-md">{slide.content}</p>
            )}
            {slide.type === "cta" && (
              <button
                className="mt-4 px-6 py-3 rounded-xl font-semibold text-sm shadow-lg"
                style={{ backgroundColor: "white", color: brandColor || "#0ea5e9" }}
              >
                {slide.cta_text || "Get Started →"}
              </button>
            )}
            {slide.type === "form" && formQuestions.length === 0 && (
              <p className="text-white/60 text-sm">Add questions in the editor →</p>
            )}
          </div>
        </div>
      </div>

      {/* Editor panel */}
      <div className="w-80 border-l border-border bg-card overflow-y-auto p-4 space-y-5">
        <div>
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Slide Title</label>
          <input
            value={slide.title || ""}
            onChange={e => onChange({ title: e.target.value })}
            className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
            placeholder="Enter slide title..."
          />
        </div>

        {slide.type !== "form" && (
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">
              {slide.type === "cta" ? "Button Text" : "Content / Caption"}
            </label>
            <textarea
              value={slide.content || ""}
              onChange={e => onChange({ content: e.target.value })}
              rows={3}
              className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30 resize-none"
              placeholder={slide.type === "cta" ? "e.g. Get Started Now" : "Enter content..."}
            />
          </div>
        )}

        {slide.type !== "form" && (
          <>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Media Type</label>
              <div className="space-y-2">
                <div className="flex gap-1 flex-wrap">
                  {MEDIA_TYPES.map(mt => (
                    <button
                      key={mt}
                      onClick={() => onChange({ media_type: mt, media_url: "" })}
                      className={`px-3 py-1.5 text-xs rounded-lg border capitalize transition-colors ${
                        slide.media_type === mt ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-primary/50"
                      }`}
                    >
                      {mt === "image" ? "🖼 Image" : mt === "video" ? "🎬 Video" : mt === "youtube" ? "▶ YouTube" : "🎥 Vimeo"}
                    </button>
                  ))}
                </div>

                {/* Upload for image */}
                {slide.media_type === "image" && (
                  <label className="flex items-center gap-2 justify-center px-3 py-3 border-2 border-dashed border-border rounded-lg cursor-pointer hover:bg-muted transition-colors">
                    {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-muted-foreground" />}
                    <span className="text-xs text-muted-foreground">{uploading ? "Uploading..." : slide.media_url ? "Replace image" : "Upload image"}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleFileUpload} />
                  </label>
                )}

                {/* Upload OR paste URL for video */}
                {slide.media_type === "video" && (
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 justify-center px-3 py-3 border-2 border-dashed border-border rounded-lg cursor-pointer hover:bg-muted transition-colors">
                      {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-muted-foreground" />}
                      <span className="text-xs text-muted-foreground">{uploading ? "Uploading..." : slide.media_url ? "Replace video" : "Upload video file"}</span>
                      <input type="file" accept="video/*" className="hidden" onChange={handleFileUpload} />
                    </label>
                    <p className="text-xs text-center text-muted-foreground">— or paste a video URL —</p>
                    <input
                      value={slide.media_url || ""}
                      onChange={e => onChange({ media_url: e.target.value })}
                      placeholder="Paste video URL (mp4, etc.)..."
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                )}

                {/* YouTube URL */}
                {slide.media_type === "youtube" && (
                  <div>
                    <input
                      value={slide.media_url || ""}
                      onChange={e => onChange({ media_url: e.target.value })}
                      placeholder="Paste YouTube URL, e.g. https://youtube.com/watch?v=..."
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                    <p className="text-xs text-muted-foreground mt-1">Paste the full YouTube video URL</p>
                  </div>
                )}

                {/* Vimeo URL */}
                {slide.media_type === "vimeo" && (
                  <div>
                    <input
                      value={slide.media_url || ""}
                      onChange={e => onChange({ media_url: e.target.value })}
                      placeholder="Paste Vimeo URL, e.g. https://vimeo.com/123456"
                      className="w-full px-3 py-2 bg-background border border-border rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                )}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Background Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={slide.background_color || brandColor || "#0ea5e9"}
                  onChange={e => onChange({ background_color: e.target.value })}
                  className="w-10 h-10 rounded-lg border border-border cursor-pointer"
                />
                <span className="text-xs text-muted-foreground">{slide.background_color || brandColor || "#0ea5e9"}</span>
              </div>
            </div>
          </>
        )}

        {slide.type === "form" && (
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Questions</label>
              <button
                onClick={addQuestion}
                className="text-xs text-primary hover:underline font-medium"
              >
                + Add Question
              </button>
            </div>
            <div className="space-y-3">
              {formQuestions.map((q, qIdx) => (
                <div key={q.id} className="bg-background border border-border rounded-xl p-3 space-y-2">
                  <input
                    value={q.label}
                    onChange={e => updateQuestion(qIdx, { label: e.target.value })}
                    className="w-full text-xs font-medium bg-transparent focus:outline-none border-b border-border pb-1"
                  />
                  <select
                    value={q.type}
                    onChange={e => updateQuestion(qIdx, { type: e.target.value })}
                    className="w-full text-xs bg-muted rounded-lg px-2 py-1 border border-border"
                  >
                    <option value="text">Text Input</option>
                    <option value="single">Single Choice</option>
                    <option value="multi">Multiple Choice</option>
                    <option value="yesno">Yes / No</option>
                  </select>
                  {(q.type === "single" || q.type === "multi") && (
                    <div className="space-y-1">
                      {(q.options || []).map((opt, oIdx) => (
                        <input
                          key={oIdx}
                          value={opt.label}
                          onChange={e => {
                            const opts = [...q.options];
                            opts[oIdx] = { ...opts[oIdx], label: e.target.value };
                            updateQuestion(qIdx, { options: opts });
                          }}
                          placeholder={`Option ${oIdx + 1}`}
                          className="w-full text-xs px-2 py-1.5 bg-muted rounded-lg border border-border focus:outline-none"
                        />
                      ))}
                      <button onClick={() => addOption(qIdx)} className="text-xs text-primary hover:underline">+ Add option</button>
                    </div>
                  )}
                  <button onClick={() => removeQuestion(qIdx)} className="text-xs text-destructive hover:underline">Remove</button>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              💡 Tip: Question answers can show/hide slides to personalize the deck experience.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}