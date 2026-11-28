#!/usr/bin/env node
// Creates local env files from the committed examples.
// Replaces the placeholder token with a fresh random secret per key.
// Never prints secret values and never overwrites a real value.
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SECRET_PLACEHOLDER = "replace-with-generated-secret";

const SERVICE_PAIRS = [
  ["stack/overrides/social/.env.example", "stack/overrides/social/.env"],
  ["stack/overrides/newsletters/.env.example", "stack/overrides/newsletters/.env"],
];

export function fillSecrets(text, random = () => randomBytes(48).toString("hex")) {
  return text.replace(/\r\n/g, "\n").split("\n").map((line) => {
    const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if (!match || match[2] !== SECRET_PLACEHOLDER) return line;
    return `${match[1]}=${random()}`;
  }).join("\n");
}

export function ensureFile(examplePath, destPath) {
  if (!existsSync(examplePath)) {
    throw new Error(`Missing env example: ${examplePath}`);
  }
  if (!existsSync(destPath)) {
    writeFileSync(destPath, fillSecrets(readFileSync(examplePath, "utf8")), { mode: 0o600 });
    return "created";
  }
  const current = readFileSync(destPath, "utf8");
  if (!current.includes(SECRET_PLACEHOLDER)) return "unchanged";
  writeFileSync(destPath, fillSecrets(current), { mode: 0o600 });
  return "filled";
}

export function ensureServiceEnv(root) {
  const results = [];
  for (const [exampleRel, destRel] of SERVICE_PAIRS) {
    results.push({
      file: destRel,
      action: ensureFile(path.join(root, exampleRel), path.join(root, destRel)),
    });
  }
  return results;
}

export function ensureFrontendEnv(root) {
  const dest = path.join(root, ".env.local");
  const example = path.join(root, ".env.example");
  if (existsSync(dest)) return "unchanged";
  writeFileSync(dest, readFileSync(example, "utf8"), { mode: 0o600 });
  return "created";
}

function selfTest() {
  const failures = [];
  const check = (name, cond) => {
    if (!cond) failures.push(name);
  };
  let n = 0;
  const filled = fillSecrets(
    "KEEP=plain\nSOCIAL_JWT_SECRET=replace-with-generated-secret\nSOCIAL_DB_PASSWORD=replace-with-generated-secret\n",
    () => `secret-${n++}`,
  );
  check("keeps plain values", filled.includes("KEEP=plain"));
  check("replaces each placeholder", filled.includes("SOCIAL_JWT_SECRET=secret-0") && filled.includes("SOCIAL_DB_PASSWORD=secret-1"));
  check("secrets differ", !filled.includes("SOCIAL_DB_PASSWORD=secret-0"));
  check("length", fillSecrets("A=replace-with-generated-secret\n").split("=")[1].trim().length >= 64);

  const dir = mkdtempSync(path.join(tmpdir(), "commune-env-"));
  try {
    const example = path.join(dir, "example");
    const dest = path.join(dir, "dest");
    writeFileSync(example, "X=replace-with-generated-secret\nY=keep\n");
    check("creates", ensureFile(example, dest) === "created");
    const first = readFileSync(dest, "utf8");
    check("created has no placeholder", !first.includes(SECRET_PLACEHOLDER));
    check("second call leaves file", ensureFile(example, dest) === "unchanged" && readFileSync(dest, "utf8") === first);
    writeFileSync(dest, "X=replace-with-generated-secret\nY=keep\n");
    check("fills leftover placeholder", ensureFile(example, dest) === "filled");
    const third = readFileSync(dest, "utf8");
    check("fill keeps other keys", third.includes("Y=keep") && !third.includes(SECRET_PLACEHOLDER));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  if (failures.length) {
    console.error(failures.map((name) => `FAIL  ${name}`).join("\n"));
    process.exit(1);
  }
  console.log("ok  stack-env");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  if (process.argv.includes("--self-test")) {
    selfTest();
  } else {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    for (const result of ensureServiceEnv(root)) {
      console.log(`${result.action}  ${result.file}`);
    }
  }
}
