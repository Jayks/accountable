# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: read this first. It describes the whole product as it stands today, and it's the authority on how Accountable behaves and is built.
- `docs/TECH_STACK.md`: the stack
- `docs/STANDARDS.md`: the coding guidelines every change follows
- `docs/STATUS.md`: what's done so far
- `docs/changes/<branch name>/`: one folder per change, named after its git branch, holding that change's `intent.md` (what the change is for) and `plan.md` (how it gets built). Read only the current change's folder, the one matching the branch you're on. The other folders are history: don't read them or follow them.

When a change alters how Accountable behaves or is built, update `docs/spec.md` in the same branch, so the spec always describes the code.

Update `docs/STATUS.md` when you finish a piece of work

## Tests

`npm test` runs every suite: frontend unit tests (Vitest), backend tests (pytest) and end-to-end tests (Playwright). It runs all three even if one fails, prints a summary, and exits non-zero if any fail. The unit suites fail if coverage is under 80%.

## Checks

`npm run check` runs every check, and `npm test` last. Run it from the repo root, and make it pass before you call a piece of work done. It runs them all even if one fails, prints a summary, and exits non-zero if any fail:

- Prettier and ESLint for the frontend, the end-to-end tests and the scripts (TypeScript, React Hooks and accessibility rules)
- ruff format and ruff check for the backend
- A cyclomatic complexity of at most 15 per function (ESLint's `complexity`, ruff's `C901`)
- tsc for the frontend and ty for the backend
- gitleaks for secrets in the git history and the working tree. Only the git-ignored `.env` may hold them. gitleaks must be installed: https://github.com/gitleaks/gitleaks#installing
- `npm test`, with at least 80% unit test coverage for the frontend and for the backend

`npm run check:quick` runs the same without the end-to-end tests, for quick feedback while you work. `npm run format` fixes the formatting. Each check is also its own `npm run check:<name>` script in `package.json`.

Fix what a check finds. Don't weaken a rule, turn it off for a line, or exclude a file to get past it; if a rule doesn't suit this project, ask the user first.

## Hooks

- Git pre-commit (lefthook, `lefthook.yml`, installed by `npm install`): formats the staged files with Prettier and ruff format and re-stages them, then runs ESLint and ruff check on them, tsc or ty when TypeScript or Python is staged, and gitleaks on the staged changes. No tests, so it stays quick. Fix what it finds; don't skip it with `--no-verify`.
- Claude Code (`.claude/settings.json`, scripts in `.claude/hooks/`): when Claude finishes a turn, `npm run check:quick` runs, and a failure is sent back once to fix. Any edit to a file named `.env` is blocked.
