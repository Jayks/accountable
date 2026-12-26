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
- Phase 9: quality pass. `sc7-quality.spec.ts` checks keyboard use (tab stops with a visible focus ring, Escape closes dialogs and focus returns to the button that opened them, moving a card on the board by keyboard), no sideways scrolling at 1280px and 1024px on all eight kinds of screen (screenshots are saved in `test-results/screens/`), the three brand fonts loaded from the app, and every screen under a second after a warm-up. Fixes it prompted: the top-bar search and the tables now shrink at 1024px, dialogs give focus back to their opener, and timeline dates from an earlier year show the year.
- Mockup 4 comparison: dashboard and pipeline were screenshotted at 1440px with Playwright and set beside `docs/mockups/mockup-4-combined.png`. Fixed: the headline change ("up 130%") is italic Sea Green, panel headings carry the mockup's hints ("4 overdue", "Newest first", and so on), the revenue line uses straight segments with monospace axis labels, follow-up dates drop this year's year, and the Closed column's Won and Lost headings have the dot and small caps. Left as they are on purpose: compact money in the tiles and linked records in follow-ups (the spec decides both). Figures differ from the mockup because the app shows the sample data, not the mockup's.

## Deviations from the spec and plan

- Badge tints are 9%, not 18% (spec updated).
- `GET /api/activities/{id}` exists although the spec doesn't list it; the edit form uses it.
- The board component is `PipelineBoard.tsx`, because `Board.tsx` and `board.ts` differ only in case.
- The dashboard revenue line is Sea Green, as the visual design says; Won is Midnight and Lost is Slate in the bars and funnel.

## Not done, or only partly checked

- Windows was not tried (no machine), and nobody has cloned the repo fresh and run `npm run dev` on a clean machine.
- Contrast was checked by `contrast.test.ts` for badges and text tokens, not for every colour in the charts (Slate bars are under 3:1 on white, so the legend and a hidden data table carry the meaning).
- The by-eye walk-through covered the dashboard, board (mid-drag), a deal page, an organization page, the deals table, and the 1024px screenshots; other screens were checked by the tests rather than a full manual pass.

## Next

Nothing is planned. If you want to take it further: a fresh-clone run on another machine, and a full manual pass.
