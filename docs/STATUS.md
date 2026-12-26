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
- Phase 4: frontend foundation. Tokens, fonts, the shell (top bar, five tabs, routes, not-found), the API wrapper, formatting, validators, stage constants and the UI kit. Badge tints are 9% (the spec said 18%): that is as strong as the darker text shades can sit on and still reach 4.5:1, which `contrast.test.ts` checks.
- Phase 5: the Organizations, Contacts and Deals tables (search, sort, filters, count, URL state), the organization, contact and deal forms, delete dialogs driven by the backend preview. The lost-reason dialog was built here, with the deal form, rather than in Phase 6. Checked by eye against the spec.
- Phase 6: organization, contact and deal pages with stage selector and Lost dialog, activities (log, edit, delete, follow-up checkbox) and timelines, global search. Added `GET /activities/{id}` (not in the spec). Checked by eye.
- Phase 7: the pipeline board. Four open columns and a Closed column (Won and Lost sections, last 90 days), headers with totals and bars, drag and drop with dnd-kit by pointer and keyboard, optimistic moves in one mutation scope that refetch only after the last settles, the lost-reason dialog on drop, Add deal per column. Pure logic is in `board.ts`; the component is `PipelineBoard.tsx` (not `Board.tsx`, which would clash with `board.ts` on a case-insensitive filesystem). Checked by eye mid-drag.
- Phase 8: the dashboard. Summary sentence, four headline tiles, revenue line, won/lost bars, funnel, follow-ups (five, then Show all N, Done checkbox) and recent activity. Charts use Recharts with hidden data tables for screen readers; Won is Midnight and Lost is Slate (the checker passes their separation, and Slate's low contrast is covered by the legend and the table). Checked by eye.

## Next

Phase 9 of `docs/plan.md`: quality pass and sign-off.
