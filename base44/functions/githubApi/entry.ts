import { createClientFromRequest } from 'npm:@base44/sdk@0.8.44';
import { resolveConnection } from '../../shared/resolveConnection.ts';

// GitHub API — list repos, issues, commits, pull requests; create issues.
const GH = 'https://api.github.com';

function bad(msg, status) { return Response.json({ error: msg }, { status: status || 400 }); }
function badResp(j, status) { return bad(j?.message || `GitHub error (${status})`, status || 400); }

export default async function githubApi(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return bad('Unauthorized', 401);

    const conn = await resolveConnection(base44, 'github');
    if (!conn) return bad('GitHub not connected — connect your account in Settings → Connected Accounts', 400);

    const body = await req.json().catch(() => ({}));
    const action = body.action;
    const auth = {
      Authorization: `Bearer ${conn.accessToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };

    // Get authenticated user profile
    if (action === 'profile') {
      const r = await fetch(`${GH}/user`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ profile: j });
    }

    // List repositories for the authenticated user
    if (action === 'repos') {
      const sort = body.sort || 'updated';
      const perPage = Math.min(body.perPage || 50, 100);
      const r = await fetch(`${GH}/user/repos?sort=${sort}&per_page=${perPage}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ repos: j });
    }

    // Get repo info
    if (action === 'repo') {
      if (!body.owner || !body.repo) return bad('owner and repo required');
      const r = await fetch(`${GH}/repos/${body.owner}/${body.repo}`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ repo: j });
    }

    // List issues
    if (action === 'issues') {
      if (!body.owner || !body.repo) return bad('owner and repo required');
      const state = body.state || 'open';
      const r = await fetch(`${GH}/repos/${body.owner}/${body.repo}/issues?state=${state}&per_page=50`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ issues: j });
    }

    // Create an issue
    if (action === 'createIssue') {
      if (!body.owner || !body.repo || !body.title) return bad('owner, repo, and title required');
      const issueBody = { title: body.title, body: body.body || '', labels: body.labels || [] };
      const r = await fetch(`${GH}/repos/${body.owner}/${body.repo}/issues`, {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify(issueBody),
      });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ issue: j });
    }

    // List commits
    if (action === 'commits') {
      if (!body.owner || !body.repo) return bad('owner and repo required');
      const r = await fetch(`${GH}/repos/${body.owner}/${body.repo}/commits?per_page=30`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ commits: j });
    }

    // List pull requests
    if (action === 'pulls') {
      if (!body.owner || !body.repo) return bad('owner and repo required');
      const state = body.state || 'open';
      const r = await fetch(`${GH}/repos/${body.owner}/${body.repo}/pulls?state=${state}&per_page=30`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ pulls: j });
    }

    // List organizations
    if (action === 'orgs') {
      const r = await fetch(`${GH}/user/orgs?per_page=50`, { headers: auth });
      const j = await r.json();
      if (!r.ok) return badResp(j, r.status);
      return Response.json({ orgs: j });
    }

    return bad('Unknown action');
  } catch (err) {
    console.error('githubApi error:', err);
    return bad(err.message || 'GitHub request failed', 500);
  }
}