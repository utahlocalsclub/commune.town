import { useEffect, useState } from "react";
import { base44 } from "@/api/base44Client";
import { Loader2, Globe } from "lucide-react";
import SectionRenderer from "@/components/landingpages/SectionRenderer";

// Public landing page at /lp/<slug> — viewable by anyone, no login.
export default function PublicLandingPage() {
  const slug = window.location.pathname.split("/").pop();
  const [page, setPage] = useState(null); // null = loading, false = not found
  const [tried, setTried] = useState(false);

  useEffect(() => {
    base44.functions.invoke("landingPagePublic", { action: "view", slug })
      .then(res => {
        const p = res?.data?.page;
        if (p) {
          setPage(p);
          document.title = p.title || p.business_name || "Landing Page";
          const md = document.querySelector('meta[name="description"]');
          if (md && p.meta_description) md.setAttribute("content", p.meta_description);
        } else {
          setPage(false);
        }
      })
      .catch(() => setPage(false))
      .finally(() => setTried(true));
  }, [slug]);

  if (!tried && !page) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  if (!page) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-center px-4">
        <Globe className="w-14 h-14 text-muted-foreground/30" />
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="text-muted-foreground text-sm">This landing page doesn't exist or isn't published.</p>
      </div>
    );
  }

  const accent = page.theme_color || "#0ea5e9";

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Slim brand bar */}
      <header className="border-b border-border bg-card">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          {page.logo_url ? <img src={page.logo_url} alt="" className="w-9 h-9 rounded-lg object-cover" /> : null}
          <div className="min-w-0">
            <p className="font-bold truncate">{page.business_name || page.name}</p>
            {page.tagline && <p className="text-xs text-muted-foreground truncate">{page.tagline}</p>}
          </div>
        </div>
      </header>

      {(page.sections || []).map(s => <SectionRenderer key={s.id} section={s} page={page} />)}

      <footer className="border-t border-border py-6 px-4 text-center text-xs text-muted-foreground">
        <p>© {new Date().getFullYear()} {page.business_name || page.name}</p>
        <a href="https://app.example.com" target="_blank" rel="noreferrer" className="hover:underline mt-1 inline-block">Powered by Commune.town</a>
      </footer>
    </div>
  );
}