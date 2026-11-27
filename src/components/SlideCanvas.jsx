import { useState, useRef, useCallback, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import {
  Type, Image, MousePointerClick, Trash2, Upload, Loader2,
  Bold, ChevronUp, ChevronDown, ChevronsUp, ChevronsDown, Layers,
  Video, FileText, ExternalLink, Maximize2, Minimize2, Music, Volume2,
  Square, Circle, Triangle, Clock, Play, SkipForward, Zap, Library, Magnet,
  Layout
} from "lucide-react";
import { Switch } from "@/components/ui/switch";
import MediaLibraryPicker from "./decks/MediaLibraryPicker";

const FONTS = ["Inter", "Arial", "Georgia", "Times New Roman", "Courier New", "Impact", "Helvetica", "Trebuchet MS", "Verdana", "Comic Sans MS"];
const THEME_PRIMARY = "#0ea5e9";

function parseElements(content) {
  try { return JSON.parse(content || "[]"); } catch { return []; }
}

const HANDLES = ["nw", "ne", "sw", "se"];

const handlePositions = {
  nw: { top: -5, left: -5, cursor: "nw-resize" },
  ne: { top: -5, right: -5, cursor: "ne-resize" },
  sw: { bottom: -5, left: -5, cursor: "sw-resize" },
  se: { bottom: -5, right: -5, cursor: "se-resize" },
};

function fitToSlide(natW, natH) {
  const slideW = 800, slideH = 450;
  const scale = Math.min(slideW / natW, slideH / natH);
  return { w: Math.round(natW * scale), h: Math.round(natH * scale) };
}

export default function SlideCanvas({ slide, onChange, brandColor, decks = [] }) {
  const [elements, setElements] = useState(parseElements(slide.content));
  const [selected, setSelected] = useState(null);
  const [editingText, setEditingText] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [fullscreenImage, setFullscreenImage] = useState(null);
  const [showMediaPicker, setShowMediaPicker] = useState(null); // "image" | "video" | null
  const canvasRef = useRef(null);
  const interactRef = useRef(null);
  const elementsRef = useRef(elements);

  useEffect(() => { elementsRef.current = elements; }, [elements]);
  useEffect(() => {
    const parsed = parseElements(slide.content);
    setElements(parsed);
    elementsRef.current = parsed;
  }, [slide.id]);

  const save = useCallback((els) => {
    setElements(els);
    elementsRef.current = els;
    onChange({ content: JSON.stringify(els) });
  }, [onChange]);

  const addElement = (type) => {
    const currentEls = elementsRef.current;
    const id = Date.now().toString();
    const base = { id, x: 10, y: 10, zIndex: currentEls.length };
    let el;
    if (type === "text") el = { ...base, type, w: 300, h: 60, content: "Double-click to edit", fontSize: 24, color: "#000000", bold: false, align: "left", fontFamily: "Inter" };
    else if (type === "image") el = { ...base, type, w: 240, h: 160, src: "", fillSlide: false, aspectRatio: 1.5 };
    else if (type === "button") el = { ...base, type, w: 160, h: 44, content: "Click Me", bgColor: "#ffffff", textColor: brandColor || THEME_PRIMARY, fontSize: 14, fontFamily: "Inter", bold: false, href: "", action: "url" };
    else if (type === "video") el = { ...base, type, w: 400, h: 225, src: "", videoType: "url", aspectRatio: 16/9, advanceOnComplete: false, fillSlide: false };
    else if (type === "form") el = { ...base, type, w: 320, h: 200, questions: [], bgColor: "#ffffff" };
    else if (type === "shape") el = { ...base, type, shape: "rectangle", w: 150, h: 100, fillColor: THEME_PRIMARY, borderColor: "#000000", borderWidth: 0, borderRadius: 8, opacity: 1 };
    const newEls = [...currentEls, el];
    save(newEls);
    setSelected(id);
  };

  const updateEl = useCallback((id, updates) => {
    const newEls = elementsRef.current.map(e => e.id === id ? { ...e, ...updates } : e);
    save(newEls);
  }, [save]);

  const deleteEl = (id) => {
    save(elementsRef.current.filter(e => e.id !== id));
    setSelected(null);
  };

  const uploadImage = async (e, id) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    const img = new window.Image();
    img.onload = () => {
      const natW = img.naturalWidth || 800;
      const natH = img.naturalHeight || 600;
      const { w, h } = fitToSlide(natW, natH);
      updateEl(id, { src: file_url, w, h, aspectRatio: natW / natH, fillSlide: false });
      setUploading(false);
    };
    img.onerror = () => { updateEl(id, { src: file_url }); setUploading(false); };
    img.src = file_url;
  };

  const pickImageFromLibrary = (id, url) => {
    setShowMediaPicker(null);
    const img = new window.Image();
    img.onload = () => {
      const natW = img.naturalWidth || 800;
      const natH = img.naturalHeight || 600;
      const { w, h } = fitToSlide(natW, natH);
      updateEl(id, { src: url, w, h, aspectRatio: natW / natH, fillSlide: false });
    };
    img.onerror = () => { updateEl(id, { src: url }); };
    img.src = url;
  };

  const uploadVideo = async (e, id) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    const vid = document.createElement("video");
    vid.onloadedmetadata = () => {
      const natW = vid.videoWidth || 1280;
      const natH = vid.videoHeight || 720;
      const { w, h } = fitToSlide(natW, natH);
      updateEl(id, { src: file_url, videoType: "url", w, h, aspectRatio: natW / natH });
      setUploading(false);
    };
    vid.onerror = () => { updateEl(id, { src: file_url, videoType: "url", aspectRatio: 16/9 }); setUploading(false); };
    vid.src = file_url;
  };

  const pickVideoFromLibrary = (id, url) => {
    setShowMediaPicker(null);
    const vid = document.createElement("video");
    vid.onloadedmetadata = () => {
      const natW = vid.videoWidth || 1280;
      const natH = vid.videoHeight || 720;
      const { w, h } = fitToSlide(natW, natH);
      updateEl(id, { src: url, videoType: "url", w, h, aspectRatio: natW / natH });
    };
    vid.onerror = () => { updateEl(id, { src: url, videoType: "url", aspectRatio: 16/9 }); };
    vid.src = url;
  };

  const moveLayer = (id, dir) => {
    const els = elementsRef.current;
    const sorted = [...els].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    const idx = sorted.findIndex(e => e.id === id);
    if (dir === "up" && idx < sorted.length - 1) { [sorted[idx].zIndex, sorted[idx + 1].zIndex] = [sorted[idx + 1].zIndex, sorted[idx].zIndex]; }
    else if (dir === "down" && idx > 0) { [sorted[idx].zIndex, sorted[idx - 1].zIndex] = [sorted[idx - 1].zIndex, sorted[idx].zIndex]; }
    else if (dir === "front") { const maxZ = sorted.length - 1; sorted.forEach((e, i) => { e.zIndex = i < idx ? i : i === idx ? maxZ : i - 1; }); }
    else if (dir === "back") { sorted.forEach((e, i) => { e.zIndex = i > idx ? i : i === idx ? 0 : i + 1; }); }
    const newEls = els.map(e => { const found = sorted.find(s => s.id === e.id); return found ? { ...e, zIndex: found.zIndex } : e; });
    save(newEls);
  };

  const getCanvasScale = () => {
    if (!canvasRef.current) return { sx: 1, sy: 1 };
    return { sx: canvasRef.current.offsetWidth / 800, sy: canvasRef.current.offsetHeight / 450 };
  };

  const snapToEdges = slide.snap_to_edges !== false;

  const onMouseDownEl = useCallback((e, id, handle) => {
    e.stopPropagation();
    e.preventDefault();
    setSelected(id);
    if (editingText === id && !handle) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const { sx, sy } = getCanvasScale();
    const el = elementsRef.current.find(el => el.id === id);
    if (!el) return;
    interactRef.current = {
      type: handle ? "resize" : "drag", id, handle,
      startX: (e.clientX - rect.left) / sx, startY: (e.clientY - rect.top) / sy,
      startEl: { ...el },
    };
  }, [editingText]);

  const onMouseMove = useCallback((e) => {
    const int = interactRef.current;
    if (!int || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const { sx, sy } = getCanvasScale();
    const cx = (e.clientX - rect.left) / sx;
    const cy = (e.clientY - rect.top) / sy;
    const dx = cx - int.startX;
    const dy = cy - int.startY;
    const el = int.startEl;
    const minW = 20, minH = 20;
    const aspect = el.aspectRatio || (el.w / el.h);
    const snap = slide.snap_to_edges !== false;

    let updates;
    if (int.type === "drag") {
      let newX = el.x + dx;
      let newY = el.y + dy;
      if (snap) {
        newX = Math.max(0, Math.min(800 - el.w, newX));
        newY = Math.max(0, Math.min(450 - el.h, newY));
      }
      updates = { x: newX, y: newY };
    } else {
      let x = el.x, y = el.y, w = el.w, h = el.h;
      if (int.handle === "se") { w = Math.max(minW, el.w + dx); h = Math.max(minH, w / aspect); }
      else if (int.handle === "sw") { w = Math.max(minW, el.w - dx); x = el.x + el.w - w; h = Math.max(minH, w / aspect); }
      else if (int.handle === "ne") { w = Math.max(minW, el.w + dx); h = Math.max(minH, w / aspect); y = el.y + el.h - h; }
      else if (int.handle === "nw") { w = Math.max(minW, el.w - dx); x = el.x + el.w - w; h = Math.max(minH, w / aspect); y = el.y + el.h - h; }
      updates = { x, y, w, h };
    }

    interactRef.current._pendingUpdates = updates;
    setElements(prev => prev.map(e => e.id === int.id ? { ...e, ...updates } : e));
  }, [slide.snap_to_edges]);

  const onMouseUp = useCallback(() => {
    const int = interactRef.current;
    if (!int) return;
    interactRef.current = null;
    if (int._pendingUpdates) {
      const finalEls = elementsRef.current.map(e => e.id === int.id ? { ...e, ...int._pendingUpdates } : e);
      save(finalEls);
    }
  }, [save]);

  useEffect(() => {
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
    return () => { window.removeEventListener("mousemove", onMouseMove); window.removeEventListener("mouseup", onMouseUp); };
  }, [onMouseMove, onMouseUp]);

  const selectedEl = elements.find(e => e.id === selected);
  const sortedByZ = [...elements].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
  const [canvasFullscreen, setCanvasFullscreen] = useState(false);

  const uploadAudio = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    const { file_url } = await base44.integrations.Core.UploadFile({ file });
    onChange({ audio_url: file_url });
    setUploading(false);
  };

  const fillSlideBtn = (id) => {
    const el = elementsRef.current.find(e => e.id === id);
    if (el.fillSlide) {
      const aspect = el.aspectRatio || 1.5;
      const w = Math.min(400, 450 * aspect);
      const h = w / aspect;
      updateEl(id, { fillSlide: false, x: (800 - w) / 2, y: (450 - h) / 2, w, h });
    } else {
      updateEl(id, { fillSlide: true, x: 0, y: 0, w: 800, h: 450 });
    }
  };

  return (
    <div className="flex-1 flex overflow-hidden">
      {/* Canvas area */}
      <div className={`flex-1 bg-muted/50 flex flex-col items-center justify-center overflow-hidden min-w-0 ${canvasFullscreen ? "fixed inset-0 z-[200] bg-black p-0" : "p-6"}`}>
        {canvasFullscreen && (
          <button onClick={() => setCanvasFullscreen(false)} className="fixed top-4 right-4 z-[300] bg-white text-black rounded-full px-4 py-2 shadow-lg flex items-center gap-2 font-medium text-sm hover:bg-white/90">
            <Minimize2 className="w-4 h-4" /> Exit Fullscreen
          </button>
        )}

        {/* Toolbar */}
        <div className={`flex gap-1.5 mb-4 bg-card border border-border rounded-xl p-1.5 shadow-sm flex-wrap justify-center ${canvasFullscreen ? "hidden" : ""}`}>
          <button onClick={() => addElement("text")} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg hover:bg-muted transition-colors"><Type className="w-3.5 h-3.5" /> Text</button>
          <button onClick={() => addElement("image")} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg hover:bg-muted transition-colors"><Image className="w-3.5 h-3.5" /> Image</button>
          <button onClick={() => addElement("video")} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg hover:bg-muted transition-colors"><Video className="w-3.5 h-3.5" /> Video</button>
          <button onClick={() => addElement("button")} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg hover:bg-muted transition-colors"><MousePointerClick className="w-3.5 h-3.5" /> Button</button>
          <button onClick={() => addElement("shape")} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg hover:bg-muted transition-colors"><Square className="w-3.5 h-3.5" /> Shape</button>
          <button onClick={() => addElement("form")} className="flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg hover:bg-muted transition-colors"><FileText className="w-3.5 h-3.5" /> Smart Form</button>
        </div>

        {/* Snap toggle bar */}
        <div className={`flex items-center gap-2 mb-2 ${canvasFullscreen ? "hidden" : ""}`}>
          <Magnet className={`w-3.5 h-3.5 ${snapToEdges ? "text-primary" : "text-muted-foreground"}`} />
          <span className="text-xs text-muted-foreground">Snap to slide edges</span>
          <Switch checked={snapToEdges} onCheckedChange={(checked) => onChange({ snap_to_edges: checked })} />
        </div>

        {/* Canvas */}
        <div
          ref={canvasRef}
          className="relative shadow-2xl border border-border select-none"
          style={{ backgroundColor: slide.background_color || "#ffffff", width: "100%", maxWidth: canvasFullscreen ? "none" : 960, aspectRatio: "16/9", overflow: "hidden" }}
          onMouseDown={() => { setSelected(null); setEditingText(null); }}
        >
          {sortedByZ.map(el => {
            const isSelected = selected === el.id;
            const isFill = el.fillSlide && (el.type === "image" || el.type === "video");
            return (
              <div
                key={el.id}
                className="absolute"
                style={{
                  left: `${(el.x / 800) * 100}%`,
                  top: `${(el.y / 450) * 100}%`,
                  width: `${(el.w / 800) * 100}%`,
                  height: `${(el.h / 450) * 100}%`,
                  zIndex: (el.zIndex || 0) + 1,
                  cursor: "move",
                  userSelect: "none",
                }}
                onMouseDown={(e) => onMouseDownEl(e, el.id, null)}
                onDoubleClick={() => el.type === "text" && setEditingText(el.id)}
              >
                {el.type === "text" && (
                  editingText === el.id ? (
                    <textarea autoFocus value={el.content} onChange={e => updateEl(el.id, { content: e.target.value })} onBlur={() => setEditingText(null)} onMouseDown={e => e.stopPropagation()}
                      className="w-full h-full bg-transparent resize-none focus:outline-none"
                      style={{ fontSize: `${((el.fontSize || 24) / 800) * (canvasRef.current?.offsetWidth || 800)}px`, color: el.color || "#000", fontWeight: el.bold ? "bold" : "normal", textAlign: el.align || "left", fontFamily: el.fontFamily || "Inter" }} />
                  ) : (
                    <p className="w-full h-full overflow-hidden leading-tight whitespace-pre-wrap pointer-events-none"
                      style={{ fontSize: `${((el.fontSize || 24) / 800) * (canvasRef.current?.offsetWidth || 800)}px`, color: el.color || "#000", fontWeight: el.bold ? "bold" : "normal", textAlign: el.align || "left", fontFamily: el.fontFamily || "Inter" }}>
                      {el.content}
                    </p>
                  )
                )}

                {el.type === "image" && (
                  el.src ? <img src={el.src} alt="" className="w-full h-full pointer-events-none" draggable={false} style={{ objectFit: "contain" }} />
                    : <div className="w-full h-full flex items-center justify-center bg-black/5 border-2 border-dashed border-black/20 pointer-events-none"><Image className="w-6 h-6 text-black/30" /></div>
                )}

                {el.type === "button" && (
                  <div className="w-full h-full flex items-center justify-center rounded-xl font-semibold shadow-lg pointer-events-none"
                    style={{ backgroundColor: el.bgColor || "#fff", color: el.textColor || brandColor || THEME_PRIMARY, fontSize: el.fontSize || 14, fontFamily: el.fontFamily || "Inter", fontWeight: el.bold ? "bold" : "normal" }}>
                    {el.content}
                  </div>
                )}

                {el.type === "video" && (
                  <div className="w-full h-full bg-black flex items-center justify-center pointer-events-none">
                    {el.src ? (
                      el.videoType === "youtube" || el.videoType === "vimeo" ? <iframe src={el.src} className="w-full h-full" allowFullScreen /> : <video src={el.src} className="w-full h-full" style={{ objectFit: "contain" }} muted />
                    ) : <Video className="w-8 h-8 text-white/40" />}
                  </div>
                )}

                {el.type === "shape" && (
                  (() => {
                    const shapeStyle = { width: "100%", height: "100%", backgroundColor: el.fillColor || THEME_PRIMARY, border: el.borderWidth > 0 ? `${el.borderWidth}px solid ${el.borderColor || "#000"}` : "none", borderRadius: el.shape === "circle" ? "50%" : el.shape === "rectangle" ? (el.borderRadius || 0) : 0, opacity: el.opacity ?? 1 };
                    if (el.shape === "triangle") {
                      return <div className="w-full h-full flex items-center justify-center pointer-events-none">
                        <div style={{ width: 0, height: 0, borderLeft: `${el.w / 2}px solid transparent`, borderRight: `${el.w / 2}px solid transparent`, borderBottom: `${el.h}px solid ${el.fillColor || THEME_PRIMARY}`, opacity: el.opacity ?? 1 }} />
                      </div>;
                    }
                    return <div style={shapeStyle} className="pointer-events-none" />;
                  })()
                )}

                {el.type === "form" && (
                  <div className="w-full h-full rounded-xl bg-white/95 p-2 pointer-events-none overflow-hidden">
                    <p className="text-xs font-semibold text-gray-700 mb-1">Smart Form</p>
                    {(el.questions || []).slice(0, 3).map((q, i) => (
                      <div key={i} className="text-xs text-gray-500 border-b border-gray-100 py-0.5 truncate">{q.label || `Question ${i + 1}`}</div>
                    ))}
                    {(el.questions || []).length === 0 && <p className="text-xs text-gray-400 mt-1">Add questions in the properties panel →</p>}
                  </div>
                )}

                {isSelected && (
                  <>
                    <div className="absolute inset-0 ring-2 ring-primary pointer-events-none" />
                    {HANDLES.map(h => (
                      <div key={h} className="absolute w-3 h-3 bg-white border-2 border-primary rounded-sm z-10" style={{ ...handlePositions[h], cursor: handlePositions[h].cursor }}
                        onMouseDown={(e) => { e.stopPropagation(); onMouseDownEl(e, el.id, h); }} />
                    ))}
                  </>
                )}
              </div>
            );
          })}
        </div>
        {!canvasFullscreen && (
          <div className="flex items-center justify-between w-full mt-3" style={{ maxWidth: 960 }}>
            <p className="text-xs text-muted-foreground">Drag to move · Grab corners to resize (aspect-locked) · Double-click text to edit</p>
            <button onClick={() => setCanvasFullscreen(true)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded-lg hover:bg-muted transition-colors">
              <Maximize2 className="w-3.5 h-3.5" /> Fullscreen
            </button>
          </div>
        )}
      </div>

      {fullscreenImage && (
        <div className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center" onClick={() => setFullscreenImage(null)}>
          <button className="absolute top-4 right-4 text-white bg-white/20 rounded-full p-2 hover:bg-white/30" onClick={() => setFullscreenImage(null)}><Minimize2 className="w-6 h-6" /></button>
          <img src={fullscreenImage} alt="" className="max-w-full max-h-full object-contain" onClick={e => e.stopPropagation()} />
        </div>
      )}

      {showMediaPicker && (
        <MediaLibraryPicker
          filterType={showMediaPicker}
          onClose={() => setShowMediaPicker(null)}
          onSelect={showMediaPicker === "image" ? (url) => pickImageFromLibrary(selectedEl?.id, url) : (url) => pickVideoFromLibrary(selectedEl?.id, url)}
        />
      )}

      {/* Right panel */}
      <div className="w-72 border-l border-border bg-card overflow-y-auto flex flex-col">
        {/* Background + Slide title */}
        <div className="p-4 space-y-3 border-b border-border">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Background</label>
            <div className="flex items-center gap-2">
              <input type="color" value={slide.background_color || "#ffffff"} onChange={e => onChange({ background_color: e.target.value })} className="w-10 h-10 rounded-lg border border-border cursor-pointer" />
              <span className="text-xs text-muted-foreground">{slide.background_color || "#ffffff"}</span>
            </div>
          </div>
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">Slide Title</label>
            <input value={slide.title || ""} onChange={e => onChange({ title: e.target.value })} className="w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" placeholder="Slide title..." />
          </div>
        </div>

        {/* Audio panel */}
        <div className="p-4 border-b border-border space-y-2">
          <div className="flex items-center gap-2 mb-1">
            <Music className="w-3.5 h-3.5 text-muted-foreground" />
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Slide Audio</label>
          </div>
          {slide.audio_url ? (
            <div className="space-y-2">
              <audio controls src={slide.audio_url} className="w-full h-8" />
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={!!slide.audio_autoplay} onChange={e => onChange({ audio_autoplay: e.target.checked })} className="rounded" /><span className="text-xs text-muted-foreground flex items-center gap-1"><Play className="w-3 h-3" /> Auto-play on slide</span></label>
              <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={!!slide.audio_advance_on_complete} onChange={e => onChange({ audio_advance_on_complete: e.target.checked })} className="rounded" /><span className="text-xs text-muted-foreground flex items-center gap-1"><SkipForward className="w-3 h-3" /> Advance slide when audio ends</span></label>
              <button onClick={() => onChange({ audio_url: "" })} className="text-xs text-destructive hover:underline">Remove audio</button>
            </div>
          ) : (
            <label className="flex items-center gap-2 px-3 py-2 border-2 border-dashed border-border rounded-lg cursor-pointer hover:bg-muted text-xs text-muted-foreground">
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
              {uploading ? "Uploading..." : "Upload audio (MP3, WAV, OGG)"}
              <input type="file" accept="audio/*" className="hidden" onChange={uploadAudio} />
            </label>
          )}
        </div>

        {/* Slide timer */}
        <div className="p-4 border-b border-border space-y-2">
          <div className="flex items-center gap-2 mb-1">
            <Clock className="w-3.5 h-3.5 text-muted-foreground" />
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Auto-Advance Timer</label>
          </div>
          <div className="flex items-center gap-2">
            <input type="number" min="0" step="1" value={slide.auto_advance_seconds || ""} onChange={e => onChange({ auto_advance_seconds: e.target.value ? +e.target.value : null })} placeholder="0" className="w-16 px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" />
            <span className="text-xs text-muted-foreground">seconds (0 = off)</span>
          </div>
          <p className="text-xs text-muted-foreground">Automatically advances to the next slide after this many seconds.</p>
        </div>

        {/* Layers panel */}
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2 mb-2">
            <Layers className="w-3.5 h-3.5 text-muted-foreground" />
            <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Layers ({elements.length})</label>
          </div>
          {elements.length === 0 ? <p className="text-xs text-muted-foreground">No elements yet</p> : (
            <div className="space-y-1">
              {[...elements].sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0)).map(el => (
                <div key={el.id} onClick={() => setSelected(el.id === selected ? null : el.id)}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-lg cursor-pointer text-xs border transition-colors ${selected === el.id ? "border-primary bg-primary/5 text-primary" : "border-transparent hover:bg-muted"}`}>
                  {el.type === "text" && <Type className="w-3 h-3 flex-shrink-0" />}
                  {el.type === "image" && <Image className="w-3 h-3 flex-shrink-0" />}
                  {el.type === "button" && <MousePointerClick className="w-3 h-3 flex-shrink-0" />}
                  {el.type === "video" && <Video className="w-3 h-3 flex-shrink-0" />}
                  {el.type === "shape" && <Square className="w-3 h-3 flex-shrink-0" />}
                  {el.type === "form" && <FileText className="w-3 h-3 flex-shrink-0" />}
                  <span className="flex-1 truncate">{el.content || el.src || el.type}</span>
                  <div className="flex gap-0.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                    <button onClick={() => moveLayer(el.id, "up")} className="p-0.5 hover:text-primary" title="Move up"><ChevronUp className="w-3 h-3" /></button>
                    <button onClick={() => moveLayer(el.id, "down")} className="p-0.5 hover:text-primary" title="Move down"><ChevronDown className="w-3 h-3" /></button>
                    <button onClick={() => moveLayer(el.id, "front")} className="p-0.5 hover:text-primary" title="Bring to front"><ChevronsUp className="w-3 h-3" /></button>
                    <button onClick={() => moveLayer(el.id, "back")} className="p-0.5 hover:text-primary" title="Send to back"><ChevronsDown className="w-3 h-3" /></button>
                    <button onClick={() => deleteEl(el.id)} className="p-0.5 hover:text-destructive"><Trash2 className="w-3 h-3" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Element properties */}
        <div className="flex-1 p-4 space-y-3 overflow-y-auto">
          {selectedEl ? (
            <>
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Properties</label>
                <button onClick={() => deleteEl(selectedEl.id)} className="text-destructive hover:opacity-70"><Trash2 className="w-4 h-4" /></button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {[["X", "x"], ["Y", "y"], ["Width", "w"], ["Height", "h"]].map(([label, key]) => (
                  <div key={key}>
                    <label className="text-xs text-muted-foreground block mb-1">{label}</label>
                    <input type="number" value={Math.round(selectedEl[key])} onChange={e => updateEl(selectedEl.id, { [key]: +e.target.value })} className="w-full px-2 py-1 bg-background border border-border rounded text-xs focus:outline-none" />
                  </div>
                ))}
              </div>

              {/* Text + Button properties */}
              {(selectedEl.type === "text" || selectedEl.type === "button") && (
                <>
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">{selectedEl.type === "button" ? "Button Label" : "Content"}</label>
                    {selectedEl.type === "text" ? (
                      <textarea value={selectedEl.content || ""} onChange={e => updateEl(selectedEl.id, { content: e.target.value })} rows={2} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm focus:outline-none resize-none" />
                    ) : (
                      <input value={selectedEl.content || ""} onChange={e => updateEl(selectedEl.id, { content: e.target.value })} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-sm focus:outline-none" />
                    )}
                  </div>

                  {/* Button action: URL or navigate to deck */}
                  {selectedEl.type === "button" && (
                    <div className="space-y-2">
                      <label className="text-xs text-muted-foreground block mb-1">Button Action</label>
                      <div className="flex gap-1">
                        {[["url", "Open URL"], ["deck", "Go to Deck"], ["end", "End Deck"]].map(([val, label]) => (
                          <button key={val} onClick={() => updateEl(selectedEl.id, { action: val })}
                            className={`flex-1 py-1 rounded text-xs border ${selectedEl.action === val ? "bg-primary text-white border-primary" : "border-border"}`}>{label}</button>
                        ))}
                      </div>
                      {selectedEl.action === "url" && (
                        <div>
                          <label className="text-xs text-muted-foreground block mb-1 flex items-center gap-1"><ExternalLink className="w-3 h-3" />Link URL</label>
                          <input value={selectedEl.href || ""} onChange={e => updateEl(selectedEl.id, { href: e.target.value })} placeholder="https://example.com" className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" />
                        </div>
                      )}
                      {selectedEl.action === "deck" && (
                        <div>
                          <label className="text-xs text-muted-foreground block mb-1 flex items-center gap-1"><Layout className="w-3 h-3" />Navigate to Deck</label>
                          <select value={selectedEl.targetDeckId || ""} onChange={e => updateEl(selectedEl.id, { targetDeckId: e.target.value })} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none">
                            <option value="">Select a deck...</option>
                            {decks.filter(d => d.id !== slide.deck_id).map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                          </select>
                          <p className="text-xs text-muted-foreground mt-1">Viewer will switch to this deck's slides instantly.</p>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Font Family</label>
                    <select value={selectedEl.fontFamily || "Inter"} onChange={e => updateEl(selectedEl.id, { fontFamily: e.target.value })} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" style={{ fontFamily: selectedEl.fontFamily || "Inter" }}>
                      {FONTS.map(f => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Font Size</label>
                    <input type="range" min={8} max={80} value={selectedEl.fontSize || (selectedEl.type === "button" ? 14 : 24)} onChange={e => updateEl(selectedEl.id, { fontSize: +e.target.value })} className="w-full" />
                    <span className="text-xs text-muted-foreground">{selectedEl.fontSize || (selectedEl.type === "button" ? 14 : 24)}px</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1">
                      <label className="text-xs text-muted-foreground block mb-1">{selectedEl.type === "button" ? "Text Color" : "Color"}</label>
                      <input type="color" value={selectedEl.type === "button" ? (selectedEl.textColor || THEME_PRIMARY) : (selectedEl.color || "#000000")} onChange={e => updateEl(selectedEl.id, selectedEl.type === "button" ? { textColor: e.target.value } : { color: e.target.value })} className="w-full h-8 rounded border border-border cursor-pointer" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Bold</label>
                      <button onClick={() => updateEl(selectedEl.id, { bold: !selectedEl.bold })} className={`p-1.5 rounded border text-xs ${selectedEl.bold ? "bg-primary text-white border-primary" : "border-border"}`}><Bold className="w-3 h-3" /></button>
                    </div>
                  </div>

                  {selectedEl.type === "text" && (
                    <div className="flex gap-1">
                      {["left", "center", "right"].map(a => (
                        <button key={a} onClick={() => updateEl(selectedEl.id, { align: a })} className={`flex-1 p-1.5 rounded border text-xs ${selectedEl.align === a ? "bg-primary text-white border-primary" : "border-border"}`}>{a[0].toUpperCase()}</button>
                      ))}
                    </div>
                  )}

                  {selectedEl.type === "button" && (
                    <div>
                      <label className="text-xs text-muted-foreground block mb-1">Background Color</label>
                      <input type="color" value={selectedEl.bgColor || "#ffffff"} onChange={e => updateEl(selectedEl.id, { bgColor: e.target.value })} className="w-full h-8 rounded border border-border cursor-pointer" />
                    </div>
                  )}
                </>
              )}

              {/* Image properties */}
              {selectedEl.type === "image" && (
                <div className="space-y-2">
                  <label className="text-xs text-muted-foreground block mb-1">Image</label>
                  <div className="flex gap-1.5">
                    <label className="flex-1 flex items-center justify-center gap-1 px-2 py-2 border-2 border-dashed border-border rounded-lg cursor-pointer hover:bg-muted text-xs text-muted-foreground">
                      {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                      Upload
                      <input type="file" accept="image/*" className="hidden" onChange={e => uploadImage(e, selectedEl.id)} />
                    </label>
                    <button onClick={() => setShowMediaPicker("image")} className="flex items-center justify-center gap-1 px-2 py-2 border-2 border-border rounded-lg cursor-pointer hover:bg-muted text-xs text-muted-foreground">
                      <Library className="w-3.5 h-3.5" /> Library
                    </button>
                  </div>
                  <input value={selectedEl.src || ""} onChange={e => updateEl(selectedEl.id, { src: e.target.value })} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" placeholder="or paste URL..." />
                  <button onClick={() => fillSlideBtn(selectedEl.id)} className={`w-full py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${selectedEl.fillSlide ? "bg-primary text-white hover:bg-primary/90" : "border-2 border-border hover:bg-muted"}`}>
                    <Layout className="w-3.5 h-3.5" /> {selectedEl.fillSlide ? "Filled Entire Slide ✓" : "Fill Entire Slide"}
                  </button>
                  {selectedEl.src && <button onClick={() => setFullscreenImage(selectedEl.src)} className="flex items-center gap-1.5 text-xs text-primary hover:underline"><Maximize2 className="w-3 h-3" /> View fullscreen</button>}
                </div>
              )}

              {/* Video properties */}
              {selectedEl.type === "video" && (
                <div className="space-y-2">
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Video Type</label>
                    <div className="flex gap-1">
                      {[["url", "File/URL"], ["youtube", "YouTube"], ["vimeo", "Vimeo"]].map(([val, label]) => (
                        <button key={val} onClick={() => updateEl(selectedEl.id, { videoType: val, src: "" })} className={`flex-1 py-1 rounded text-xs border ${selectedEl.videoType === val ? "bg-primary text-white border-primary" : "border-border"}`}>{label}</button>
                      ))}
                    </div>
                  </div>
                  {selectedEl.videoType === "url" && (
                    <div className="flex gap-1.5">
                      <label className="flex-1 flex items-center justify-center gap-1 px-2 py-2 border-2 border-dashed border-border rounded-lg cursor-pointer hover:bg-muted text-xs text-muted-foreground">
                        {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                        Upload
                        <input type="file" accept="video/*" className="hidden" onChange={e => uploadVideo(e, selectedEl.id)} />
                      </label>
                      <button onClick={() => setShowMediaPicker("video")} className="flex items-center justify-center gap-1 px-2 py-2 border-2 border-border rounded-lg cursor-pointer hover:bg-muted text-xs text-muted-foreground">
                        <Library className="w-3.5 h-3.5" /> Library
                      </button>
                    </div>
                  )}
                  <input value={selectedEl.src || ""} onChange={e => updateEl(selectedEl.id, { src: e.target.value })} placeholder={selectedEl.videoType === "youtube" ? "https://youtube.com/watch?v=..." : selectedEl.videoType === "vimeo" ? "https://vimeo.com/..." : "Paste video URL..."} className="w-full px-2 py-1.5 bg-background border border-border rounded-lg text-xs focus:outline-none" />
                  <button onClick={() => fillSlideBtn(selectedEl.id)} className={`w-full py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 transition-all ${selectedEl.fillSlide ? "bg-primary text-white hover:bg-primary/90" : "border-2 border-border hover:bg-muted"}`}>
                    <Layout className="w-3.5 h-3.5" /> {selectedEl.fillSlide ? "Filled Entire Slide ✓" : "Fill Entire Slide"}
                  </button>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={!!selectedEl.advanceOnComplete} onChange={e => updateEl(selectedEl.id, { advanceOnComplete: e.target.checked })} className="rounded" />
                    <span className="text-xs text-muted-foreground flex items-center gap-1"><SkipForward className="w-3 h-3" /> Advance slide when video ends</span>
                  </label>
                </div>
              )}

              {/* Shape properties */}
              {selectedEl.type === "shape" && (
                <div className="space-y-2">
                  <div>
                    <label className="text-xs text-muted-foreground block mb-1">Shape</label>
                    <div className="flex gap-1">
                      {[["rectangle", Square, "Rect"], ["circle", Circle, "Circle"], ["triangle", Triangle, "Tri"]].map(([val, Ic, label]) => (
                        <button key={val} onClick={() => updateEl(selectedEl.id, { shape: val })} className={`flex-1 py-1.5 rounded text-xs border flex items-center justify-center gap-1 ${selectedEl.shape === val ? "bg-primary text-white border-primary" : "border-border"}`}><Ic className="w-3 h-3" /> {label}</button>
                      ))}
                    </div>
                  </div>
                  <div><label className="text-xs text-muted-foreground block mb-1">Fill Color</label><input type="color" value={selectedEl.fillColor || THEME_PRIMARY} onChange={e => updateEl(selectedEl.id, { fillColor: e.target.value })} className="w-full h-8 rounded border border-border cursor-pointer" /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className="text-xs text-muted-foreground block mb-1">Border Color</label><input type="color" value={selectedEl.borderColor || "#000000"} onChange={e => updateEl(selectedEl.id, { borderColor: e.target.value })} className="w-full h-8 rounded border border-border cursor-pointer" /></div>
                    <div><label className="text-xs text-muted-foreground block mb-1">Border Width</label><input type="number" min="0" max="20" value={selectedEl.borderWidth || 0} onChange={e => updateEl(selectedEl.id, { borderWidth: +e.target.value })} className="w-full px-2 py-1 bg-background border border-border rounded text-xs focus:outline-none" /></div>
                  </div>
                  {selectedEl.shape === "rectangle" && <div><label className="text-xs text-muted-foreground block mb-1">Corner Radius: {selectedEl.borderRadius || 0}px</label><input type="range" min="0" max="100" value={selectedEl.borderRadius || 0} onChange={e => updateEl(selectedEl.id, { borderRadius: +e.target.value })} className="w-full" /></div>}
                  <div><label className="text-xs text-muted-foreground block mb-1">Opacity: {Math.round((selectedEl.opacity ?? 1) * 100)}%</label><input type="range" min="0" max="100" value={Math.round((selectedEl.opacity ?? 1) * 100)} onChange={e => updateEl(selectedEl.id, { opacity: +e.target.value / 100 })} className="w-full" /></div>
                </div>
              )}

              {/* Form properties */}
              {selectedEl.type === "form" && <FormEditor selectedEl={selectedEl} updateEl={updateEl} decks={decks} currentDeckId={slide.deck_id} />}
            </>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              <Type className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="text-xs">Select an element to edit its properties</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Form editor with question types + routing
function FormEditor({ selectedEl, updateEl, decks = [], currentDeckId }) {
  const addQuestion = () => {
    const qs = [...(selectedEl.questions || []), { id: Date.now().toString(), label: "New Question", type: "text", options: [], routing: { mode: "capture" } }];
    updateEl(selectedEl.id, { questions: qs });
  };
  const updateQuestion = (i, data) => {
    const qs = [...selectedEl.questions]; qs[i] = { ...qs[i], ...data };
    updateEl(selectedEl.id, { questions: qs });
  };
  const removeQuestion = (i) => { updateEl(selectedEl.id, { questions: selectedEl.questions.filter((_, j) => j !== i) }); };

  const QUESTION_TYPES = [
    { value: "text", label: "Text Input" },
    { value: "yesno", label: "Yes / No" },
    { value: "either_or", label: "Either / Or (Custom)" },
    { value: "single", label: "Single Choice" },
  ];

  const ROUTING_MODES = [
    { value: "capture", label: "Capture Data Only" },
    { value: "route", label: "Route Based on Answer" },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-2">
        <label className="text-xs text-muted-foreground font-medium">Questions</label>
        <button onClick={addQuestion} className="text-xs text-primary hover:underline">+ Add</button>
      </div>
      <div className="space-y-2">
        {(selectedEl.questions || []).map((q, i) => (
          <div key={q.id} className="bg-background border border-border rounded-lg p-2 space-y-1.5">
            <input value={q.label} onChange={e => updateQuestion(i, { label: e.target.value })} className="w-full text-xs bg-transparent focus:outline-none border-b border-border pb-1" placeholder="Question text..." />
            <select value={q.type} onChange={e => updateQuestion(i, { type: e.target.value, routing: { mode: "capture" } })} className="w-full text-xs bg-muted rounded px-1 py-1 border border-border">
              {QUESTION_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>

            {/* Either/Or: custom answer options */}
            {(q.type === "either_or" || q.type === "single") && (
              <div className="space-y-1">
                {(q.options || []).map((opt, oi) => (
                  <div key={oi} className="flex gap-1">
                    <input value={opt.label} onChange={e => { const opts = [...q.options]; opts[oi] = { ...opts[oi], label: e.target.value }; updateQuestion(i, { options: opts }); }} placeholder={`Answer ${oi + 1}`} className="flex-1 text-xs px-2 py-1 bg-muted rounded border border-border focus:outline-none" />
                    <button onClick={() => updateQuestion(i, { options: q.options.filter((_, j) => j !== oi) })} className="text-destructive hover:opacity-70 p-1"><Trash2 className="w-3 h-3" /></button>
                  </div>
                ))}
                <button onClick={() => updateQuestion(i, { options: [...(q.options || []), { label: "Option" }] })} className="text-xs text-primary hover:underline">+ Add answer</button>
              </div>
            )}

            {/* Routing mode toggle */}
            {q.type !== "text" && (q.type === "yesno" || q.type === "either_or" || q.type === "single") && (
              <div className="space-y-1 bg-muted/50 p-1.5 rounded">
                <div className="flex gap-1">
                  {ROUTING_MODES.map(m => (
                    <button key={m.value} onClick={() => updateQuestion(i, { routing: { ...q.routing, mode: m.value } })}
                      className={`flex-1 py-1 rounded text-xs border ${q.routing?.mode === m.value ? "bg-primary text-white border-primary" : "border-border"}`}>{m.label}</button>
                  ))}
                </div>

                {/* Routing config per answer */}
                {q.routing?.mode === "route" && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground flex items-center gap-1"><Zap className="w-3 h-3" /> Route per answer</p>
                    {(q.type === "yesno" ? [{ label: "Yes" }, { label: "No" }] : q.options || []).map((opt, oi) => (
                      <div key={oi} className="space-y-0.5">
                        <p className="text-xs text-muted-foreground font-medium">"{opt.label}"</p>
                        <select value={opt.action || "next"} onChange={e => {
                          const opts = q.type === "yesno" ? [{ label: "Yes" }, { label: "No" }] : [...q.options];
                          const target = opts[oi] || opt;
                          target.action = e.target.value;
                          if (e.target.value !== "deck") target.targetDeckId = undefined;
                          updateQuestion(i, q.type === "yesno" ? { routing: { ...q.routing, yesno_options: opts } } : { options: opts });
                        }} className="w-full text-xs bg-background rounded px-1 py-0.5 border border-border">
                          <option value="next">→ Next slide</option>
                          <option value="end">→ End deck</option>
                          <option value="deck">→ Go to another deck</option>
                        </select>
                        {opt.action === "deck" && (
                          <select value={opt.targetDeckId || ""} onChange={e => {
                            const opts = q.type === "yesno" ? [{ label: "Yes" }, { label: "No" }] : [...q.options];
                            const target = opts[oi] || opt;
                            target.targetDeckId = e.target.value;
                            updateQuestion(i, q.type === "yesno" ? { routing: { ...q.routing, yesno_options: opts } } : { options: opts });
                          }} className="w-full text-xs bg-background rounded px-1 py-0.5 border border-border">
                            <option value="">Select deck...</option>
                            {decks.filter(d => d.id !== currentDeckId).map(d => <option key={d.id} value={d.id}>{d.title}</option>)}
                          </select>
                        )}
                      </div>
                    ))}
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={!!q.routing?.notify_sender} onChange={e => updateQuestion(i, { routing: { ...q.routing, notify_sender: e.target.checked } })} className="rounded" />
                      <span className="text-xs text-muted-foreground">Notify sender by email</span>
                    </label>
                  </div>
                )}
              </div>
            )}

            <button onClick={() => removeQuestion(i)} className="text-xs text-destructive hover:underline">Remove question</button>
          </div>
        ))}
        {(selectedEl.questions || []).length === 0 && <p className="text-xs text-muted-foreground">Add questions to capture lead data.</p>}
      </div>
    </div>
  );
}