// Runs every check: formatting, linting, types, secrets and the tests. All run even if one fails.
// With --quick it leaves out the end-to-end tests.
import { runScripts } from "./run-scripts.mjs";

const quick = process.argv.includes("--quick");
const tests = quick
  ? [
      ["Frontend tests and coverage (Vitest)", "test:frontend"],
      ["Backend tests and coverage (pytest)", "test:backend"],
    ]
  : [["All tests, with coverage (npm test)", "test"]];

runScripts([
  ["Frontend formatting (Prettier)", "check:prettier"],
  ["Frontend lint (ESLint)", "check:eslint"],
  ["Frontend types (tsc)", "check:tsc"],
  ["Backend formatting (ruff format)", "check:ruff-format"],
  ["Backend lint (ruff check)", "check:ruff"],
  ["Backend types (ty)", "check:ty"],
  ["Secrets (gitleaks)", "check:secrets"],
  ...tests,
]);
