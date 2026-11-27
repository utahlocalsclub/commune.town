import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { X, Image as ImageIcon, FileText, Loader2, Search } from "lucide-react";

export default function MediaLibraryModal({ onSelect, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        // Paginate through all contacts to collect media
        let allContacts = [];
        let batch = await base44.entities.Contact.list("-updated_date", 500);
        allContacts = allContacts.concat(batch || []);
        while (batch && batch.length === 500) {
          batch = await base44.entities.Contact.list("-updated_date", 500, allContacts.length);
          allContacts = allContacts.concat(batch || []);
        }

        const media = [];
        allContacts.forEach(c => {
          if (c.photo_url) media.push({ url: c.photo_url, name: `${c.name} - Photo`, type: "image", source: "Contact" });
          if (c.business_logo_url) media.push({ url: c.business_logo_url, name: `${c.company || c.name} - Logo`, type: "image", source: "Contact" });
          if (c.cover_photo_url) media.push({ url: c.cover_photo_url, name: `${c.company || c.name} - Cover`, type: "image", source: "Contact" });
          (c.gallery_photos || []).forEach((url, i) => media.push({ url, name: `${c.name} - Gallery ${i + 1}`, type: "image", source: "Contact" }));
          (c.media_files || []).forEach(f => media.push({ url: f.url, name: f.name || `${c.name} - File`, type: f.type || "file", source: "Contact" }));
        });

        // Also check custom agents for headshots
        const agents = await base44.entities.CustomAgent.list("-updated_date", 100);
        (agents || []).forEach(a => {
          if (a.headshot_url) media.push({ url: a.headshot_url, name: `${a.name} - Headshot`, type: "image", source: "Agent" });
        });

        // Deduplicate by URL
        const seen = new Set();
        const unique = media.filter(m => {
          if (seen.has(m.url)) return false;
          seen.add(m.url);
          return true;
        });

        setItems(unique);
      } catch (err) {
        console.error("Error loading media library:", err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const filtered = items.filter(m =>
    !search || m.name.toLowerCase().includes(search.toLowerCase())
  );

  const images = filtered.filter(m => m.type === "image");
  const files = filtered.filter(m => m.type !== "image");

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-xl shadow-2xl w-full max-w-3xl border border-border max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h3 className="font-syne font-bold flex items-center gap-2"><ImageIcon className="w-4 h-4 text-primary" /> Media Library</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-3 border-b border-border">
          <div className="relative">
            <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-muted-foreground" />
            <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search media..."
              className="w-full pl-8 pr-3 py-1.5 bg-background border border-border rounded-md text-sm focus:outline-none focus:ring-1 focus:ring-primary/30" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-muted-foreground py-12 text-sm">No media found. Upload files to your CRM to see them here.</p>
          ) : (
            <>
              {images.length > 0 && (
                <>
                  <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Images ({images.length})</p>
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 mb-4">
                    {images.map((m, i) => (
                      <button key={i} onClick={() => onSelect(m.url)} className="group relative aspect-square rounded-md overflow-hidden border border-border hover:ring-2 hover:ring-primary transition-all">
                        <img src={m.url} alt={m.name} className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-all flex items-center justify-center">
                          <span className="text-white text-xs opacity-0 group-hover:opacity-100">Select</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </>
              )}
              {files.length > 0 && (
                <>
                  <p className="text-xs font-semibold text-muted-foreground uppercase mb-2">Files ({files.length})</p>
                  <div className="space-y-1">
                    {files.map((m, i) => (
                      <button key={i} onClick={() => onSelect(m.url)} className="w-full flex items-center gap-2 p-2 rounded-md hover:bg-muted text-left text-sm">
                        <FileText className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                        <span className="truncate flex-1">{m.name}</span>
                        <span className="text-xs text-muted-foreground">{m.source}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}