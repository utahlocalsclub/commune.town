import { useState, useEffect, useRef } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { useAuth } from "@/lib/AuthContext";
import {
  Image as ImageIcon, FileText, Loader2, Search, Download, Upload, Film, Music, File,
  Eye, X, FileVideo, FileAudio, FileSpreadsheet, FileType,
} from "lucide-react";
import { cn } from "@/lib/utils";

const TYPE_TABS = [
  { id: "all", label: "All" },
  { id: "image", label: "Images" },
  { id: "video", label: "Videos" },
  { id: "document", label: "Documents" },
  { id: "audio", label: "Audio" },
  { id: "other", label: "Other" },
];

function detectType(nameOrUrl, fallback) {
  const ext = (nameOrUrl || "").split("?")[0].split(".").pop().toLowerCase();
  if (["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "ico"].includes(ext)) return "image";
  if (["mp4", "webm", "mov", "m4v", "avi", "mkv"].includes(ext)) return "video";
  if (["mp3", "wav", "ogg", "m4a", "aac", "flac"].includes(ext)) return "audio";
  if (["pdf", "doc", "docx", "ppt", "pptx", "xls", "xlsx", "txt", "rtf", "csv", "pages", "key"].includes(ext)) return "document";
  if (fallback && ["image", "video", "audio", "document", "other"].includes(fallback)) return fallback;
  return "other";
}

const FILE_ICON = {
  document: FileText,
  video: Film,
  audio: Music,
  other: File,
};
const FILE_COLOR = {
  document: "text-red-500 bg-red-50",
  video: "text-purple-500 bg-purple-50",
  audio: "text-pink-500 bg-pink-50",
  other: "text-gray-500 bg-gray-100",
};

export default function MediaLibrary() {
  const ws = useWorkspaceEntities();
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);
  const fileRef = useRef(null);

  const load = async () => {
    try {
      let all = [];
      // Contacts
      let batch = await ws.list("Contact", "-updated_date", 500);
      let allContacts = batch || [];
      while (batch && batch.length === 500) {
        batch = await ws.list("Contact", "-updated_date", 500, allContacts.length);
        allContacts = allContacts.concat(batch || []);
      }
      allContacts.forEach(c => {
        if (c.photo_url) all.push({ url: c.photo_url, name: `${c.name} — Photo`, type: "image", source: c.name });
        if (c.business_logo_url) all.push({ url: c.business_logo_url, name: `${c.company || c.name} — Logo`, type: "image", source: c.name });
        if (c.cover_photo_url) all.push({ url: c.cover_photo_url, name: `${c.company || c.name} — Cover`, type: "image", source: c.name });
        (c.gallery_photos || []).forEach((url, i) => all.push({ url, name: `${c.name} — Gallery ${i + 1}`, type: "image", source: c.name }));
        (c.media_files || []).forEach(f => all.push({ url: f.url, name: f.name || `${c.name} — File`, type: detectType(f.name || f.url, f.type), source: c.name, uploadedAt: f.uploaded_at }));
      });

      // Agents
      try {
        const agents = await base44.entities.CustomAgent.list("-updated_date", 100);
        (agents || []).forEach(a => {
          if (a.headshot_url) all.push({ url: a.headshot_url, name: `${a.name} — Headshot`, type: "image", source: `${a.name} (agent)` });
          (a.training_file_urls || []).forEach(url => all.push({ url, name: `${a.name} — Training File`, type: detectType(url, "document"), source: `${a.name} (agent)` }));
          (a.shared_file_urls || []).forEach(url => all.push({ url, name: `${a.name} — Shared File`, type: detectType(url, "document"), source: `${a.name} (agent)` }));
        });
      } catch (e) { /* ignore */ }

      // Library uploads (MediaItem)
      try {
        const uploads = await base44.entities.MediaItem.list("-created_date", 500);
        (uploads || []).forEach(m => all.push({ url: m.url, name: m.name, type: m.type || detectType(m.name, "other"), source: "Media & Files", uploadedAt: m.created_date, size: m.size, id: m.id }));
      } catch (e) { /* MediaItem may be empty */ }

      // Dedupe by url
      const seen = new Set();
      const unique = all.filter(m => { if (!m.url || seen.has(m.url)) return false; seen.add(m.url); return true; });
      setItems(unique);
    } catch (err) {
      console.error("Error loading media library:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [ws.isTeamMode]);

  const onUpload = async (e) => {
    const files = [...(e.target.files || [])];
    e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    try {
      for (const f of files) {
        const { file_url } = await base44.integrations.Core.UploadFile({ file: f });
        const type = detectType(`${f.name} ${file_url}`, "other");
        await base44.entities.MediaItem.create({ name: f.name, url: file_url, type, size: f.size, source: "Media & Files", uploaded_by: user?.full_name });
      }
      await load();
    } catch (err) {
      alert("Upload failed: " + (err.message || "Unknown error"));
    } finally {
      setUploading(false);
    }
  };

  const filtered = items.filter(m => {
    if (tab !== "all" && m.type !== tab) return false;
    if (search && !(m.name || "").toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });
  const counts = TYPE_TABS.reduce((acc, t) => { acc[t.id] = t.id === "all" ? items.length : items.filter(m => m.type === t.id).length; return acc; }, {});

  const images = filtered.filter(m => m.type === "image");
  const videos = filtered.filter(m => m.type === "video");
  const others = filtered.filter(m => m.type !== "image" && m.type !== "video");

  return (
    <div className="min-h-screen bg-gradient-to-br from-background to-muted/20 p-4 md:p-6">
      <div className="max-w-6xl mx-auto space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-3xl font-syne font-bold">Media & Files</h1>
            <p className="text-muted-foreground mt-0.5">Every image, video, document, and audio file across your CRM, agents, and uploads.</p>
          </div>
          <button onClick={() => fileRef.current?.click()} disabled={uploading} className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />} Upload
          </button>
          <input ref={fileRef} type="file" multiple onChange={onUpload} className="hidden" />
        </div>

        {/* Type filter tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {TYPE_TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)} className={cn("px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors", tab === t.id ? "bg-primary text-white" : "bg-card border border-border text-muted-foreground hover:bg-muted")}>
              {t.label} <span className={cn("ml-1", tab === t.id ? "text-white/70" : "text-muted-foreground/60")}>{counts[t.id] || 0}</span>
            </button>
          ))}
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search files…"
            className="w-full pl-9 pr-3 py-2 bg-card border border-border rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary/30" />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <ImageIcon className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-muted-foreground">No files found</p>
            <p className="text-xs text-muted-foreground mt-1">Upload a file or add media anywhere in the CRM to see it here.</p>
          </div>
        ) : (
          <div className="space-y-6">
            {images.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-3">Images ({images.length})</p>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {images.map((m, i) => (
                    <div key={i} className="group relative aspect-square rounded-md overflow-hidden border border-border cursor-pointer" onClick={() => setPreview(m)}>
                      <img src={m.url} alt={m.name} className="w-full h-full object-cover" />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center gap-2">
                        <span className="opacity-0 group-hover:opacity-100 p-1.5 bg-white/20 rounded text-white hover:bg-white/30"><Eye className="w-3.5 h-3.5" /></span>
                        <a href={m.url} download onClick={e => e.stopPropagation()} className="opacity-0 group-hover:opacity-100 p-1.5 bg-white/20 rounded text-white hover:bg-white/30"><Download className="w-3.5 h-3.5" /></a>
                      </div>
                      <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[9px] px-1.5 py-0.5 truncate opacity-0 group-hover:opacity-100 transition-opacity">{m.source}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {videos.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-3">Videos ({videos.length})</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {videos.map((m, i) => (
                    <div key={i} className="group relative rounded-md overflow-hidden border border-border bg-black">
                      <video src={m.url} className="w-full h-32 object-cover" controls preload="metadata" />
                      <div className="px-2 py-1 bg-card flex items-center justify-between gap-2">
                        <p className="text-xs truncate flex-1">{m.name}</p>
                        <a href={m.url} download className="p-1 text-muted-foreground hover:text-primary"><Download className="w-3.5 h-3.5" /></a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {others.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase mb-3">Files ({others.length})</p>
                <div className="space-y-2">
                  {others.map((m, i) => {
                    const Icon = FILE_ICON[m.type] || File;
                    return (
                      <div key={i} className="flex items-center gap-3 p-3 border border-border rounded-md hover:bg-muted/30 transition-colors">
                        <div className={cn("w-9 h-9 rounded-md flex items-center justify-center flex-shrink-0", FILE_COLOR[m.type] || FILE_COLOR.other)}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{m.name}</p>
                          <p className="text-xs text-muted-foreground">{m.source}{m.size ? ` · ${(m.size / 1024).toFixed(0)} KB` : ""}</p>
                        </div>
                        <a href={m.url} target="_blank" rel="noreferrer" className="p-2 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-md" title="Open"><Eye className="w-4 h-4" /></a>
                        <a href={m.url} download className="p-2 text-muted-foreground hover:text-primary hover:bg-primary/10 rounded-md" title="Download"><Download className="w-4 h-4" /></a>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Preview lightbox */}
      {preview && (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4" onClick={() => setPreview(null)}>
          <button className="absolute top-4 right-4 text-white/80 hover:text-white p-2"><X className="w-6 h-6" /></button>
          <img src={preview.url} alt={preview.name} className="max-w-full max-h-full object-contain rounded-lg" onClick={e => e.stopPropagation()} />
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-white text-sm bg-black/50 px-3 py-1.5 rounded-lg">{preview.name}</div>
        </div>
      )}
    </div>
  );
}