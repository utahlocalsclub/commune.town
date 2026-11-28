#!/usr/bin/env node
// Compares stack/versions.env with upstream GitHub Releases.
// Stable tags only: skips drafts, prereleases, and anything that is not
// MAJOR.MINOR.PATCH (optional leading v). Exit 10 when a newer stable
// release should be pinned. Exit 0 when the pins are current.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const STABLE = /^v?(\d+)\.(\d+)\.(\d+)$/;

export function parseStable(tag) {
  const match = STABLE.exec(String(tag).trim());
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    v: String(tag).trim().startsWith("v"),
  };
}

export function compareStable(a, b) {
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

export function newestStable(releases, currentTag) {
  const preferV = String(currentTag || "").startsWith("v");
  const parsed = [];
  for (const rel of releases || []) {
    if (!rel || rel.draft || rel.prerelease) continue;
    const ver = parseStable(rel.tag_name);
    if (!ver) continue;
    parsed.push({ tag: rel.tag_name, ver, url: rel.html_url || "" });
  }
  if (!parsed.length) return null;
  parsed.sort((left, right) => compareStable(left.ver, right.ver));
  const best = parsed[parsed.length - 1].ver;
  const same = parsed.filter((item) => compareStable(item.ver, best) === 0);
  return same.find((item) => item.ver.v === preferV) || same[0];
}

export function imageFor(service, tag) {
  if (service === "social") return `ghcr.io/gitroomhq/postiz-app:${tag}`;
  if (service === "newsletters") return `pentacent/keila:${String(tag).replace(/^v/, "")}`;
  throw new Error(`Unknown service ${service}`);
}

export function readPins(text) {
  const pins = {};
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) pins[match[1]] = match[2];
  }
  return pins;
}

export function writePins(text, updates) {
  let next = text.replace(/\r\n/g, "\n");
  if (!next.endsWith("\n")) next += "\n";
  for (const [key, value] of Object.entries(updates)) {
    const pattern = new RegExp(`^${key}=.*$`, "m");
    if (!pattern.test(next)) throw new Error(`versions.env is missing ${key}`);
    next = next.replace(pattern, `${key}=${value}`);
  }
  return next;
}

const SERVICES = [
  { id: "social", repo: "gitroomhq/postiz-app", tagKey: "SOCIAL_TAG", imageKey: "SOCIAL_IMAGE" },
  { id: "newsletters", repo: "pentacent/keila", tagKey: "NEWSLETTERS_TAG", imageKey: "NEWSLETTERS_IMAGE" },
];

export async function fetchReleases(repo, fetchImpl = globalThis.fetch) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "commune-town-stack-update",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetchImpl(`https://api.github.com/repos/${repo}/releases?per_page=100`, { headers });
  if (!response.ok) throw new Error(`GitHub releases for ${repo} returned ${response.status}`);
  return response.json();
}

export async function planUpdates(pins, fetchImpl = globalThis.fetch) {
  const updates = [];
  for (const service of SERVICES) {
    const current = pins[service.tagKey];
    const latest = newestStable(await fetchReleases(service.repo, fetchImpl), current);
    if (!latest) throw new Error(`No stable release found for ${service.repo}`);
    const currentVer = parseStable(current);
    const newer = !currentVer || compareStable(latest.ver, currentVer) > 0;
    updates.push({ ...service, current, latest: latest.tag, url: latest.url, newer, image: imageFor(service.id, latest.tag) });
  }
  return updates;
}

function selfTest() {
  const failures = [];
  const check = (name, cond) => { if (!cond) failures.push(name); };
  const releases = [
    { tag_name: "v2.27.0-rc.1", prerelease: false, draft: false },
    { tag_name: "v2.30.0", prerelease: true, draft: false },
    { tag_name: "v2.26.0", prerelease: false, draft: false },
    { tag_name: "v2.25.3", prerelease: false, draft: false },
    { tag_name: "2.26.0", prerelease: false, draft: false },
    { tag_name: "nightly", prerelease: false, draft: false },
    { tag_name: "v2.24.0", prerelease: false, draft: true },
  ];
  const social = newestStable(releases, "v2.25.0");
  check("ignores prerelease draft and non-semver", social.tag === "v2.26.0");
  check("prefers the v prefix used by the current pin", newestStable(
    [{ tag_name: "0.41.0", prerelease: false }, { tag_name: "v0.41.0", prerelease: false }],
    "v0.40.2",
  ).tag === "v0.41.0");
  check("prefers the bare tag when the current pin has no v", newestStable(
    [{ tag_name: "0.41.0", prerelease: false }, { tag_name: "v0.41.0", prerelease: false }],
    "0.40.2",
  ).tag === "0.41.0");
  check("orders minor versions", compareStable(parseStable("0.40.2"), parseStable("0.30.3")) > 0);
  check("orders patch versions", compareStable(parseStable("v2.25.3"), parseStable("v2.25.10")) < 0);
  check("social image keeps the v", imageFor("social", "v2.26.0") === "ghcr.io/gitroomhq/postiz-app:v2.26.0");
  check("newsletters image strips v", imageFor("newsletters", "v0.40.2") === "pentacent/keila:0.40.2");
  const rewritten = writePins("SOCIAL_TAG=v2.26.0\nSOCIAL_IMAGE=old\n", {
    SOCIAL_TAG: "v2.27.0",
    SOCIAL_IMAGE: "ghcr.io/gitroomhq/postiz-app:v2.27.0",
  });
  check("rewrites pins", rewritten.includes("SOCIAL_TAG=v2.27.0") && rewritten.includes("ghcr.io/gitroomhq/postiz-app:v2.27.0"));
  if (failures.length) {
    console.error(failures.map((name) => `FAIL  ${name}`).join("\n"));
    process.exit(1);
  }
  console.log("ok  stack-release-check");
}

async function main() {
  if (process.argv.includes("--self-test")) {
    selfTest();
    return;
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const versionsPath = path.join(root, "stack/versions.env");
  const original = readFileSync(versionsPath, "utf8");
  const pins = readPins(original);
  const updates = await planUpdates(pins);
  const pending = updates.filter((item) => item.newer);
  for (const item of updates) {
    const arrow = item.newer ? `${item.current} -> ${item.latest}` : `${item.current} (current)`;
    console.log(`${item.id}  ${arrow}`);
    if (item.url) console.log(`  ${item.url}`);
  }
  if (process.argv.includes("--write")) {
    if (!pending.length) return;
    const next = {};
    for (const item of pending) {
      next[item.tagKey] = item.latest;
      next[item.imageKey] = item.image;
    }
    writeFileSync(versionsPath, writePins(original, next));
    console.log("updated stack/versions.env");
  }
  if (pending.length) process.exit(10);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  });
}
