#!/usr/bin/env node
// Checks GitHub Releases for a newer Commune.town version.
// Usage: npm run check-update
import { readFileSync } from "node:fs";

const REPO = process.env.COMMUNE_UPDATE_REPO || "utahlocalsclub/commune.town";
const local = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

const parse = (v) => String(v).replace(/^v/, "").split(".").map((n) => parseInt(n, 10) || 0);
const newer = (a, b) => {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
  headers: { Accept: "application/vnd.github+json", "User-Agent": "commune-town-update-check" },
});
if (res.status === 404) {
  console.log(`No releases published yet (you have v${local}).`);
  process.exit(0);
}
if (!res.ok) {
  console.error(`Could not reach GitHub Releases (${res.status}).`);
  process.exit(2);
}
const latest = await res.json();
if (newer(latest.tag_name, local)) {
  console.log(`Update available: ${latest.tag_name} (you have v${local}).`);
  console.log(`Release notes: ${latest.html_url}`);
  console.log("If you cloned with git:  git pull && git submodule update --init && npm install");
  console.log(`Otherwise download:      ${latest.zipball_url}`);
  process.exit(1);
}
console.log(`You're up to date (v${local}).`);
