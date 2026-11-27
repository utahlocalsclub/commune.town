import { createClientFromRequest } from 'npm:@base44/sdk@0.8.49';

const ADMIN_EMAIL = "owner@example.com";

const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const isAdmin = user.role === "admin" || user.role === "super_admin" || user.email === ADMIN_EMAIL;
    if (!isAdmin) return Response.json({ error: "Forbidden — admin only" }, { status: 403 });

    const body = await req.json().catch(() => ({}));
    const action = body.action || "report";

    // Shared Google connections (the admin's own Search Console + Analytics accounts)
    let scToken = null;
    let gaToken = null;
    try {
      scToken = (await base44.asServiceRole.connectors.getConnection("google_search_console")).accessToken;
    } catch (e) { console.error("siteAnalytics: search console not connected:", e.message); }
    try {
      gaToken = (await base44.asServiceRole.connectors.getConnection("google_analytics")).accessToken;
    } catch (e) { console.error("siteAnalytics: analytics not connected:", e.message); }

    const startDate = daysAgo(27);
    const endDate = daysAgo(0);

    const scGet = (path) =>
      fetch(`https://searchconsole.googleapis.com/webmasters/v3/${path}`, { headers: { Authorization: `Bearer ${scToken}` } }).then(r => r.json());
    const scQuery = (site, dimension) =>
      fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
        method: "POST",
        headers: { Authorization: `Bearer ${scToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ startDate, endDate, dimensions: [dimension], rowLimit: 15, dataState: "final" })
      }).then(r => r.json());

    if (action === "overview") {
      const out = { sites: [], properties: [], measurementId: null, errors: {} };
      if (scToken) {
        try {
          const d = await scGet("sites");
          out.sites = (d.siteEntry || []).map(s => ({ siteUrl: s.siteUrl, permission: s.permissionLevel }));
        } catch (e) { out.errors.searchConsole = e.message; }
      } else out.errors.searchConsole = "Not connected";
      if (gaToken) {
        try {
          const d = await fetch("https://analyticsadmin.googleapis.com/v1beta/accountSummaries", { headers: { Authorization: `Bearer ${gaToken}` } }).then(r => r.json());
          out.properties = (d.accountSummaries || []).flatMap(a =>
            (a.propertySummaries || []).map(p => ({
              id: (p.property || "").split("/").pop(),
              displayName: `${a.displayName} — ${p.displayName}`
            }))
          );
          if (out.properties.length) {
            const sd = await fetch(`https://analyticsadmin.googleapis.com/v1beta/properties/${out.properties[0].id}/dataStreams`, { headers: { Authorization: `Bearer ${gaToken}` } }).then(r => r.json());
            const web = (sd.dataStreams || []).find(x => x.webStreamConfig?.measurementId);
            out.measurementId = web ? web.webStreamConfig.measurementId : null;
          }
        } catch (e) { out.errors.googleAnalytics = e.message; }
      } else out.errors.googleAnalytics = "Not connected";
      return Response.json(out);
    }

    // ===== Full report =====
    const out = {};

    // --- Search Console: top queries, indexed pages, sitemap audit ---
    if (scToken) {
      try {
        let site = body.siteUrl;
        if (!site) {
          const d = await scGet("sites");
          site = (d.siteEntry || [])[0]?.siteUrl;
        }
        if (site) {
          const [q, p, sm] = await Promise.all([
            scQuery(site, "QUERY"),
            scQuery(site, "PAGE"),
            scGet(`sites/${encodeURIComponent(site)}/sitemaps`).catch(() => ({})),
          ]);
          out.searchConsole = {
            site,
            queries: (q.rows || []).map(r => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })),
            pages: (p.rows || []).map(r => ({ key: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position })),
            sitemaps: (sm.sitemap || []).map(s => ({ path: s.path, pending: s.isPending, errors: s.errors || 0, warnings: s.warnings || 0, lastSubmitted: s.lastSubmitted })),
          };
        } else out.searchConsole = { error: "No sites in your Search Console account yet" };
      } catch (e) {
        console.error("siteAnalytics: search console failed:", e.message);
        out.searchConsole = { error: e.message };
      }
    } else out.searchConsole = { error: "Not connected" };

    // --- Google Analytics: traffic sources + visitor-to-signup funnel ---
    if (gaToken) {
      try {
        let propertyId = body.propertyId || null;
        if (!propertyId) {
          const d = await fetch("https://analyticsadmin.googleapis.com/v1beta/accountSummaries", { headers: { Authorization: `Bearer ${gaToken}` } }).then(r => r.json());
          propertyId = ((d.accountSummaries || [])[0]?.propertySummaries || [])[0]?.property?.split("/").pop() || null;
        }
        if (propertyId) {
          const runReport = (rbody) =>
            fetch(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`, {
              method: "POST",
              headers: { Authorization: `Bearer ${gaToken}`, "Content-Type": "application/json" },
              body: JSON.stringify(rbody)
            }).then(r => r.json());
          const [totals, channels, paths] = await Promise.all([
            runReport({ dateRanges: [{ startDate, endDate }], metrics: [{ name: "totalUsers" }, { name: "sessions" }] }),
            runReport({ dateRanges: [{ startDate, endDate }], dimensions: [{ name: "sessionDefaultChannelGroup" }], metrics: [{ name: "sessions" }], orderBys: [{ metric: { metricName: "sessions" }, desc: true }] }),
            runReport({ dateRanges: [{ startDate, endDate }], dimensions: [{ name: "pagePath" }], metrics: [{ name: "screenPageViews" }], rowLimit: 100, orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }] }),
          ]);
          const rows = paths.rows || [];
          const sumBy = (prefixes) => rows.reduce((s, r) => {
            const path = r.dimensionValues?.[0]?.value || "";
            return prefixes.some(pfx => path === pfx || path.startsWith(pfx)) ? s + Number(r.metricValues?.[0]?.value || 0) : s;
          }, 0);
          out.analytics = {
            propertyId,
            visitors: Number(totals.rows?.[0]?.metricValues?.[0]?.value || 0),
            sessions: Number(totals.rows?.[0]?.metricValues?.[1]?.value || 0),
            pricingViews: sumBy(["/pricing"]),
            registerViews: sumBy(["/register"]),
            landingViews: sumBy(["/", "/hub"]),
            sharedDeckOpens: sumBy(["/s/", "/view/", "/review/"]),
            sources: (channels.rows || []).map(r => ({ name: r.dimensionValues?.[0]?.value || "(none)", sessions: Number(r.metricValues?.[0]?.value || 0) })),
          };
        } else out.analytics = { error: "No Google Analytics properties found in this account" };
      } catch (e) {
        console.error("siteAnalytics: analytics failed:", e.message);
        out.analytics = { error: e.message };
      }
    } else out.analytics = { error: "Not connected" };

    // --- Internal engagement: decks, shared links, workflows, signups ---
    try {
      const svc = base44.asServiceRole;
      const [deckViews, slideViews, enrollments, waitlist, decks] = await Promise.all([
        svc.entities.DeckView.filter({ created_by_id: user.id }, "-created_date", 500),
        svc.entities.SlideLinkView.filter({ created_by_id: user.id }, "-created_date", 500),
        svc.entities.WorkflowEnrollment.filter({ user_id: user.id }, "-created_date", 500),
        svc.entities.WaitingList.filter({ created_by_id: user.id }, "-created_date", 500),
        svc.entities.Deck.filter({ created_by_id: user.id }, "-updated_date", 500),
      ]);
      const deckTitle = {};
      (decks || []).forEach(d => { deckTitle[d.id] = d.title || "Untitled"; });
      const byDeck = {};
      (deckViews || []).forEach(v => {
        const k = v.deck_id || "unknown";
        if (!byDeck[k]) byDeck[k] = { deck: deckTitle[k] || "Deleted deck", views: 0, completed: 0 };
        byDeck[k].views++;
        if (v.completed) byDeck[k].completed++;
      });
      const bySource = {};
      (waitlist || []).forEach(w => { const k = w.source || "unknown"; bySource[k] = (bySource[k] || 0) + 1; });
      const wf = {};
      (enrollments || []).forEach(e => {
        const k = e.automation_name || "Unnamed workflow";
        if (!wf[k]) wf[k] = { name: k, enrolled: 0, active: 0, completed: 0, stopped: 0 };
        wf[k].enrolled++;
        if (e.status === "completed") wf[k].completed++;
        else if (e.status === "active") wf[k].active++;
        else if (e.status === "stopped" || e.status === "failed") wf[k].stopped++;
      });
      out.decks = {
        totalViews: (deckViews || []).length,
        capped: (deckViews || []).length >= 500,
        completedViews: (deckViews || []).filter(v => v.completed).length,
        avgTimeSec: Math.round((deckViews || []).reduce((s, v) => s + (v.total_time || 0), 0) / ((deckViews || []).length || 1)),
        top: Object.values(byDeck).sort((a, b) => b.views - a.views).slice(0, 10),
      };
      out.links = {
        opens: (slideViews || []).length,
        capped: (slideViews || []).length >= 500,
        completed: (slideViews || []).filter(v => v.completed).length,
        avgTimeSec: Math.round((slideViews || []).reduce((s, v) => s + (v.total_time_seconds || 0), 0) / ((slideViews || []).length || 1)),
      };
      out.workflows = Object.values(wf).sort((a, b) => b.enrolled - a.enrolled).slice(0, 15);
      out.internal = {
        totalUsers: null,
        newUsers30d: null,
        waitlistTotal: (waitlist || []).length,
        waitlistBySource: Object.entries(bySource).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      };
    } catch (e) {
      console.error("siteAnalytics: internal stats failed:", e.message);
      out.internalError = e.message;
    }

    return Response.json(out);
  } catch (error) {
    console.error("siteAnalytics error:", error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}