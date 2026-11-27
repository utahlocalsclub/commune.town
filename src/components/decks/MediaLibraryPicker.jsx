import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, Search, Loader2, Image as ImageIcon, Video, Film, FileText, Upload, Check } from "lucide-react";

export default function MediaLibraryPicker({ onSelect, onClose, filterType = "all" }) {
  const ws = useWorkspaceEntities();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("library");
  const [uploading, setUploading] = useState(false);
  const [selectedUrl, setSelectedUrl] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        let allDecks = await ws.list("Deck", "-updated_date", 200);
        let allSlides = [];
        for (const d of allDecks) {
          const slides = await base44.entities.Slide.filter({ deck_id: d.id }, "order").catch(() => []);
          allSlides = allSlides.concat(slides);
        }

        const media = [];
        allSlides.forEach(s => {
          if (s.audio_url) media.push({ url: s.audio_url, name: s.title || "Audio", type: "audio", source: s.title });
          try {
            const els = JSON.parse(s.content || "[]");
            els.forEach(el => {
              if (el.type === "image" && el.src) media.push({ url: el.src, name: el.content || `Image on ${s.title}`, type: "image", source: s.title });
              if (el.type === "video" && el.src) media.push({ url: el.src, name: el.content || `Video on ${s.title}`, type: "video", source: s.title });
            });
          } catch {}
        });

        let allContacts = [];
        let batch = await ws.list("Contact", "-updated_date", 500);
        allContacts = allContacts.concat(batch || []);
        while (batch && batch.length === 500) {
          batch = await ws.list("Contact", "-updated_date", 500, allContacts.length);
          allContacts = allContacts.concat(batch || []);
        }
        allContacts.forEach(c => {
          if (c.photo_url) media.push({ url: c.photo_url, name: `${c.name} — Photo`, type: "image", source: "Contact" });
          if (c.business_logo_url) media.push({ url: c.business_logo_url, name: `${c.company || c.name} — Logo`, type: "image", source: "Contact" });
          if (c.cover_photo_url) media.push({ url: c.cover_photo_url, name: `${c.company || c.name} — Cover`, type: "image", source: "Contact" });
          (c.gallery_photos || []).forEach((url, i) => media.push({ url, name: `${c.name} — Gallery ${i + 1}`, type: "image", source: "Contact" }));
          (c.media_files || []).forEach(f => media.push({ url: f.url, name: f.name || `${c.name} — File`, type: f.type?.startsWith("video") ? "video" : f.type?.startsWith("audio") ? "audio" : "file", source: "Contact" }));
        });

        const agents = await base44.entities.CustomAgent.list("-updated_date", 100).catch(() => []);
        (agents || []).forEach(a => {
          if (a.headshot_url) media.push({ url: a.headshot_url, name: `${a.name} — Headshot`, type: "image", source: "Agent" });
        });

        const seen = new Set();
        const unique = media.filter(m => {
          if (seen.has(m.url)) return false;
          seen.add(m.url);
          return true;
        });
        setItems(unique);
      } catch (err) {
        console.error("Error loading media:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [ws.isTeamMode]);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const type = file.type.startsWith("image") ? "image" : file.type.startsWith("video") ? "video" : file.type.startsWith("audio") ? "audio" : "file";
      setItems(prev => [{ url: file_url, name: file.name, type, source: "Upload" }, ...prev]);
      setSelectedUrl(file_url);
    } finally {
      setUploading(false);
    }
    e.target.value = "";
  };

  const filtered = items.filter(m => {
    if (filterType === "image" && m.type !== "image") return false;
    if (filterType === "video" && m.type !== "video") return false;
    if (search && !m.name.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const handleConfirm = () => {
    if (selectedUrl) onSelect(selectedUrl);
  };

  return (
    <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-3xl border border-border flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <h2 className="text-lg font-syne font-bold">Choose from Media Library</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="flex gap-1 p-3 border-b border-border">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search media..."
              className="w-full pl-9 pr-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30" />
          </div>
          <label className="flex items-center gap-1.5 px-3 py-2 bg-primary/10 text-primary rounded-lg text-sm font-medium cursor-pointer hover:bg-primary/20">
            {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            Upload New
            <input type="file" accept={filterType === "image" ? "image/*" : filterType === "video" ? "video/*" : "*/*"} className="hidden" onChange={handleUpload} />
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-20"><Loader2 className="w-8 h-8 animate-spin text-primary" /></div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-16">
              <ImageIcon className="w-12 h-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">No media found. Upload a new file above.</p>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
              {filtered.map((m, i) => (
                <button key={i} onClick={() => setSelectedUrl(m.url)}
                  className={`relative aspect-square rounded-xl overflow-hidden border-2 transition-all ${selectedUrl === m.url ? "border-primary ring-2 ring-primary/30" : "border-border hover:border-primary/50"}`}>
                  {m.type === "image" ? (
                    <img src={m.url} alt={m.name} className="w-full h-full object-cover" />
                  ) : m.type === "video" ? (
                    <div className="w-full h-full bg-black flex items-center justify-center">
                      <Video className="w-8 h-8 text-white/60" />
                    </div>
                  ) : m.type === "audio" ? (
                    <div className="w-full h-full bg-muted flex items-center justify-center">
                      <Film className="w-8 h-8 text-muted-foreground" />
                    </div>
                  ) : (
                    <div className="w-full h-full bg-muted flex items-center justify-center">
                      <FileText className="w-8 h-8 text-muted-foreground" />
                    </div>
                  )}
                  {selectedUrl === m.url && (
                    <div className="absolute top-1 right-1 w-6 h-6 bg-primary rounded-full flex items-center justify-center">
                      <Check className="w-3.5 h-3.5 text-white" />
                    </div>
                  )}
                  <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-[9px] px-1.5 py-0.5 truncate">{m.name}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex gap-3 p-5 border-t border-border">
          <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-border text-sm font-medium hover:bg-muted">Cancel</button>
          <button onClick={handleConfirm} disabled={!selectedUrl} className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 disabled:opacity-50">Select</button>
        </div>
      </div>
    </div>
  );
}