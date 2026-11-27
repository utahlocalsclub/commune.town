import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { Presentation, Eye, Users, MoreHorizontal, Trash2, Copy, ExternalLink, Send, Image as ImageIcon, Loader2, BarChart3, Link2, Monitor } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger
} from "@/components/ui/dropdown-menu";

const THEME_PRIMARY = "#0ea5e9";

export default function DeckCard({ deck, onDuplicate, onDelete, onSend, onLinks }) {
  const ws = useWorkspaceEntities();
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);

  const startPresent = async () => {
    setStarting(true);
    try {
      const slides = await ws.filter("Slide", { deck_id: deck.id }, "order", 200);
      const code = Math.random().toString(36).slice(2, 8).toUpperCase();
      const session = await base44.entities.DeckSession.create({
        deck_id: deck.id,
        deck_title: deck.title,
        current_slide: 0,
        total_slides: slides.length,
        active: true,
        join_code: code,
      });
      navigate(`/present/${session.id}`);
    } finally {
      setStarting(false);
    }
  };
  const [firstSlideMedia, setFirstSlideMedia] = useState(null);
  const [editingThumb, setEditingThumb] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    if (deck.thumbnail_url) return;
    ws.filter("Slide", { deck_id: deck.id }, "order", 1).then(slides => {
      if (slides[0]) {
        const els = (() => { try { return JSON.parse(slides[0].content || "[]"); } catch { return []; } })();
        const imgEl = els.find(e => e.type === "image" && e.src);
        if (imgEl) setFirstSlideMedia(imgEl.src);
        else if (slides[0].media_url && slides[0].media_type === "image") setFirstSlideMedia(slides[0].media_url);
      }
    }).catch(() => {});
  }, [deck.id, deck.thumbnail_url]);

  const thumbUrl = deck.thumbnail_url || firstSlideMedia;
  const brandColor = deck.brand_color || THEME_PRIMARY;

  const handleUploadThumb = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      await ws.update("Deck", deck.id, { thumbnail_url: file_url });
      setEditingThumb(false);
    } finally { setUploading(false); }
    e.target.value = "";
  };

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden hover:shadow-lg transition-all group flex flex-col">
      {/* 16:9 Thumbnail */}
      <div className="relative aspect-video overflow-hidden" style={{ backgroundColor: thumbUrl ? "#0a0a0a" : brandColor }}>
        {thumbUrl ? (
          <img src={thumbUrl} alt={deck.title} className="w-full h-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <Presentation className="w-10 h-10 text-white/30" />
          </div>
        )}
        {/* Status badge */}
        <div className="absolute top-2 right-2">
          <span className={`text-xs px-2 py-0.5 rounded-md font-medium backdrop-blur-sm ${
            deck.status === "active" ? "bg-green-500/20 text-green-100 border border-green-400/30" :
            deck.status === "draft" ? "bg-amber-500/20 text-amber-100 border border-amber-400/30" :
            "bg-gray-500/20 text-gray-100 border border-gray-400/30"
          }`}>{deck.status}</span>
        </div>
        {/* Thumbnail edit button */}
        <button
          onClick={() => { setEditingThumb(!editingThumb); if (!editingThumb) setTimeout(() => fileRef.current?.click(), 100); }}
          className="absolute top-2 left-2 w-7 h-7 bg-black/40 backdrop-blur-sm rounded-lg flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition-opacity hover:bg-black/60"
          title="Edit preview image"
        >
          {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
        </button>
        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleUploadThumb} />
        {/* Actions menu */}
        <div className="absolute bottom-2 left-2 opacity-0 group-hover:opacity-100 transition-opacity">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="w-7 h-7 bg-black/40 backdrop-blur-sm rounded-lg flex items-center justify-center text-white hover:bg-black/60">
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onClick={() => onDuplicate(deck)}>
                <Copy className="w-3.5 h-3.5 mr-2" /> Duplicate
              </DropdownMenuItem>
              <DropdownMenuItem onClick={async () => {
                let token = deck.share_token;
                if (!token) {
                  token = `dk_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
                  await ws.update("Deck", deck.id, { share_token: token }).catch(() => {});
                }
                window.open(`/view/${token}`, "_blank");
              }}>
                <ExternalLink className="w-3.5 h-3.5 mr-2" /> Preview
              </DropdownMenuItem>
              <DropdownMenuItem onClick={startPresent} disabled={starting}>
                <Monitor className="w-3.5 h-3.5 mr-2" /> {starting ? "Starting…" : "Present (phone remote)"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onDelete(deck.id)} className="text-destructive">
                <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Info */}
      <div className="p-3 flex-1 flex flex-col">
        <h3 className="font-semibold text-sm truncate">{deck.title}</h3>
        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-1">{deck.description || "No description"}</p>
        <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><Eye className="w-3 h-3" />{deck.total_views || 0}</span>
          <span className="flex items-center gap-1"><Users className="w-3 h-3" />{deck.total_leads || 0}</span>
        </div>
        <div className="mt-2.5 flex gap-1.5">
          <Link
            to={`/decks/${deck.id}`}
            className="flex-1 block text-center text-xs font-medium py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
          >
            Edit
          </Link>
          <Link
            to={`/decks/${deck.id}/analytics`}
            className="flex items-center justify-center px-2.5 py-1.5 rounded-lg bg-muted text-foreground text-xs font-medium hover:bg-muted/80 transition-colors"
            title="Analytics"
          >
            <BarChart3 className="w-3 h-3" />
          </Link>
          <button
            onClick={() => onLinks(deck)}
            className="flex items-center justify-center px-2.5 py-1.5 rounded-lg bg-muted text-foreground text-xs font-medium hover:bg-muted/80 transition-colors"
            title="Shared Links"
          >
            <Link2 className="w-3 h-3" />
          </button>
          <button
            onClick={() => onSend(deck.id)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary text-white text-xs font-medium hover:bg-primary/90 transition-colors"
          >
            <Send className="w-3 h-3" /> Send
          </button>
        </div>
      </div>
    </div>
  );
}