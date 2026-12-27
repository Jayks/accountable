// Runs before dev, seed and test. Built-in Node modules only, so it works before `npm install`.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 24) {
  fail(
    `Accountable needs Node.js 24 or later, and this is ${process.versions.node}.\nInstall it from https://nodejs.org/ and try again.`,
  );
}

const uv = spawnSync("uv", ["--version"], { stdio: "ignore", shell: process.platform === "win32" });
if (uv.error || uv.status !== 0) {
  fail(
    "Accountable needs uv, which runs the Python backend, and it isn't on your PATH.\nInstall it from https://docs.astral.sh/uv/getting-started/installation/ and try again.",
  );
}

const lockFile = join(root, "package-lock.json");
const stampFile = join(root, "node_modules", ".accountable-lock");
const lockHash = existsSync(lockFile) ? createHash("sha256").update(readFileSync(lockFile)).digest("hex") : "none";
const installed =
  existsSync(join(root, "node_modules")) && existsSync(stampFile) && readFileSync(stampFile, "utf8") === lockHash;

if (!installed) {
  console.log("Installing npm packages...");
  const npm = process.env.npm_execpath
    ? spawnSync(process.execPath, [process.env.npm_execpath, "install"], { cwd: root, stdio: "inherit" })
    : spawnSync("npm", ["install"], { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  if (npm.status !== 0) fail("npm install failed.");
  mkdirSync(join(root, "node_modules"), { recursive: true });
  const newHash = existsSync(lockFile) ? createHash("sha256").update(readFileSync(lockFile)).digest("hex") : "none";
  writeFileSync(stampFile, newHash);
}

if (process.argv.includes("--announce")) console.log("\nAccountable will be at http://localhost:5173\n");
