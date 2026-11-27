import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Globe, Plus, Loader2, Copy, Trash2, ExternalLink, Eye, Users, Sparkles, Check } from "lucide-react";
import ShareButton from "@/components/ShareButton";

// Public page path: commune.town/u/<username>/<slug> — subdomains (username.commune.town)
// need DNS setup we can't do from app code, so user pages live under /u/.
const userSlug = (u) => (u?.full_name || u?.email || "me").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

export default function LandingPages() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [pages, setPages] = useState(null);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState("");

  const publicPath = (p) => `/u/${userSlug(user)}/${p.slug}`;

  const load = () => base44.entities.LandingPage.list("-updated_date", 100)
    .then(r => setPages((r || []).filter(p => p.created_by_id === user?.id || (p.shared_with_ids || []).includes(user?.id))))
    .catch(() => setPages([]));
  useEffect(() => { load(); }, []);

  const create = async () => {
    setCreating(true);
    try {
      const p = await base44.entities.LandingPage.create({
        name: "My Landing Page",
        status: "draft",
        sections: [],
        deck_ids: [],
        theme_color: "#0ea5e9",
      });
      navigate(`/landing-pages/${p.id}`);
    } catch {
      setCreating(false);
    }
  };

  const remove = async (p) => {
    if (!confirm(`Delete "${p.name}"? This removes the public page too.`)) return;
    await base44.entities.LandingPage.delete(p.id);
    load();
  };

  const copyLink = (p) => {
    navigator.clipboard.writeText(`${window.location.origin}${publicPath(p)}`).catch(() => {});
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(""), 1500);
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center">
          <Globe className="w-6 h-6 text-primary" />
        </div>
        <div className="flex-1 min-w-[200px]">
          <h1 className="text-2xl sm:text-3xl font-syne font-bold">Landing Pages</h1>
          <p className="text-sm text-muted-foreground mt-0.5">Build SEO-friendly lead pages around your slide decks — with AI.</p>
        </div>
        <button onClick={create} disabled={creating}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-medium hover:bg-primary/90 disabled:opacity-50">
          {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} New Landing Page
        </button>
      </div>

      <div className="flex items-start gap-2.5 text-xs bg-primary/5 border border-primary/20 px-4 py-3 rounded-xl">
        <Sparkles className="w-4 h-4 text-primary flex-shrink-0 mt-0.5" />
        <p className="text-muted-foreground">
          <b className="text-foreground">AI Builder:</b> inside any page, click <b className="text-foreground">AI Build</b>, paste anything about your business (or upload documents and photos), and the AI writes the whole page for you — then drag the sections into the order you want and hit Publish.
        </p>
      </div>

      {pages === null ? (
        <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : pages.length === 0 ? (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl">
          <Globe className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
          <p className="text-muted-foreground">No landing pages yet — create your first one above.</p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {pages.map(p => (
            <div key={p.id} className="bg-card border border-border rounded-2xl p-4 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{p.name}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${p.status === "published" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-muted text-muted-foreground"}`}>
                      {p.status === "published" ? "Published" : "Draft"}
                    </span>
                    {p.slug && <span className="text-xs text-muted-foreground truncate">{publicPath(p)}</span>}
                    {p.created_by_id !== user?.id && (
                      <span className="text-[10px] px-2 py-0.5 bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400 rounded-full font-medium flex items-center gap-1">
                        <Users className="w-2.5 h-2.5" /> Shared with you
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted-foreground flex-shrink-0">
                  <span className="flex items-center gap-1" title="Views"><Eye className="w-3.5 h-3.5" /> {p.views_count || 0}</span>
                  <span className="flex items-center gap-1" title="Leads captured"><Users className="w-3.5 h-3.5" /> {p.leads_count || 0}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <Link to={`/landing-pages/${p.id}`} className="px-3 py-2 rounded-lg bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20">Edit</Link>
                {p.status === "published" && p.slug && (
                  <>
                    <a href={publicPath(p)} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted"><ExternalLink className="w-3.5 h-3.5" /> Open</a>
                    <button onClick={() => copyLink(p)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted">
                      {copiedId === p.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />} {copiedId === p.id ? "Copied" : "Copy link"}
                    </button>
                  </>
                )}
                <ShareButton type="landingpage" recordId={p.id} recordName={p.name} />
                <button onClick={() => remove(p)} className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium text-destructive hover:bg-destructive/10 ml-auto">
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}