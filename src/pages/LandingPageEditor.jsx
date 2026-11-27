import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { recordVisibleToUser } from "@/lib/teamDataLayer";
import { ArrowLeft, Save, Check, Loader2, Sparkles, Upload, Globe } from "lucide-react";
import SectionsEditor from "@/components/landingpages/SectionsEditor";
import AIBuilderModal from "@/components/landingpages/AIBuilderModal";
import SectionRenderer from "@/components/landingpages/SectionRenderer";

const slugify = (s) => (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

export default function LandingPageEditor() {
  const { id } = useParams();
  const { user } = useAuth();
  const { isTeamMode } = useWorkspace();
  const [page, setPage] = useState(null);
  const [missing, setMissing] = useState(false);
  const [decks, setDecks] = useState([]);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState("");
  const [aiOpen, setAiOpen] = useState(false);

  useEffect(() => {
    base44.entities.LandingPage.get(id)
      .then(p => setPage({ sections: [], deck_ids: [], keywords: [], theme_color: "#0ea5e9", ...p }))
      .catch(() => setMissing(true));
    base44.entities.Deck.list("-updated_date", 50).then(d => {
      const rows = d || [];
      setDecks(isTeamMode ? rows : rows.filter((deck) => recordVisibleToUser(deck, user?.id, "Deck")));
    }).catch(() => {});
  }, [id, isTeamMode, user?.id]);

  const set = (k, v) => setPage(p => ({ ...p, [k]: v }));

  const savePage = async (override = {}) => {
    const current = { ...page, ...override };
    setSaving(true);
    try {
      let slug = (current.slug || "").trim() || (slugify(current.name || current.business_name) + "-" + Math.random().toString(36).slice(2, 6));
      const existing = await base44.entities.LandingPage.filter({ slug });
      if ((existing || []).some(e => e.id !== id)) slug += "-" + Math.random().toString(36).slice(2, 6);
      let kw = current.keywords;
      if (typeof kw === "string") kw = kw.split(",").map(s => s.trim()).filter(Boolean);
      await base44.entities.LandingPage.update(id, {
        name: current.name, business_name: current.business_name, tagline: current.tagline,
        logo_url: current.logo_url, theme_color: current.theme_color, title: current.title,
        meta_description: current.meta_description, keywords: kw,
        sections: current.sections, deck_ids: current.deck_ids, status: current.status,
        published_date: current.published_date, slug,
      });
      setPage(p => ({ ...p, ...override, slug, keywords: kw }));
      setFlash("Saved"); setTimeout(() => setFlash(""), 1500);
    } catch (err) {
      setFlash(""); alert(err?.response?.data?.error || err.message || "Save failed");
    } finally { setSaving(false); }
  };

  const togglePublish = () => {
    const next = page.status === "published" ? "draft" : "published";
    savePage({ status: next, published_date: next === "published" ? new Date().toISOString() : page.published_date });
  };

  const uploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const { file_url } = await base44.integrations.Core.UploadPublicFile({ file });
    set("logo_url", file_url);
  };

  const applyAI = (gen) => {
    setPage(p => ({
      ...p,
      sections: gen.sections,
      business_name: gen.business_name || p.business_name,
      tagline: gen.tagline || p.tagline,
      title: gen.title || p.title,
      meta_description: gen.meta_description || p.meta_description,
      keywords: gen.keywords?.length ? gen.keywords : p.keywords,
    }));
    setAiOpen(false);
  };

  if (missing) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        <p>Landing page not found.</p>
        <Link to="/landing-pages" className="text-primary hover:underline text-sm mt-2 inline-block">Back to Landing Pages</Link>
      </div>
    );
  }
  if (!page) return <div className="flex items-center justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  const published = page.status === "published";
  const input = "w-full px-3 py-2 bg-background border border-border rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary/30";

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Link to="/landing-pages" className="p-2 rounded-lg hover:bg-muted" title="Back"><ArrowLeft className="w-4 h-4" /></Link>
        <input value={page.name || ""} onChange={e => set("name", e.target.value)}
          className="flex-1 min-w-[180px] text-xl font-syne font-bold bg-transparent focus:outline-none" placeholder="Page name" />
        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold flex-shrink-0 ${published ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-muted text-muted-foreground"}`}>
          {published ? "Published" : "Draft"}
        </span>
        <button onClick={() => setAiOpen(true)} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 text-primary text-xs font-medium hover:bg-primary/20">
          <Sparkles className="w-4 h-4" /> AI Build
        </button>
        <button onClick={togglePublish} disabled={saving}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-white disabled:opacity-50 ${published ? "bg-muted-foreground/70 hover:bg-muted-foreground" : "bg-emerald-600 hover:bg-emerald-700"}`}>
          <Globe className="w-4 h-4" /> {published ? "Unpublish" : "Publish"}
        </button>
        <button onClick={() => savePage()} disabled={saving}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-white text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : flash === "Saved" ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />} {flash === "Saved" ? "Saved" : "Save"}
        </button>
      </div>

      {published && page.slug && (
        <div className="text-xs text-muted-foreground bg-muted/50 border border-border rounded-xl px-3 py-2 truncate">
          {(() => {
            const uname = slugify(user?.full_name || user?.email || "me");
            const path = `/u/${uname}/${page.slug}`;
            return <>Live at <a href={path} target="_blank" rel="noreferrer" className="text-primary hover:underline">{`${window.location.origin}${path}`}</a> <span className="text-muted-foreground/70">(also works at /lp/{page.slug})</span></>;
          })()}
        </div>
      )}

      {/* Branding + SEO + decks */}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
          <h3 className="font-semibold text-sm">Branding</h3>
          <label className="block"><span className="text-xs font-medium text-muted-foreground">Business name</span>
            <input value={page.business_name || ""} onChange={e => set("business_name", e.target.value)} className={`mt-1 ${input}`} /></label>
          <label className="block"><span className="text-xs font-medium text-muted-foreground">Tagline</span>
            <input value={page.tagline || ""} onChange={e => set("tagline", e.target.value)} className={`mt-1 ${input}`} /></label>
          <div className="flex items-center gap-3">
            {page.logo_url ? <img src={page.logo_url} alt="" className="w-12 h-12 rounded-xl object-cover border border-border" /> : <div className="w-12 h-12 rounded-xl bg-muted flex items-center justify-center text-muted-foreground text-xs">Logo</div>}
            <label className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border text-xs font-medium hover:bg-muted cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> Upload logo
              <input type="file" accept="image/*" className="hidden" onChange={uploadLogo} />
            </label>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">Accent
              <input type="color" value={page.theme_color || "#0ea5e9"} onChange={e => set("theme_color", e.target.value)} className="w-8 h-8 rounded cursor-pointer border border-border bg-transparent" />
            </label>
          </div>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
          <h3 className="font-semibold text-sm">SEO</h3>
          <label className="block"><span className="text-xs font-medium text-muted-foreground">Page title (search results)</span>
            <input value={page.title || ""} onChange={e => set("title", e.target.value)} className={`mt-1 ${input}`} placeholder="Under 60 characters works best" /></label>
          <label className="block"><span className="text-xs font-medium text-muted-foreground">Meta description</span>
            <textarea value={page.meta_description || ""} onChange={e => set("meta_description", e.target.value)} rows={2} className={`mt-1 ${input}`} placeholder="Under 160 characters works best" /></label>
          <label className="block"><span className="text-xs font-medium text-muted-foreground">Keywords (comma separated)</span>
            <input value={Array.isArray(page.keywords) ? page.keywords.join(", ") : page.keywords || ""} onChange={e => set("keywords", e.target.value)} className={`mt-1 ${input}`} /></label>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 space-y-3">
          <h3 className="font-semibold text-sm">Linked slide decks</h3>
          <p className="text-xs text-muted-foreground">Deck sections and buttons point to the first deck checked here (unless a section names its own).</p>
          {decks.length === 0 ? (
            <p className="text-xs text-muted-foreground">No decks yet — create one on the My Decks page and it'll show up here.</p>
          ) : decks.map(dk => (
            <label key={dk.id} className="flex items-center gap-2.5 p-2 rounded-lg border border-border text-sm cursor-pointer hover:bg-muted/50">
              <input type="checkbox" checked={(page.deck_ids || []).includes(dk.id)}
                onChange={e => set("deck_ids", e.target.checked ? [...(page.deck_ids || []), dk.id] : (page.deck_ids || []).filter(x => x !== dk.id))} />
              <span className="truncate">{dk.title || "Untitled deck"}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Sections + live preview */}
      <div className="grid lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7">
          <SectionsEditor sections={page.sections} onChange={s => set("sections", s)} decks={decks} />
        </div>
        <div className="lg:col-span-5 lg:sticky lg:top-4">
          <div className="bg-card border border-border rounded-2xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-border flex items-center justify-between">
              <h3 className="font-semibold text-sm">Preview</h3>
              <span className="text-[10px] text-muted-foreground">{(page.sections || []).length} section{(page.sections || []).length === 1 ? "" : "s"}</span>
            </div>
            <div className="max-h-[75vh] overflow-y-auto">
              {(page.sections || []).length === 0 ? (
                <p className="text-sm text-muted-foreground p-6 text-center">Add sections or run the AI Builder — the page appears here as you build it.</p>
              ) : (page.sections || []).map(s => <SectionRenderer key={s.id} section={s} page={page} preview />)}
            </div>
          </div>
        </div>
      </div>

      {aiOpen && <AIBuilderModal onClose={() => setAiOpen(false)} onGenerated={applyAI} />}
    </div>
  );
}