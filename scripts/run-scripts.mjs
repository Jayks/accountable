// Runs npm scripts in turn, all of them even if one fails, then prints a summary and exits non-zero if any failed.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function runScript(script) {
  const args = ["run", script];
  const run = process.env.npm_execpath
    ? spawnSync(process.execPath, [process.env.npm_execpath, ...args], { cwd: root, stdio: "inherit" })
    : spawnSync("npm", args, { cwd: root, stdio: "inherit", shell: process.platform === "win32" });
  return run.status === 0;
}

export function runScripts(steps) {
  const results = [];
  for (const [name, script] of steps) {
    console.log(`\n=== ${name} ===\n`);
    results.push([name, runScript(script)]);
  }
  console.log("\n=== Summary ===");
  for (const [name, ok] of results) console.log(`${ok ? "passed" : "FAILED"}  ${name}`);
  process.exit(results.every(([, ok]) => ok) ? 0 : 1);
}
