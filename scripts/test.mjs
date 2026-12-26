// Runs the frontend, backend and end-to-end suites in turn. All three run even if one fails.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const suites = [
  ["Frontend (Vitest)", "test:frontend"],
  ["Backend (pytest)", "test:backend"],
  ["End to end (Playwright)", "test:e2e"],
];

const results = [];
for (const [name, script] of suites) {
  console.log(`\n=== ${name} ===\n`);
  const args = ["run", script];
  const run = process.env.npm_execpath
    ? spawnSync(process.execPath, [process.env.npm_execpath, ...args], { cwd: root, stdio: "inherit" })
    : spawnSync("npm", args, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  results.push([name, run.status === 0]);
}

console.log("\n=== Summary ===");
for (const [name, ok] of results) console.log(`${ok ? "passed" : "FAILED"}  ${name}`);
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
