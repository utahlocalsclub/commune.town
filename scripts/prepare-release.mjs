#!/usr/bin/env node
// Decides the GitHub Release tag check-update watches.
// check-update reads package.json "version" and GitHub Releases /releases/latest,
// strips a leading v, and compares three numeric parts. Tags must be vX.Y.Z
// and must not be marked prerelease.
//
// This file does not publish anything. --apply edits package.json only when
// RELEASE_ENABLED=true, which the release workflow sets after its own gate.
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseStable, compareStable } from "./stack-release-check.mjs";

export function bumpPatch(version) {
  const parsed = parseStable(version);
  if (!parsed) throw new Error(`package.json version is not MAJOR.MINOR.PATCH: ${version}`);
  return `${parsed.major}.${parsed.minor}.${parsed.patch + 1}`;
}

// latest is the version string from the newest stable release tag, or null.
export function decideRelease(local, latest) {
  const localVer = parseStable(local);
  if (!localVer) throw new Error(`package.json version is not MAJOR.MINOR.PATCH: ${local}`);
  if (latest == null) return { version: `${localVer.major}.${localVer.minor}.${localVer.patch}`, bump: false };
  const latestVer = parseStable(latest);
  if (!latestVer) throw new Error(`Latest release tag is not a stable version: ${latest}`);
  const order = compareStable(localVer, latestVer);
  if (order > 0) return { version: `${localVer.major}.${localVer.minor}.${localVer.patch}`, bump: false };
  if (order === 0) return { version: bumpPatch(local), bump: true };
  throw new Error(`package.json ${local} is behind the published release ${latest}`);
}

export function tagName(version) {
  return `v${version}`;
}

function replaceVersion(raw, version) {
  const next = raw.replace(/"version":\s*"[^"]+"/, `"version": "${version}"`);
  if (next === raw) throw new Error("Could not find package.json version");
  return next;
}

async function latestReleaseVersion(repo, fetchImpl) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "commune-town-release",
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetchImpl(`https://api.github.com/repos/${repo}/releases/latest`, { headers });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GitHub releases/latest returned ${response.status}`);
  const body = await response.json();
  return String(body.tag_name || "").replace(/^v/, "");
}

function selfTest() {
  const failures = [];
  const check = (name, cond) => { if (!cond) failures.push(name); };
  check("first release keeps the snapshot version", decideRelease("0.1.0", null).version === "0.1.0" && decideRelease("0.1.0", null).bump === false);
  const bumped = decideRelease("0.1.0", "0.1.0");
  check("matching release bumps the patch", bumped.bump === true && bumped.version === "0.1.1");
  check("unpublished local bump is tagged as-is", decideRelease("0.2.0", "0.1.4").bump === false && decideRelease("0.2.0", "0.1.4").version === "0.2.0");
  check("tag has a leading v", tagName("0.1.1") === "v0.1.1");
  let threw = false;
  try { decideRelease("0.1.0", "0.2.0"); } catch { threw = true; }
  check("refuses a package.json behind the release", threw);
  check("replace only touches version", replaceVersion('{\n  "name": "commune-town",\n  "version": "0.1.0"\n}\n', "0.1.1").includes('"version": "0.1.1"'));
  if (failures.length) {
    console.error(failures.map((name) => `FAIL  ${name}`).join("\n"));
    process.exit(1);
  }
  console.log("ok  prepare-release");
}

async function apply() {
  if (process.env.RELEASE_ENABLED !== "true") {
    console.error("Refusing to change the version: RELEASE_ENABLED is not true.");
    process.exit(1);
  }
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const pkgPath = path.join(root, "package.json");
  const raw = readFileSync(pkgPath, "utf8");
  const local = JSON.parse(raw).version;
  const repo = process.env.COMMUNE_UPDATE_REPO || "utahlocalsclub/commune.town";
  const latest = await latestReleaseVersion(repo, globalThis.fetch);
  const decision = decideRelease(local, latest);
  if (decision.bump) writeFileSync(pkgPath, replaceVersion(raw, decision.version));
  const tag = tagName(decision.version);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `version=${decision.version}\ntag=${tag}\nbump=${decision.bump}\n`);
  }
  process.stdout.write(`${JSON.stringify({ ...decision, tag })}\n`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (process.argv.includes("--self-test")) {
    selfTest();
  } else if (process.argv.includes("--apply")) {
    apply().catch((error) => {
      console.error(error.message || error);
      process.exit(1);
    });
  } else {
    console.error("Usage: node scripts/prepare-release.mjs --self-test|--apply");
    process.exit(2);
  }
}
