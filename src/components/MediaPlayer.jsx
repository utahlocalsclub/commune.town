import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import {
  X, ZoomIn, ZoomOut, ChevronLeft, ChevronRight, Share2, Download,
  Save, Tag as TagIcon, MessageSquare, Send, Loader2, Maximize2, FileText,
  Play, Pause, Trash2, Pencil
} from "lucide-react";

const isImageUrl = (f) => (f?.type || "").startsWith("image") || /\.(jpg|jpeg|png|gif|webp|svg)([?#]|$)/i.test(f?.url || "");
const isVideoUrl = (f) => (f?.type || "").startsWith("video") || /\.(mp4|webm|ogg|mov)([?#]|$)/i.test(f?.url || "");

const fmtBytes = (b) => {
  if (b == null || isNaN(b)) return "—";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
};

const qualityFromHeight = (h) => {
  if (!h) return "—";
  if (h >= 2160) return "4K";
  if (h >= 1440) return "2K / QHD";
  if (h >= 1080) return "Full HD";
  if (h >= 720) return "HD";
  return "SD";
};

const fmtFullTs = (ts) => new Date(ts).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

export default function MediaPlayer({ files, initialIndex = 0, onClose, onUpdateFile, onDeleteFile, contextLabel }) {
  const [index, setIndex] = useState(initialIndex);
  const [zoom, setZoom] = useState(1);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [editingTags, setEditingTags] = useState(false);
  const [user, setUser] = useState(null);
  const [nameDraft, setNameDraft] = useState(files[initialIndex]?.name || "");
  const [slideshow, setSlideshow] = useState(false);
  const [meta, setMeta] = useState(null);
  const containerRef = useRef(null);
  const saveTimerRef = useRef(null);

  const file = files[index];

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  useEffect(() => {
    setZoom(1);
    setNameDraft(files[index]?.name || "");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, [index]);
  useEffect(() => () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); }, []);

  // Load dimensions + file size for the current media (cached per URL)
  useEffect(() => {
    const url = file?.url;
    if (!url) return;
    setMeta(m => (m?.url === url ? m : null));
    let active = true;
    if (isImageUrl(file)) {
      const img = new Image();
      img.onload = () => {
        if (!active) return;
        setMeta(m => (m?.url === url ? { ...m, width: img.naturalWidth, height: img.naturalHeight } : { url, width: img.naturalWidth, height: img.naturalHeight }));
      };
      img.src = url;
    } else if (isVideoUrl(file)) {
      const v = document.createElement("video");
      v.preload = "metadata";
      v.onloadedmetadata = () => {
        if (!active) return;
        setMeta(m => (m?.url === url ? { ...m, width: v.videoWidth, height: v.videoHeight } : { url, width: v.videoWidth, height: v.videoHeight }));
      };
      v.src = url;
    }
    fetch(url, { method: "HEAD" }).then(r => {
      if (!active) return;
      const len = Number(r.headers.get("content-length"));
      if (len) setMeta(m => (m?.url === url ? { ...m, size: len } : { url, size: len }));
    }).catch(() => {});
    return () => { active = false; };
  }, [file?.url]);

  // Slideshow — auto-advance every 4s; a video slide advances when it ends instead
  useEffect(() => {
    if (!slideshow || files.length < 2 || isVideoUrl(file)) return;
    const t = setTimeout(() => setIndex(i => (i + 1) % files.length), 4000);
    return () => clearTimeout(t);
  }, [slideshow, index, file?.url, files.length]);

  if (!file) return null;

  const isImage = isImageUrl(file);
  const isVideo = isVideoUrl(file);

  const advance = () => setIndex(i => (i + 1) % files.length);

  const handleDownload = () => {
    const a = document.createElement("a");
    a.href = file.url;
    a.download = file.name || "download";
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleShare = async () => {
    const shareData = { title: file.name || "Media", text: contextLabel || "Check this out", url: file.url };
    if (navigator.share) {
      try { await navigator.share(shareData); } catch {}
    } else {
      navigator.clipboard.writeText(file.url);
      alert("Link copied to clipboard!");
    }
  };

  const handleSaveToHub = async () => {
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file: file.url });
      alert("Saved to Media Hub!");
    } catch (e) {
      alert("Failed to save: " + e.message);
    }
  };

  // Commit the name: on blur OR shortly after typing stops (so closing the
  // player right after an edit can never lose it).
  const commitName = (val) => {
    const clean = (val ?? nameDraft).trim();
    if (!file || clean === (file.name || "") || !onUpdateFile) return;
    onUpdateFile(index, { ...file, name: clean });
  };

  const onNameChange = (v) => {
    setNameDraft(v);
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => commitName(v), 900);
  };

  const handleDelete = () => {
    if (!file || !onDeleteFile) return;
    if (!confirm(`Delete "${file.name || "this file"}"? This can't be undone.`)) return;
    onDeleteFile(index);
    setSlideshow(false);
    setIndex(i => Math.max(0, Math.min(i, files.length - 2)));
  };

  const addComment = async () => {
    if (!comment.trim()) return;
    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      const newComment = { text: comment.trim(), author: user?.full_name || "Anonymous", author_id: user?.id, timestamp: now };
      const updatedFile = { ...file, comments: [...(file.comments || []), newComment] };
      if (onUpdateFile) {
        await onUpdateFile(index, updatedFile);
      }
      setComment("");
    } finally { setSubmitting(false); }
  };

  const addTag = () => {
    const clean = tagInput.trim().replace(/^#/, "");
    if (!clean) return;
    const tags = [...new Set([...(file.tags || []), clean])];
    const updatedFile = { ...file, tags };
    if (onUpdateFile) onUpdateFile(index, updatedFile);
    setTagInput("");
  };

  const removeTag = (tag) => {
    const tags = (file.tags || []).filter(t => t !== tag);
    const updatedFile = { ...file, tags };
    if (onUpdateFile) onUpdateFile(index, updatedFile);
  };

  const fmtTs = (ts) => new Date(ts).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  const zoomPercent = Math.round(zoom * 100);
  const dims = meta?.width && meta?.height ? `${meta.width} × ${meta.height}px` : "—";

  return (
    <div className="fixed inset-0 z-[100] flex" style={{ background: "#0d1117" }}>
      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top-left zoom controls */}
        <div className="absolute top-4 left-4 z-10 flex items-center gap-1 bg-[#161b22] rounded-full px-2 py-1 border border-white/10">
          <button onClick={() => setZoom(z => Math.max(0.25, z - 0.25))} className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-white"><ZoomOut className="w-4 h-4" /></button>
          <span className="text-xs text-gray-400 min-w-[60px] text-center">{zoomPercent}%</span>
          <button onClick={() => setZoom(z => Math.min(4, z + 0.25))} className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-white"><ZoomIn className="w-4 h-4" /></button>
          <button onClick={() => setZoom(1)} className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-gray-400" title="Actual size"><Maximize2 className="w-3.5 h-3.5" /></button>
        </div>

        {/* Media display */}
        <div className="flex-1 flex items-center justify-center overflow-auto p-8 relative" ref={containerRef}>
          {isImage ? (
            <img src={file.url} alt={file.name} style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }} className="max-w-full max-h-full object-contain transition-transform" />
          ) : isVideo ? (
            <video src={file.url} controls autoPlay={slideshow} style={{ transform: `scale(${zoom})`, transformOrigin: 'center' }} className="max-w-full max-h-full" onEnded={() => { if (slideshow && files.length > 1) advance(); }} />
          ) : (
            <div className="flex flex-col items-center gap-3 text-white">
              <div className="w-20 h-20 rounded-xl bg-[#21262d] flex items-center justify-center"><FileText className="w-10 h-10 text-gray-400" /></div>
              <p className="text-sm font-medium">{file.name || "Untitled file"}</p>
              <a href={file.url} target="_blank" rel="noreferrer" className="px-4 py-2 bg-[#238636] rounded-lg text-xs font-medium hover:bg-[#2ea043]">Open File</a>
            </div>
          )}

          {/* Navigation arrows */}
          {files.length > 1 && (
            <>
              <button onClick={() => setIndex(i => (i - 1 + files.length) % files.length)} className="absolute left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#161b22]/80 hover:bg-[#21262d] flex items-center justify-center text-white border border-white/10"><ChevronLeft className="w-5 h-5" /></button>
              <button onClick={advance} className="absolute right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-[#161b22]/80 hover:bg-[#21262d] flex items-center justify-center text-white border border-white/10"><ChevronRight className="w-5 h-5" /></button>
            </>
          )}
        </div>

        {/* Thumbnails */}
        {files.length > 1 && (
          <div className="flex justify-center gap-2 p-3 bg-[#0d1117] border-t border-white/5 overflow-x-auto">
            {files.map((f, i) => (
              <button key={i} onClick={() => setIndex(i)} className={`flex-shrink-0 w-16 h-16 rounded-lg overflow-hidden border-2 transition-all ${i === index ? "border-[#58a6ff]" : "border-transparent opacity-60 hover:opacity-100"}`}>
                {isImageUrl(f) ? (
                  <img src={f.url} alt={f.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-[#21262d] flex items-center justify-center text-gray-400 text-[10px] p-1 text-center">{f.name?.slice(0, 8) || "File"}</div>
                )}
              </button>
            ))}
          </div>
        )}

        {/* Paginator + slideshow toggle */}
        {files.length > 1 && (
          <div className="flex items-center justify-center gap-3 py-2 text-xs text-gray-500">
            <span>{index + 1} / {files.length}</span>
            <button onClick={() => setSlideshow(s => !s)} className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium transition-colors ${slideshow ? "bg-[#238636] text-white" : "bg-[#21262d] text-gray-300 hover:bg-[#30363d]"}`} title="Slideshow — cycle through all the media one by one">
              {slideshow ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />} {slideshow ? "Pause" : "Slideshow"}
            </button>
          </div>
        )}
      </div>

      {/* Right sidebar */}
      <div className="w-80 flex-shrink-0 bg-[#161b22] border-l border-white/10 flex flex-col overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <h3 className="text-sm font-semibold text-white flex items-center gap-2"><MessageSquare className="w-4 h-4" /> Comments</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Comments */}
          <div className="space-y-2">
            {(file.comments || []).length === 0 ? (
              <p className="text-xs text-gray-500 italic">Comments are not available for this media.</p>
            ) : (
              [...(file.comments || [])].reverse().map((c, i) => (
                <div key={i} className="bg-[#21262d] rounded-lg p-2.5">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-medium text-white">{c.author}</span>
                    <span className="text-[10px] text-gray-500">{fmtTs(c.timestamp)}</span>
                  </div>
                  <p className="text-xs text-gray-300">{c.text}</p>
                </div>
              ))
            )}
          </div>

          {/* Add comment */}
          <div className="space-y-2 pt-2 border-t border-white/10">
            <textarea value={comment} onChange={e => setComment(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && e.ctrlKey) addComment(); }} placeholder="Write a comment..." rows={2} className="w-full px-3 py-2 bg-[#0d1117] border border-white/10 rounded-lg text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#58a6ff] resize-none" />
            <button onClick={addComment} disabled={submitting || !comment.trim()} className="w-full px-3 py-1.5 bg-[#238636] text-white rounded-lg text-xs font-medium hover:bg-[#2ea043] disabled:opacity-50 flex items-center justify-center gap-1">
              {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />} Comment
            </button>
          </div>

          {/* File details — editable name + size, dimensions, quality, uploader */}
          <div className="pt-4 border-t border-white/10 space-y-2">
            <div>
              <label className="text-[10px] font-semibold text-gray-400 uppercase flex items-center justify-between">
                Name <Pencil className="w-3 h-3 text-gray-500" />
              </label>
              <input
                value={nameDraft}
                onChange={e => onNameChange(e.target.value)}
                onBlur={() => commitName()}
                onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.target.blur(); } }}
                className="w-full mt-1 px-2 py-1.5 bg-[#0d1117] border border-white/10 rounded-lg text-xs text-white focus:outline-none focus:border-[#58a6ff]"
                title="Edit this file's name"
              />
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="bg-[#21262d] rounded-lg px-2 py-1.5"><p className="text-gray-500 text-[9px] uppercase">Dimensions</p><p className="text-white">{dims}</p></div>
              <div className="bg-[#21262d] rounded-lg px-2 py-1.5"><p className="text-gray-500 text-[9px] uppercase">Quality</p><p className="text-white">{qualityFromHeight(meta?.height)}</p></div>
              <div className="bg-[#21262d] rounded-lg px-2 py-1.5"><p className="text-gray-500 text-[9px] uppercase">File Size</p><p className="text-white">{fmtBytes(meta?.size)}</p></div>
              <div className="bg-[#21262d] rounded-lg px-2 py-1.5"><p className="text-gray-500 text-[9px] uppercase">Type</p><p className="text-white truncate" title={file.type || ""}>{(file.type || "Unknown").split("/").pop()}</p></div>
            </div>
            <div className="bg-[#21262d] rounded-lg px-2 py-1.5 text-[11px]">
              <p className="text-gray-500 text-[9px] uppercase">Uploaded By</p>
              <p className="text-white truncate">{file.uploaded_by || "—"}</p>
            </div>
            {file.uploaded_at && (
              <div className="bg-[#21262d] rounded-lg px-2 py-1.5 text-[11px]">
                <p className="text-gray-500 text-[9px] uppercase">Uploaded</p>
                <p className="text-white">{fmtFullTs(file.uploaded_at)}</p>
              </div>
            )}
          </div>

          {/* Tags */}
          <div className="pt-3 border-t border-white/10">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-gray-400 uppercase">Tags</span>
              <button onClick={() => setEditingTags(!editingTags)} className="p-1 text-gray-400 hover:text-white"><TagIcon className="w-3.5 h-3.5" /></button>
            </div>
            <div className="flex flex-wrap gap-1 mb-2">
              {(file.tags || []).length === 0 ? (
                <span className="text-xs text-gray-500">No tags yet</span>
              ) : (
                (file.tags || []).map(t => (
                  <span key={t} className="text-xs px-2 py-0.5 bg-[#21262d] text-gray-300 rounded-full flex items-center gap-1">#{t}{editingTags && <button onClick={() => removeTag(t)} className="hover:text-red-400">×</button>}</span>
                ))
              )}
            </div>
            {editingTags && (
              <div className="flex gap-1">
                <input value={tagInput} onChange={e => setTagInput(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} placeholder="Add tag..." className="flex-1 px-2 py-1 bg-[#0d1117] border border-white/10 rounded text-xs text-white placeholder-gray-500 focus:outline-none focus:border-[#58a6ff]" />
                <button onClick={addTag} className="px-2 py-1 bg-[#21262d] text-gray-300 rounded text-xs hover:bg-[#30363d]">Add</button>
              </div>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="p-4 border-t border-white/10 space-y-2">
          <button onClick={handleShare} className="w-full px-3 py-2 bg-[#21262d] text-white rounded-lg text-sm font-medium hover:bg-[#30363d] flex items-center justify-center gap-2"><Share2 className="w-4 h-4" /> Share</button>
          <button onClick={handleDownload} className="w-full px-3 py-2 bg-[#21262d] text-white rounded-lg text-sm font-medium hover:bg-[#30363d] flex items-center justify-center gap-2"><Download className="w-4 h-4" /> Download</button>
          <button onClick={handleSaveToHub} className="w-full px-3 py-2 bg-[#a855f7] text-white rounded-lg text-sm font-bold hover:bg-[#9333ea] flex items-center justify-center gap-2"><Save className="w-4 h-4" /> Save to My Media Hub</button>
          {onDeleteFile && (
            <button onClick={handleDelete} className="w-full px-3 py-2 bg-red-600/90 text-white rounded-lg text-sm font-medium hover:bg-red-700 flex items-center justify-center gap-2"><Trash2 className="w-4 h-4" /> Delete</button>
          )}
        </div>
      </div>
    </div>
  );
}