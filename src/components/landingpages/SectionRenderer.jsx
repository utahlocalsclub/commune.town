import { Link } from "react-router-dom";
import LeadForm from "./LeadForm";

const deckHref = (data, page) => {
  const deckId = data?.deck_id || (page?.deck_ids || [])[0] || "";
  const token = page?.deck_tokens?.[deckId] || (String(deckId).startsWith("dk_") ? deckId : "");
  return token ? `/view/${token}` : "#";
};

// Renders one landing-page section — used by the editor preview and the public page.
export default function SectionRenderer({ section, page, preview = false }) {
  const accent = page?.theme_color || "#0ea5e9";
  const d = section.data || {};

  switch (section.type) {
    case "hero": {
      const heading = d.heading || d.title || d.headline || "Your headline";
      const sub = d.subheading || d.subtitle || "";
      return (
        <section className="relative bg-slate-900 text-white py-16 sm:py-20 px-4 text-center overflow-hidden">
          {d.background_url && <img src={d.background_url} alt="" className="absolute inset-0 w-full h-full object-cover opacity-40" />}
          <div className="relative max-w-3xl mx-auto">
            <h1 className="text-3xl sm:text-5xl font-bold mb-4">{heading}</h1>
            {sub && <p className="text-base sm:text-lg opacity-90 mb-8">{sub}</p>}
            {d.cta_text && <a href="#lead-form" className="inline-block px-8 py-3 rounded-xl font-semibold text-white shadow-lg" style={{ background: accent }}>{d.cta_text}</a>}
          </div>
        </section>
      );
    }

    case "text":
      return (
        <section className="max-w-3xl mx-auto px-4 py-12">
          {d.heading && <h2 className="text-2xl sm:text-3xl font-bold mb-4">{d.heading}</h2>}
          <div className="space-y-3">
            {(d.body || "").split("\n").filter(Boolean).map((p, i) => <p key={i} className="text-muted-foreground leading-relaxed">{p}</p>)}
          </div>
        </section>
      );

    case "features":
      return (
        <section className="max-w-5xl mx-auto px-4 py-12">
          {d.heading && <h2 className="text-2xl sm:text-3xl font-bold text-center mb-8">{d.heading}</h2>}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {(d.items || []).filter(it => it.title || it.text).map((it, i) => (
              <div key={i} className="bg-card border border-border rounded-2xl p-5 text-center">
                <div className="text-3xl mb-2">{it.emoji || "✅"}</div>
                <h3 className="font-semibold mb-1">{it.title}</h3>
                <p className="text-sm text-muted-foreground">{it.text}</p>
              </div>
            ))}
          </div>
        </section>
      );

    case "gallery":
      if (!(d.images || []).length) {
        return preview ? <section className="px-4 py-8 text-center text-sm text-muted-foreground">Gallery — add photos in the section editor</section> : null;
      }
      return (
        <section className="max-w-5xl mx-auto px-4 py-12">
          {d.heading && <h2 className="text-2xl sm:text-3xl font-bold text-center mb-8">{d.heading}</h2>}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {d.images.map((url, i) => <img key={i} src={url} alt="" className="w-full aspect-square object-cover rounded-xl border border-border" />)}
          </div>
        </section>
      );

    case "deck": {
      const hasDeck = !!(d.deck_id || (page?.deck_ids || []).length);
      return (
        <section className="max-w-3xl mx-auto px-4 py-12 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold mb-3">{d.heading || "See it in action"}</h2>
          {d.subheading && <p className="text-muted-foreground mb-6">{d.subheading}</p>}
          {hasDeck ? (
            <Link to={deckHref(d, page)} className="inline-block px-8 py-3 rounded-xl font-semibold text-white shadow-lg" style={{ background: accent }}>
              {d.link_text || "View the presentation"}
            </Link>
          ) : preview ? (
            <p className="text-sm text-muted-foreground">Link a deck to this page to show the button</p>
          ) : null}
        </section>
      );
    }

    case "testimonials":
      return (
        <section className="max-w-5xl mx-auto px-4 py-12">
          {d.heading && <h2 className="text-2xl sm:text-3xl font-bold text-center mb-8">{d.heading}</h2>}
          <div className="grid sm:grid-cols-2 gap-4">
            {(d.items || []).filter(it => it.name || it.text).map((it, i) => (
              <div key={i} className="bg-card border border-border rounded-2xl p-5">
                <p className="italic text-muted-foreground mb-3">"{it.text}"</p>
                <p className="font-semibold text-sm">{it.name}</p>
              </div>
            ))}
          </div>
        </section>
      );

    case "lead_form":
      return (
        <section id="lead-form" className="max-w-2xl mx-auto px-4 py-12">
          <div className="bg-card border border-border rounded-2xl p-6 sm:p-8">
            <h2 className="text-2xl font-bold mb-1">{d.heading || "Get in touch"}</h2>
            {d.subheading && <p className="text-muted-foreground text-sm mb-5">{d.subheading}</p>}
            <LeadForm slug={page?.slug} accent={accent} data={d} preview={preview} />
          </div>
        </section>
      );

    case "cta": {
      const href = d.button_url || deckHref(d, page);
      return (
        <section className="relative overflow-hidden text-white py-14 px-4 text-center" style={{ background: `linear-gradient(135deg, #0f172a 0%, ${accent} 180%)` }}>
          <h2 className="text-2xl sm:text-3xl font-bold mb-3">{d.heading}</h2>
          {d.subheading && <p className="opacity-90 mb-6 max-w-xl mx-auto">{d.subheading}</p>}
          <a href={href} className="inline-block px-8 py-3 rounded-xl font-semibold shadow-lg bg-white" style={{ color: accent }}>{d.button_text || "Get started"}</a>
        </section>
      );
    }

    default:
      return null;
  }
}