import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useWorkspaceEntities } from "@/lib/workspaceEntities";
import { X, Copy, Check, Eye, Clock, Monitor, MapPin, FileText, ExternalLink, Send, Link2, Plus, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";

export default function DeckLinksModal({ deckId, deckTitle, onClose, onSend }) {
  const ws = useWorkspaceEntities();
  const [links, setLinks] = useState([]);
  const [views, setViews] = useState({});
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    const load = async () => {
      try {
        const allLinks = await ws.filter("SlideLink", { deck_id: deckId });
        allLinks.sort((a, b) => (b.last_opened_at || b.created_date || "").localeCompare(a.last_opened_at || a.created_date || ""));
        setLinks(allLinks);
        const viewsMap = {};
        await Promise.all(allLinks.map(async (link) => {
          const v = await base44.entities.SlideLinkView.filter({ slide_link_id: link.id }).catch(() => []);
          viewsMap[link.id] = v;
        }));
        setViews(viewsMap);
      } catch (e) { console.error("Error loading links:", e); }
      finally { setLoading(false); }
    };
    load();
  }, [deckId, ws.isTeamMode]);

  const copyLink = (link) => {
    const url = `${window.location.origin}/s/${link.token}`;
    navigator.clipboard.writeText(url);
    setCopiedId(link.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const fmtTime = (s) => s > 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl border border-border flex flex-col max-h-[92vh]" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-border flex-shrink-0">
          <div>
            <h2 className="font-syne font-bold text-lg">Shared Links</h2>
            <p className="text-xs text-muted-foreground">{deckTitle} · {links.length} link{links.length !== 1 ? "s" : ""}</p>
          </div>
          <div className="flex items-center gap-2">
            {onSend && (
              <button onClick={() => onSend(deckId)} className="flex items-center gap-1.5 px-3 py-2 bg-primary text-white rounded-xl text-xs font-medium hover:bg-primary/90">
                <Plus className="w-3.5 h-3.5" /> New Link
              </button>
            )}
            <button onClick={onClose} className="p-1.5 hover:bg-muted rounded-lg"><X className="w-4 h-4" /></button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : links.length === 0 ? (
            <div className="text-center py-12">
              <Link2 className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground mb-4">No links shared yet.</p>
              {onSend && (
                <button onClick={() => onSend(deckId)} className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-white rounded-xl text-sm font-medium hover:bg-primary/90">
                  <Send className="w-4 h-4" /> Send Deck
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {links.map(link => {
                const linkViews = views[link.id] || [];
                const lastView = linkViews[linkViews.length - 1];
                const url = `${window.location.origin}/s/${link.token}`;
                const isGeneric = !link.contact_name && !link.contact_email;
                return (
                  <div key={link.id} className="border border-border rounded-xl p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium truncate">{link.contact_name || link.contact_email || "Generic Link"}</span>
                          {isGeneric && <span className="text-xs px-1.5 py-0.5 bg-primary/10 text-primary rounded">Generic</span>}
                          {link.contact_email && <span className="text-xs text-muted-foreground truncate">{link.contact_email}</span>}
                          {link.contact_phone && <span className="text-xs text-muted-foreground truncate">· {link.contact_phone}</span>}
                        </div>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">{link.name}</p>
                      </div>
                      <div className="flex items-center gap-1 flex-shrink-0">
                        <button onClick={() => copyLink(link)} className="flex items-center gap-1 text-xs px-2 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground">
                          {copiedId === link.id ? <Check className="w-3 h-3 text-green-500" /> : <Copy className="w-3 h-3" />}
                          {copiedId === link.id ? "Copied" : "Copy"}
                        </button>
                        <a href={url} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-xs px-2 py-1.5 rounded-lg bg-muted hover:bg-muted/80 text-foreground">
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        <Link to={`/decks/${deckId}/analytics`} onClick={onClose} className="flex items-center gap-1 text-xs px-2 py-1.5 rounded-lg bg-primary/10 text-primary hover:bg-primary/20">
                          <Eye className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {link.total_opens || 0} opens</span>
                      <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> {linkViews.length} session{linkViews.length !== 1 ? "s" : ""}</span>
                      {lastView && (
                        <>
                          <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {fmtTime(lastView.total_time_seconds || 0)}</span>
                          <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> {lastView.slides_viewed?.length || 0} slides</span>
                          {lastView.completed && <span className="text-green-600 flex items-center gap-1"><Check className="w-3 h-3" /> Completed</span>}
                          {lastView.device_type && <span className="flex items-center gap-1"><Monitor className="w-3 h-3" /> {lastView.device_type} · {lastView.browser}</span>}
                          {lastView.location_city && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" /> {lastView.location_city}, {lastView.location_region}</span>}
                          {lastView.exit_slide_title && <span className="flex items-center gap-1"><FileText className="w-3 h-3" /> Exited: {lastView.exit_slide_title}</span>}
                        </>
                      )}
                      {link.last_opened_at && <span>Last opened: {new Date(link.last_opened_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
                      {link.expires_at && <span className="text-amber-600">Expires: {new Date(link.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>}
                    </div>
                    {/* Per-session detail */}
                    {linkViews.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border">
                        {linkViews.map((v, i) => (
                          <span key={i} className="text-xs px-2 py-0.5 bg-muted rounded">
                            Session {i + 1}: {fmtTime(v.total_time_seconds || 0)} · {v.slides_viewed?.length || 0} slides {v.completed ? "✓" : "✗"}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}