import { useState, useEffect } from "react";
import { X, Loader2, Upload, ExternalLink, Download, Trash2, Info, Film, FileText, Image as ImageIcon } from "lucide-react";
import { base44 } from "@/api/base44Client";

const inputCls = "flex-1 min-w-0 px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/20";

function UploadButton({ onUploaded, accept = "image/*", title }) {
  const [busy, setBusy] = useState(false);
  const handle = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      onUploaded(file_url);
    } finally { setBusy(false); }
  };
  return (
    <label className={`px-2.5 py-2 bg-primary/10 text-primary rounded-lg cursor-pointer hover:bg-primary/20 flex-shrink-0 flex items-center ${busy ? "opacity-50 pointer-events-none" : ""}`} title={title || "Upload from your PC"}>
      {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
      <input type="file" accept={accept} className="hidden" onChange={handle} />
    </label>
  );
}

// Media box for a contact card — one place for ALL media uploaded to this
// contact: brand media (Business Logo / Cover Photo / Promo Video — each can
// be a URL OR an uploaded file) plus free-form contact media. Anything
// uploaded anywhere on the contact card lands here.
export default function ContactMediaModal({ form, set, contactId, onClose }) {
  const [uploading, setUploading] = useState(false);
  const [user, setUser] = useState(null);

  // Track who uploaded each file (shown in the media player)
  useEffect(() => { base44.auth.me().then(setUser).catch(() => {}); }, []);

  // media_files isn't part of the card's autosave payload, so persist it
  // directly on every change (same pattern as the associated-contacts panel).
  const persistMedia = (media, gallery) => {
    if (!contactId) return;
    base44.entities.Contact.update(contactId, { media_files: media, gallery_photos: gallery }).catch(() => {});
  };

  const handleFiles = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setUploading(true);
    try {
      const uploaded = [];
      for (const file of files) {
        const { file_url } = await base44.integrations.Core.UploadFile({ file });
        uploaded.push({ url: file_url, name: file.name, type: file.type, uploaded_at: new Date().toISOString(), uploaded_by: user?.full_name || user?.email || "", uploaded_by_id: user?.id, tags: [] });
      }
      const media = [...(form.media_files || []), ...uploaded];
      const gallery = [...new Set([...(form.gallery_photos || []), ...uploaded.filter(u => (u.type || "").startsWith("image")).map(u => u.url)])];
      set("media_files", media);
      set("gallery_photos", gallery);
      persistMedia(media, gallery);
    } finally { setUploading(false); }
  };

  const removeMedia = (i) => {
    const m = (form.media_files || [])[i];
    const media = (form.media_files || []).filter((_, idx) => idx !== i);
    const gallery = (form.gallery_photos || []).filter(u => u !== m?.url);
    set("media_files", media);
    set("gallery_photos", gallery);
    persistMedia(media, gallery);
  };

  const media = form.media_files || [];
  const special = [
    { key: "photo_url", label: "Profile Photo", hint: "shown on this contact card", accept: "image/*" },
    { key: "business_logo_url", label: "Business Logo", hint: "shown on decks, listings, and review links", accept: "image/*" },
    { key: "cover_photo_url", label: "Cover Photo", hint: "header image for decks and listings", accept: "image/*" },
    { key: "promo_video_url", label: "Promo Video", hint: "YouTube/Vimeo URL or an uploaded video", accept: "video/*" },
  ];

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div className="bg-card rounded-2xl shadow-2xl max-w-2xl w-full border border-border overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2">
            <Film className="w-5 h-5 text-purple-600" />
            <div>
              <h2 className="text-lg font-syne font-bold">Media</h2>
              <p className="text-xs text-muted-foreground">{form.name || "This contact"}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-5 h-5" /></button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* What this is */}
          <div className="flex gap-2 bg-primary/5 border border-primary/20 rounded-xl p-3 text-xs text-muted-foreground">
            <Info className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
            <p>Everything uploaded to this contact in any way — photos from imports, uploads from the activity feed, and files added here. Brand media powers the personalized decks, listings, and review tools.</p>
          </div>

          {/* Brand media — URL or upload, all in one place */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Brand Media</h3>
            {special.map(s => (
              <div key={s.key}>
                <label className="text-xs font-semibold text-foreground uppercase block mb-1">{s.label} <span className="normal-case font-normal text-muted-foreground">— {s.hint}</span></label>
                <div className="flex items-center gap-1.5">
                  {form[s.key] && s.accept === "image/*" ? <img src={form[s.key]} alt={s.label} className="w-9 h-9 rounded-lg border border-border object-cover flex-shrink-0" /> : null}
                  <input value={form[s.key] || ""} onChange={e => set(s.key, e.target.value)} placeholder="Paste a URL or use the upload button..." className={inputCls} />
                  <UploadButton accept={s.accept} onUploaded={url => set(s.key, url)} title={`Upload ${s.label.toLowerCase()} from your PC`} />
                  {form[s.key] && <button onClick={() => set(s.key, "")} className="p-2 text-muted-foreground hover:text-destructive flex-shrink-0" title="Clear"><X className="w-4 h-4" /></button>}
                </div>
              </div>
            ))}
          </div>

          {/* Contact media */}
          <div className="space-y-3 pt-2 border-t border-border">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Contact Media ({media.length})</h3>
            <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-border rounded-xl py-6 cursor-pointer hover:border-primary hover:bg-primary/5">
              {uploading ? <Loader2 className="w-6 h-6 animate-spin text-primary" /> : <Upload className="w-6 h-6 text-muted-foreground" />}
              <span className="text-sm font-medium">{uploading ? "Uploading..." : "Upload photos, documents, or any file"}</span>
              <span className="text-xs text-muted-foreground">Everything lands in this contact's media library</span>
              <input type="file" multiple className="hidden" onChange={handleFiles} disabled={uploading} />
            </label>
            {media.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {media.map((m, i) => (
                  <div key={i} className="border border-border rounded-xl overflow-hidden bg-background">
                    {m.type?.startsWith("image") ? (
                      <img src={m.url} alt={m.name} className="w-full h-24 object-cover cursor-pointer" onClick={() => window.open(m.url, "_blank")} />
                    ) : m.type?.startsWith("video") ? (
                      <div className="w-full h-24 bg-muted flex items-center justify-center cursor-pointer" onClick={() => window.open(m.url, "_blank")}><Film className="w-6 h-6 text-muted-foreground" /></div>
                    ) : (
                      <div className="w-full h-24 bg-muted flex items-center justify-center cursor-pointer" onClick={() => window.open(m.url, "_blank")}><FileText className="w-6 h-6 text-muted-foreground" /></div>
                    )}
                    <div className="p-2 space-y-1.5">
                      <p className="text-[10px] text-muted-foreground truncate">{m.name}</p>
                      <div className="flex items-center gap-1">
                        <button onClick={() => window.open(m.url, "_blank")} className="flex-1 py-1 bg-muted rounded-lg text-[10px] font-medium hover:bg-muted/70 flex items-center justify-center gap-1"><ExternalLink className="w-3 h-3" /> Open</button>
                        <a href={m.url} download={m.name} target="_blank" rel="noreferrer" className="flex-1 py-1 bg-muted rounded-lg text-[10px] font-medium hover:bg-muted/70 flex items-center justify-center gap-1"><Download className="w-3 h-3" /> Save</a>
                        <button onClick={() => removeMedia(i)} className="p-1.5 text-muted-foreground hover:text-destructive" title="Remove"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {media.length === 0 && <p className="text-xs text-muted-foreground italic text-center">No contact media yet — photos imported via scan will also appear here.</p>}
          </div>
        </div>

        <div className="p-4 border-t border-border">
          <button onClick={onClose} className="w-full px-4 py-2.5 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90 flex items-center justify-center gap-2"><ImageIcon className="w-4 h-4" /> Done</button>
        </div>
      </div>
    </div>
  );
}