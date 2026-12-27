// Runs the frontend, backend and end-to-end suites in turn. All three run even if one fails.
import { runScripts } from "./run-scripts.mjs";

runScripts([
  ["Frontend (Vitest)", "test:frontend"],
  ["Backend (pytest)", "test:backend"],
  ["End to end (Playwright)", "test:e2e"],
]);
