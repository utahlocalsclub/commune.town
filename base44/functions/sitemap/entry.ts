// Public sitemap.xml — lists the app's public marketing pages for Google.
// Served at /functions/sitemap. The base URL is derived from the incoming
// request so the URLs match whichever domain it's fetched from (custom domain
// or default app URL). No auth — Google must be able to fetch this.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

export default async function(req) {
  try {
    // Prefer the real public host; the platform's internal dispatcher shows up
    // as workers.dev — fall back to the verified custom domain in that case.
    const DEFAULT_HOST = "app.example.com";
    let host = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url).host;
    if (!host || host.includes("workers.dev")) host = DEFAULT_HOST;
    const proto = req.headers.get("x-forwarded-proto") || "https";
    const base = `${proto}://${host}`;

    const pages = [
      { path: "/", priority: "1.0", changefreq: "weekly" },
      { path: "/pricing", priority: "0.9", changefreq: "monthly" },
      { path: "/hub", priority: "0.7", changefreq: "monthly" },
      { path: "/legal", priority: "0.3", changefreq: "yearly" },
    ];

    // Published member landing pages (/lp/<slug>) — real SEO content
    try {
      const base44 = createClientFromRequest(req);
      const published = await base44.asServiceRole.entities.LandingPage.filter({ status: "published" }, "-updated_date", 500);
      (published || []).forEach(p => {
        if (p.slug) pages.push({ path: `/lp/${p.slug}`, priority: "0.8", changefreq: "weekly" });
      });
    } catch (e) { console.error("sitemap landing pages failed:", e.message); }

    const urls = pages.map(p => `  <url>
    <loc>${base}${p.path}</loc>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`).join("\n");

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;

    return new Response(xml, {
      status: 200,
      headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=86400" }
    });
  } catch (error) {
    console.error("sitemap error:", error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}