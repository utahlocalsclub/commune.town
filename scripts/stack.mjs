#!/usr/bin/env node
// Starts and stops the Commune.town stack: Social, Newsletters, and the local frontend.
// Windows:  powershell -ExecutionPolicy Bypass -File scripts/stack.ps1 up
// macOS/Linux:  bash scripts/stack.sh up
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureFrontendEnv, ensureServiceEnv } from "./stack-env.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const stateDir = path.join(root, ".stack");
const pidFile = path.join(stateDir, "frontend.pid");
const logFile = path.join(stateDir, "frontend.log");

const COMPOSE = {
  social: {
    project: "commune-social",
    directory: "stack/social",
    files: ["stack/social/docker-compose.yaml", "stack/overrides/social/docker-compose.override.yaml"],
    envFiles: ["stack/versions.env", "stack/overrides/social/.env"],
    bindings: [
      ["127.0.0.1", "4010", "5000"],
      ["127.0.0.1", "4011", "8080"],
      ["127.0.0.1", "7233", "7233"],
    ],
    expect: ["ghcr.io/gitroomhq/postiz-app:", "dynamicconfig"],
    reject: ["spotlight:", "8969"],
  },
  newsletters: {
    project: "commune-newsletters",
    directory: "stack/newsletters",
    files: ["stack/newsletters/ops/docker-compose.yml", "stack/overrides/newsletters/docker-compose.override.yaml"],
    envFiles: ["stack/versions.env", "stack/overrides/newsletters/.env"],
    bindings: [
      ["127.0.0.1", "4000", "4000"],
      ["127.0.0.1", "8025", "8025"],
      ["127.0.0.1", "1025", "1025"],
    ],
    expect: ["pentacent/keila:", "axllent/mailpit:v1.34.0"],
    reject: ["build:", 'published: "5432"'],
  },
};

function run(cmd, args, opts = {}) {
  const capture = opts.stdio == null;
  const result = spawnSync(cmd, args, { cwd: root, ...(capture ? { encoding: "utf8" } : {}), ...opts });
  return {
    status: result.status ?? 1,
    stdout: result.stdout || "",
    stderr: result.stderr || "",
    error: result.error || null,
  };
}

function dockerAvailable() {
  const info = run("docker", ["info"], { stdio: "ignore" });
  if (info.error && info.error.code === "ENOENT") {
    console.error("Docker is not installed. Install Docker Desktop on Windows or macOS, or Docker Engine on Linux.");
    return false;
  }
  if (info.status !== 0) {
    console.error("Docker is installed, but the daemon is not running. Start Docker and try again.");
    return false;
  }
  const compose = run("docker", ["compose", "version"], { stdio: "ignore" });
  if (compose.status !== 0) {
    console.error("Docker Compose v2 is required (`docker compose`). Upgrade Docker Desktop or the compose plugin.");
    return false;
  }
  return true;
}

function composeArgs(name, extra) {
  const spec = COMPOSE[name];
  const args = [
    "compose",
    "--project-directory", path.join(root, spec.directory),
    "--project-name", spec.project,
  ];
  for (const file of spec.files) args.push("-f", path.join(root, file));
  for (const file of spec.envFiles) args.push("--env-file", path.join(root, file));
  args.push(...extra);
  return args;
}

function composeInherit(name, extra) {
  const result = run("docker", composeArgs(name, extra), { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const error = new Error(`docker compose ${extra.join(" ")} failed (${result.status})`);
    error.status = result.status;
    throw error;
  }
}

function composeCapture(name, extra) {
  const result = run("docker", composeArgs(name, extra));
  if (result.error) throw result.error;
  return result;
}

function requireSubmodules() {
  if (!existsSync(path.join(root, ".git"))) {
    console.error("This folder is not a git clone. Social and Newsletters are git submodules, so a release ZIP does not contain them.");
    console.error("Clone the repository, then run the launcher again:");
    console.error("  git clone --recurse-submodules https://github.com/utahlocalsclub/commune.town.git");
    process.exit(1);
  }
  const result = run("git", ["submodule", "update", "--init", "--", "stack/social", "stack/newsletters"], { stdio: "inherit" });
  if (result.status !== 0) {
    console.error("Could not initialize Social and Newsletters. They are separate upstream repositories pinned in .gitmodules.");
    process.exit(result.status || 1);
  }
}

function hasBinding(rendered, host, published, target) {
  return rendered.split("- mode:").some((block) =>
    block.includes(`host_ip: ${host}`)
    && block.includes(`target: ${target}`)
    && block.includes(`published: "${published}"`));
}

function assertConfig(name, rendered) {
  const spec = COMPOSE[name];
  const missing = spec.expect.filter((needle) => !rendered.includes(needle));
  for (const [host, published, target] of spec.bindings) {
    if (!hasBinding(rendered, host, published, target)) missing.push(`${host}:${published}->${target}`);
  }
  const present = spec.reject.filter((needle) => rendered.includes(needle));
  if (missing.length || present.length) {
    console.error(`${name} compose config is missing [${missing.join(", ")}] or still contains [${present.join(", ")}].`);
    process.exit(1);
  }
}

function commandConfig() {
  ensureServiceEnv(root);
  if (!dockerAvailable()) process.exit(1);
  for (const name of Object.keys(COMPOSE)) {
    const rendered = composeCapture(name, ["config"]);
    if (rendered.status !== 0) {
      process.stderr.write(rendered.stderr);
      process.exit(rendered.status);
    }
    if (/variable is not set/i.test(rendered.stderr)) {
      process.stderr.write(rendered.stderr);
      console.error(`${name} compose config has unset variables.`);
      process.exit(1);
    }
    assertConfig(name, rendered.stdout);
    console.log(`ok  ${name} compose config`);
  }
}

async function waitForHttp(url, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url, { redirect: "manual" });
      if (response.status < 500) return response.status;
    } catch {
      // Service is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function commandSmokeNewsletters() {
  ensureServiceEnv(root);
  if (!dockerAvailable()) process.exit(1);
  requireSubmodules();
  try {
    composeInherit("newsletters", ["up", "-d"]);
    const status = await waitForHttp("http://127.0.0.1:4000/", 180000);
    console.log(`ok  newsletters responded with HTTP ${status}`);
  } catch (error) {
    const logs = composeCapture("newsletters", ["logs", "--tail", "120"]);
    process.stderr.write(logs.stdout);
    process.stderr.write(logs.stderr);
    throw error;
  } finally {
    try {
      composeInherit("newsletters", ["down"]);
    } catch (downError) {
      console.error(downError.message || downError);
    }
  }
}

function frontendAlive() {
  if (!existsSync(pidFile)) return false;
  const pid = Number(readFileSync(pidFile, "utf8"));
  if (!pid) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function startFrontend() {
  mkdirSync(stateDir, { recursive: true });
  if (frontendAlive()) {
    console.log(`Commune.town frontend is already running (pid ${readFileSync(pidFile, "utf8").trim()}).`);
    return;
  }
  if (!existsSync(path.join(root, "node_modules"))) {
    console.log("Installing Commune.town frontend dependencies...");
    const install = run("npm", ["ci"], { stdio: "inherit", shell: process.platform === "win32" });
    if (install.status !== 0) process.exit(install.status || 1);
  }
  const log = openSync(logFile, "a");
  const child = spawn("npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", "5173"], {
    cwd: root,
    detached: true,
    stdio: ["ignore", log, log],
    shell: process.platform === "win32",
  });
  child.unref();
  writeFileSync(pidFile, `${child.pid}\n`);
  console.log(`Commune.town frontend starting on http://127.0.0.1:5173 (pid ${child.pid}).`);
  console.log(`Frontend log: ${logFile}`);
}

function stopFrontend() {
  if (!existsSync(pidFile)) return;
  const pid = Number(readFileSync(pidFile, "utf8"));
  rmSync(pidFile, { force: true });
  if (!pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(pid), "/T", "/F"], { stdio: "inherit" });
    return;
  }
  try {
    process.kill(-pid, "SIGTERM");
  } catch {
    try { process.kill(pid, "SIGTERM"); } catch { /* already stopped */ }
  }
}

function commandUp() {
  if (!dockerAvailable()) process.exit(1);
  requireSubmodules();
  for (const result of ensureServiceEnv(root)) {
    if (result.action !== "unchanged") console.log(`${result.action}  ${result.file}`);
  }
  const frontendEnv = ensureFrontendEnv(root);
  if (frontendEnv === "created") {
    console.log("created  .env.local");
    console.log("Fill in VITE_BASE44_APP_ID and VITE_BASE44_APP_BASE_URL in .env.local before signing in.");
  }
  composeInherit("social", ["up", "-d"]);
  composeInherit("newsletters", ["up", "-d"]);
  startFrontend();
  console.log("");
  console.log("Stack is up:");
  console.log("  Commune.town   http://127.0.0.1:5173");
  console.log("  Social         http://127.0.0.1:4010");
  console.log("  Social jobs    http://127.0.0.1:4011");
  console.log("  Newsletters    http://127.0.0.1:4000");
  console.log("  Mailbox viewer http://127.0.0.1:8025");
  console.log("");
  console.log("Base44 cloud cannot call 127.0.0.1. Social and Newsletters need a public URL");
  console.log("(a tunnel or a VPS) before the hosted Commune.town app can use them.");
  console.log("Opening them in a browser on this machine still works.");
}

function commandDown() {
  stopFrontend();
  if (!dockerAvailable()) process.exit(1);
  composeInherit("newsletters", ["down"]);
  composeInherit("social", ["down"]);
  console.log("Stack stopped. Database volumes were kept.");
}

function commandStatus() {
  if (!dockerAvailable()) process.exit(1);
  console.log(frontendAlive()
    ? `Commune.town frontend running (pid ${readFileSync(pidFile, "utf8").trim()})`
    : "Commune.town frontend stopped");
  composeInherit("social", ["ps"]);
  composeInherit("newsletters", ["ps"]);
}

const command = process.argv[2] || "up";
const commands = {
  up: commandUp,
  down: commandDown,
  status: commandStatus,
  config: commandConfig,
  "smoke-newsletters": commandSmokeNewsletters,
};

if (!commands[command]) {
  console.error("Usage: node scripts/stack.mjs [up|down|status|config|smoke-newsletters]");
  process.exit(2);
}

Promise.resolve(commands[command]()).catch((error) => {
  console.error(error.message || error);
  process.exit(error.status || 1);
});
