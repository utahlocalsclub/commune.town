import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Google Analytics — GA4 Data API. Lists properties, runs reports (sessions,
// users, pageviews), and real-time data for users' websites.
const ADMIN = 'https://analyticsadmin.googleapis.com/v1beta';
const DATA = 'https://analyticsdata.googleapis.com/v1beta';

function bad(msg, status) { return Response.json({ error: msg }, { status: status || 400 }); }
function badResp(j, status) { return bad(j?.error?.message || `Google Analytics error (${status})`, status || 400); }

export default async function googleAnalytics(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return bad('Unauthorized', 401);

    const conn = await resolveConnection(base44, 'google_analytics');
    if (!conn) return bad('Google Analytics not connected — connect your account in Settings → Connected Accounts', 400);

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const auth = { Authorization: `Bearer ${conn.accessToken}`, 'Content-Type': 'application/json' };

    // List account summaries (accounts + their properties)
    if (action === 'listAccounts') {
      const r = await fetch(`${ADMIN}/accountSummaries?pageSize=200`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ accounts: j.accountSummaries || [] });
    }

    // List all properties the user has access to
    if (action === 'listProperties') {
      const r = await fetch(`${ADMIN}/properties?pageSize=200`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ properties: j.properties || [] });
    }

    // Run a standard report (sessions, users, pageviews by date, etc.)
    if (action === 'runReport') {
      if (!body.property) return bad('property (GA4 property ID, e.g. 123456789) required');
      const reportBody = {
        dateRanges: body.dateRanges || [{ startDate: '7daysAgo', endDate: 'today' }],
        dimensions: body.dimensions || [{ name: 'date' }],
        metrics: body.metrics || [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'screenPageViews' }],
        orderBys: body.orderBys || [{ dimension: { dimensionName: 'date' }, desc: false }],
        limit: body.limit || 100,
      };
      const r = await fetch(`${DATA}/properties/${body.property}:runReport`, { method: 'POST', headers: auth, body: JSON.stringify(reportBody) });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ report: j });
    }

    // Run a real-time report (active users right now)
    if (action === 'runRealtimeReport') {
      if (!body.property) return bad('property required');
      const reportBody = {
        dimensions: body.dimensions || [{ name: 'country' }],
        metrics: body.metrics || [{ name: 'activeUsers' }],
        limit: body.limit || 50,
      };
      const r = await fetch(`${DATA}/properties/${body.property}:runRealtimeReport`, { method: 'POST', headers: auth, body: JSON.stringify(reportBody) });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ report: j });
    }

    // Get key metrics (summary dashboard card)
    if (action === 'summary') {
      if (!body.property) return bad('property required');
      const reportBody = {
        dateRanges: [{ startDate: body.startDate || '30daysAgo', endDate: body.endDate || 'today' }],
        metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'screenPageViews' }, { name: 'averageSessionDuration' }, { name: 'bounceRate' }],
      };
      const r = await fetch(`${DATA}/properties/${body.property}:runReport`, { method: 'POST', headers: auth, body: JSON.stringify(reportBody) });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      // Flatten the first row's metric values into a simple key-value object
      const row = (j.rows || [])[0] || {};
      const values = {};
      (row.metricValues || []).forEach((mv, i) => {
        const metricName = (j.metricHeaders || [])[i]?.name || `metric_${i}`;
        values[metricName] = mv.value;
      });
      return Response.json({ summary: values });
    }

    return bad('Unknown action');
  } catch (err) {
    console.error('googleAnalytics error:', err);
    return bad(err.message || 'Google Analytics request failed', 500);
  }
}