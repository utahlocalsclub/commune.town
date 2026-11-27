import { createClientFromRequest } from 'npm:@base44/sdk@0.8.40';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// Meta Ads (Facebook Ads) API — uses the meta_ads connector.
const GRAPH = 'https://graph.facebook.com/v19.0';

function bad(j, status) {
  const e = j?.error || {};
  return Response.json({ error: e.message || `Meta Ads error (${status})` }, { status: status || 400 });
}

export default async function metaAds(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const conn = await resolveConnection(base44, 'meta_ads');
    if (!conn) return Response.json({ error: 'Meta Ads not connected — connect your account in Settings → Connected Accounts' }, { status: 400 });
    const accessToken = conn.accessToken;

    const auth = { Authorization: `Bearer ${accessToken}` };
    const body = await req.json().catch(() => ({}));
    const action = body.action;

    // --- List ad accounts ---
    if (action === 'accounts') {
      const fields = 'account_id,name,currency,amount_spent,balance,account_status,spend_cap,age';
      const r = await fetch(`${GRAPH}/me/adaccounts?fields=${fields}&limit=100`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ accounts: j.data || [] });
    }

    // --- List campaigns for an account ---
    if (action === 'campaigns') {
      const accountId = body.accountId;
      if (!accountId) return Response.json({ error: 'accountId required' }, { status: 400 });
      const fields = 'id,name,status,objective,daily_budget,lifetime_budget,buying_type,created_time,start_time,stop_time';
      const r = await fetch(`${GRAPH}/${accountId}/campaigns?fields=${fields}&limit=100`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ campaigns: j.data || [] });
    }

    // --- Account-level insights (overview) ---
    if (action === 'insights') {
      const accountId = body.accountId;
      if (!accountId) return Response.json({ error: 'accountId required' }, { status: 400 });
      const fields = 'impressions,clicks,spend,reach,ctr,cpc,cpm,actions,action_values';
      const params = new URLSearchParams({ level: 'account', fields, date_preset: body.datePreset || 'last_30d', limit: '500' });
      if (body.timeRange) params.set('time_range', body.timeRange);
      const r = await fetch(`${GRAPH}/${accountId}/insights?${params}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ insights: (j.data || [])[0] || null });
    }

    // --- Campaign-level insights (per-campaign performance) ---
    if (action === 'campaignInsights') {
      const accountId = body.accountId;
      if (!accountId) return Response.json({ error: 'accountId required' }, { status: 400 });
      const fields = 'campaign_id,campaign_name,impressions,clicks,spend,reach,ctr,cpc,cpm,actions,action_values';
      const params = new URLSearchParams({ level: 'campaign', fields, date_preset: body.datePreset || 'last_30d', limit: '500' });
      const r = await fetch(`${GRAPH}/${accountId}/insights?${params}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return bad(j, r.status);
      return Response.json({ insights: j.data || [] });
    }

    return Response.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err) {
    console.error('metaAds error:', err);
    return Response.json({ error: err.message || 'Meta Ads request failed' }, { status: 500 });
  }
}