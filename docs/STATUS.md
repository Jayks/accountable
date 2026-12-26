# Status

## Install

You need two things first:

- Node.js 24 or later: https://nodejs.org/
- uv (runs the Python backend): https://docs.astral.sh/uv/getting-started/installation/
- Google Chrome, for the end-to-end tests.

## Commands

- `npm run dev`: installs what's missing, starts the backend and frontend, and serves the app at http://localhost:5173
- `npm test`: runs the frontend, backend and end-to-end tests against their own databases
- `npm run seed`: resets the database to the sample data

## Done so far

- Spec, mockups and plan (`docs/spec.md`, `docs/plan.md`).
- Phase 0: scaffold and test harness. `npm run dev` serves a placeholder page, `npm test` runs three suites and fails if any one fails. Checked by hand: a failing test gives a non-zero exit, and a missing `uv` stops `npm run dev` with a plain message. Not checked on Windows (no machine available); scripts avoid shell-specific syntax.
- Phases 1 to 3: the whole backend. Data model, CRUD, pipeline moves and positions, delete previews, timelines, search, dashboard figures, and sample data (`npm run seed`, and on first start when there's no database file). Covered by pytest.

## Next

Phase 4 of `docs/plan.md`: frontend foundation.
