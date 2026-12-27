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

`npm test` runs every suite: frontend unit tests (Vitest), backend tests (pytest) and end-to-end tests (Playwright). It runs all three even if one fails, prints a summary, and exits non-zero if any fail. Run it from the repo root, and make it pass before you call a piece of work done.
