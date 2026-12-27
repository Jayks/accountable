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
- `npm run check`: every check (formatting, lint, types, complexity, secrets) and all the tests, with at least 80% unit coverage; `npm run check:quick` leaves out the end-to-end tests
- `npm run format`: fixes the formatting

## Done so far

- Spec, mockups and plan (`docs/spec.md`, `docs/changes/mvp/plan.md`).
- Phase 0: scaffold and test harness. `npm run dev` serves a placeholder page, `npm test` runs three suites and fails if any one fails. Checked by hand: a failing test gives a non-zero exit, and a missing `uv` stops `npm run dev` with a plain message. Not checked on Windows (no machine available); scripts avoid shell-specific syntax.
- Phases 1 to 3: the whole backend. Data model, CRUD, pipeline moves and positions, delete previews, timelines, search, dashboard figures, and sample data (`npm run seed`, and on first start when there's no database file). Covered by pytest.
- Phase 4: frontend foundation. Tokens, fonts, the shell (top bar, five tabs, routes, not-found), the API wrapper, formatting, validators, stage constants and the UI kit. Badge tints are 9% (the spec said 18%): that is as strong as the darker text shades can sit on and still reach 4.5:1, which `contrast.test.ts` checks.
- Phase 5: the Organizations, Contacts and Deals tables (search, sort, filters, count, URL state), the organization, contact and deal forms, delete dialogs driven by the backend preview. The lost-reason dialog was built here, with the deal form, rather than in Phase 6. Checked by eye against the spec.
- Phase 6: organization, contact and deal pages with stage selector and Lost dialog, activities (log, edit, delete, follow-up checkbox) and timelines, global search. Added `GET /activities/{id}` (not in the spec). Checked by eye.
- Phase 7: the pipeline board. Four open columns and a Closed column (Won and Lost sections, last 90 days), headers with totals and bars, drag and drop with dnd-kit by pointer and keyboard, optimistic moves in one mutation scope that refetch only after the last settles, the lost-reason dialog on drop, Add deal per column. Pure logic is in `board.ts`; the component is `PipelineBoard.tsx` (not `Board.tsx`, which would clash with `board.ts` on a case-insensitive filesystem). Checked by eye mid-drag.
- Phase 8: the dashboard. Summary sentence, four headline tiles, revenue line, won/lost bars, funnel, follow-ups (five, then Show all N, Done checkbox) and recent activity. Charts use Recharts with hidden data tables for screen readers; Won is Midnight and Lost is Slate (the checker passes their separation, and Slate's low contrast is covered by the legend and the table). Checked by eye.
- Phase 9: quality pass. `sc7-quality.spec.ts` checks keyboard use (tab stops with a visible focus ring, Escape closes dialogs and focus returns to the button that opened them, moving a card on the board by keyboard), no sideways scrolling at 1280px and 1024px on all eight kinds of screen (screenshots are saved in `test-results/screens/`), the three brand fonts loaded from the app, and every screen under a second after a warm-up. Fixes it prompted: the top-bar search and the tables now shrink at 1024px, dialogs give focus back to their opener, and timeline dates from an earlier year show the year.
- Mockup 4 comparison: dashboard and pipeline were screenshotted at 1440px with Playwright and set beside `docs/mockups/mockup-4-combined.png`. Fixed: the headline change ("up 130%") is italic Sea Green, panel headings carry the mockup's hints ("4 overdue", "Newest first", and so on), the revenue line uses straight segments with monospace axis labels, follow-up dates drop this year's year, and the Closed column's Won and Lost headings have the dot and small caps. Left as they are on purpose: compact money in the tiles and linked records in follow-ups (the spec decides both). Figures differ from the mockup because the app shows the sample data, not the mockup's.

## Review findings (2026-12-26, `main...mvp` against `docs/review.md`)

No Important findings. Found, then fixed in the same session:

1. Organization page "open expected" rounded down (`// 100`); the spec and the rest of the app round half up. Now uses `stages.expected`.
2. `PATCH /activities/{id}/follow-up` accepted an activity with no follow-up date. It now answers 422.
3. (Withdrawn: this said a `.gitignore` line ignoring `test-data/validation-examples.json` was removed, but no such line was ever in `.gitignore`.)
4. Nit: the phone rule counted any allowed character toward 7 to 20, not digits. Both validators (backend and frontend) now count digits.

## Second review (2026-12-26, `main...mvp` plus the working tree, against `docs/review.md`)

No Important findings. `npm test` passed before the fixes and passes after them (Vitest 219, pytest 230, Playwright 70). All fixed in the same session; each has a test unless it is docs only.

1. Phone rule: the digit-counting fix dropped R5.5's 7-to-20-character limit, so `+1 (415) 555-0134 0000 1111` passed. Now 7 to 20 characters *and* at least 7 digits, on both sides; R5.5 says so; new examples in `test-data/validation-examples.json`.
2. Item 3 above described a `.gitignore` fix that never happened. Withdrawn.
3. The dashboard rounded open expected revenue once over the total, unlike deals, the organization page and the board. It now sums each deal's rounded figure; `test_consistency.py` requires them to be equal.
4. Search used SQLite's `lower()`, which only folds ASCII, so "École" couldn't be found. `core/db.py` registers `unicode_lower` (Python's `str.lower`) and search uses it.
5. Sample data: one late open deal a day had a stage change after its close date (R11.2). Open deals' last change is now no later than the close date; the seed test checks every deal, and a new test builds the data every third day of 2026 and 2027.
6. A missing activity said "Activitie not found". `records.py` names each table properly.
7. An ID beyond SQLite's 64-bit range gave a 500. `records.find` treats it as missing: 404 in a path, a field error in a body link.
8. A bad `contact_id` on an activity also reported "Choose a contact or a deal" on `deal_id`. That check now runs only when `contact_id` itself parsed.
9. An `occurred_at` with a time zone had the zone cut off. It is now converted to local time.
10. A failed first-start seed left an empty file that was never seeded later. Startup now removes the new file (and its WAL files) and re-raises.
11. The form checked a website's 240-character limit before adding `https://`, the backend after. The form now checks after. Text limits in the form also count characters as the backend does (emoji counted once, not twice).
12. Plan gaps: `board.ts` had no rollback, so a rejected move stayed wrong while another was queued. `rollbackMove` now puts the one card back at once and keeps later moves; `board.test.ts` covers it. `ActivityForm.test.tsx` now tests the default date and time (R6.1) and clearing the prefilled contact (R6.2).
13. R12.5 said cards show `$48,500`; the design and the code use compact money on cards and column headers. R12.5 updated to match.
14. The plan said `httpx` (the code uses `httpx2`) and didn't list `backend/app/crm/records.py`. Plan updated, and `records.py` added to the spec's layout.
15. Security (low): no Host-header check, so a DNS-rebinding page could reach the local API. `TrustedHostMiddleware` now allows only localhost, 127.0.0.1, [::1] and the test client.

## Third review (2026-12-26, `main...mvp` plus the working tree, against `docs/review.md`)

`npm test` passed before the fixes (Vitest 219, pytest 230, Playwright 70) and passes after them (Vitest 227, pytest 236, Playwright 72). Each fix has a test unless it is docs only. Fixed in the same session unless marked open.

Important:

1. R6.7: the dashboard's recent activity left out "Reason: …" on a Lost stage change. `RecentActivity.tsx` now shows it; sc5 checks it.
2. R12.5: contact and organization pages showed deal values as compact money (`$48.5K`). They now show `$48,500`.
3. Whole-number fields parsed with `Number()`, so `1e6`, `0x10` and `1.0` were accepted and converted (`1e6` saved a $1,000,000 deal). `wholeNumber` now takes plain digits only; `1e6` and `0x10` are in `test-data/validation-examples.json` (the backend rejects both too).

Other bugs:

4. A record URL with a non-number id (`/contacts/abc`) loaded forever. `recordId` in `shared/api.ts` reads the id; anything but plain digits shows "That … doesn't exist." (sc1, `api.test.ts`).
5. Global search said "Searching…" forever when the request failed. It now says search isn't working.
6. The delete dialog stayed on "Checking what this affects…" when the preview failed. It now says the record no longer exists (404) or that the check failed, and Delete stays off.
7. A failed pipeline move rolled its card back even when a later move of the same card was pending. `moveTracker` in `board.ts` numbers each card's moves; only the card's latest move rolls it back, and the refetch after the last move settles shows the server's answer.
8. The form counted an email's 254-character limit in UTF-16 units. It now counts characters, as the backend does.
9. An `occurred_at` whose conversion to local time overflowed (`0001-01-01T00:00:00+14:00`) gave a 500. It is now a 422 on `occurred_at`.
10. A Won or Lost deal with a close date after today dropped out of the won/lost figures. It now counts in the current month (new R10.3a).
11. Sample data: 67 cases where an activity predated its contact or deal, or a deal its organization or contact. A last pass in `seed.py` moves parents' creation times earlier (no new random draws, so every seeded figure is unchanged); `test_seed.py` checks it every 15 days across 2026 and 2027.

Found while re-testing:

- The activity form filled in the contact before the contacts list had loaded, so a select with no matching option stayed blank (sc5 "from a contact" failed once under load). The form now fills itself again when the contacts list arrives, as it already did for deals; `ActivityForm.test.tsx` delays the contacts list to check it.

Spec, plan and docs:

12. STATUS said the edit form uses `GET /api/activities/{id}`; it doesn't. Corrected under Deviations.
13. The Host-header check, the follow-up 422 and the failed-seed cleanup are now listed under Deviations.
14. sc4 now reopens the form and edits the lost reason.
15. (Closed by the fourth review, item 8.) The second and third reviews' changes, including the new files `backend/tests/crm/test_consistency.py`, `frontend/src/shared/api.test.ts` and `docs/review.md`, are not committed yet.

## Fourth review (2026-12-26, `main...mvp` plus the working tree, against `docs/review.md`)

`npm test` passed before the fixes (pytest 236, Playwright 72) and passes after them (Vitest 232, pytest 241, Playwright 72; `tsc --noEmit` clean). All fixed in the same session; each code fix has a test that failed before it.

Important:

1. The deal form kept a main contact that "Show all contacts" being switched off had hidden: the select read "Choose a contact" but Save sent the hidden contact's id (`DealForm.tsx`). *Fixed:* switching it off clears a contact who isn't at the deal's organization; `DealForm.test.tsx`.

Other bugs:

2. The deal and contact forms filled themselves once on opening; if the organizations or contacts lists arrived later, the selects stayed blank, and the deal form never turned on "Show all contacts" for a main contact at another organization. *Fixed:* both forms put the select values back whenever the options change, and the deal form turns the switch on when a late contacts list shows the main contact is elsewhere; `DealForm.test.tsx`, new `ContactForm.test.tsx`.
3. The backend never sent "Enter a whole number from 0 to 100,000,000": Pydantic's error carries only the broken bound, so the raw Pydantic text went out (`core/errors.py`). *Fixed:* `whole_number(low, high)` in `core/validators.py` raises the message with both ends; the dead branch in `errors.py` is gone; `test_validation.py`.
4. `pyproject.toml` allowed `fastapi>=0.115`, older than the `Depends(..., scope=...)` that `core/db.py` uses. *Fixed:* `fastapi>=0.121`, the first version with `scope` (checked against 0.120.4 and 0.121.0).

Security:

5. The contact page put the email into `mailto:` unencoded, so an email such as `x@y.com?cc=…` pre-filled extra mail fields. *Fixed:* `mailtoHref` in `shared/format.ts` percent-encodes each side of the `@`; `format.test.ts`.
6. The email check ran its pattern before the 254-character limit, and the pattern's time grows with the square of the input's length on long dotted input. *Fixed:* the 254-character limit runs first, as the form already did; `test_validation.py` checks a 12,000-character email is refused quickly.

Spec, plan and docs:

7. Uncommitted spec edits (R5.5's 7 digits, R10.3a, R12.5's compact money on cards) had no concern entry recording the decision; R12.5 still left out the funnel and global search; R10.3a was not in the plan's traceability matrix. *Fixed:* concerns 25–27 record the decisions (taken when the owner asked for this review's findings to be fixed); R12.5 now names the funnel and global search; R10.3a and C25–C27 are in the matrix.
8. The second, third and fourth reviews' changes are not committed. *Fixed:* committed on `mvp` with this review.
9. The plan's file lists and Proof missed tests and modules; `records.py` has three functions, not two; R3.8's proof is in sc2, not sc3. *Fixed:* the plan lists `errors.py`, `forms.ts`, `DeleteDialog.tsx`, `Record.tsx`, `keyboard.ts`, `ContactLink.tsx`, `OrgLink.tsx` and the new tests; `records.py` is described with `find`, here and in the spec's layout; R3.8 points at sc2.
10. `@dnd-kit/sortable` and `@dnd-kit/utilities` were installed but never imported. *Fixed:* both removed; the spec's Libraries row names `@dnd-kit/core` with its keyboard sensor and coordinate getter.

## Fifth review (2026-12-26, `main...mvp`, against `docs/review.md`)

`npm test` passed before the fixes (Vitest 232, pytest 241, Playwright 72) and passes after them (Vitest 250, pytest 250, Playwright 73; `tsc --noEmit` clean; the new validation examples run once per case on both sides). Fixed in the same session when the owner asked for every finding, nits included, to be fixed. Each code fix has a test that failed before it, except items 8 and 10.

Important:

1. R7.2, R12.3: on the board, Enter on a card's deal-name link picked the card up instead of opening the deal, so a keyboard user couldn't open a deal from the board. `DealCard.tsx` spread dnd-kit's listeners on the card without `setActivatorNodeRef`, so dnd-kit's keyboard sensor took Enter from the nested link and cancelled it. *Fixed:* the card sets itself as the activator node, so Enter on the link opens the deal and Space or Enter on the card still picks it up; new sc7 test.

Nits:

2. R12.1: `/contacts?sort=bogus` (an old bookmark or hand-edited URL) made TanStack Table log a console error on every render. *Fixed:* `parseSort` in `DataTable.tsx` falls back to the default sort when the URL names no column; `DataTable.test.tsx`.
3. When this month's change rounded to 0%, the headline said "level with November" but the Won this month tile said "▲ 0% on last month". *Fixed:* `tileChange` in `headline.ts`; the tile says "level with last month"; `headline.test.ts`.
4. The revenue line chart's x axis had no year under January, which the visual design asks for. *Fixed:* a two-line axis tick in `RevenueLine.tsx` shows the year under January (`yearUnder` in `charts/months.ts`); `headline.test.ts`.
5. The form and backend validators didn't accept exactly the same input: JS `trim()` and Python `strip()` remove different characters, and Python's `\d` and `\S` in the website pattern matched characters JS's don't (`acme.com:٨٠` passed the backend, failed the form). *Fixed:* `core/validators.py` writes out JavaScript's whitespace set (`WS`) and uses it for trimming, the email pattern and the website path; both sides use `[0-9]` for the port. New cases in `test-data/validation-examples.json`, run by both sides, and `test_validators.py`.
6. The activity form reset itself when the contacts or deals list first arrived, wiping anything typed before then. *Fixed:* `ActivityForm.tsx` fills the whole form only when it opens; when a list arrives it puts back just the contact and deal, and only if they haven't been changed; `ActivityForm.test.tsx`.

Smaller points:

7. `/contacts?status=foo` showed "0 of 50 contacts" with no filter chip highlighted, and `/deals?stage=foo` the same. *Fixed:* an unknown status shows All, an unknown stage shows All open (`ContactsPage.tsx`, `DealsPage.tsx`).
8. Queries were cached for 30 seconds, so a screen opened within 30 seconds of its last load could show rows from before an `npm run seed` run in another terminal (R1.3). *Fixed:* `staleTime: 0` in `shared/api.ts`; a screen shows its cache at once and reloads as it opens. Covered by the full e2e run rather than a new test.
9. R10.1: the win rate counted the 12 calendar-month buckets (about 11 months early in a month), not deals closed in the last 12 months. *Fixed:* `_closed_in_last_year` in `dashboard.py` counts a rolling year; the charts keep their calendar months; `test_dashboard.py`.
10. The review said the Host-header check reduced `[::1]:8000` to `[`. *Not a bug:* the installed Starlette parses IPv6 hosts correctly, so `[::1]` already matched. `test_startup.py` now checks it.

## Checks harness (2026-12-27, branch `harness`)

`npm run check` runs Prettier, ESLint (TypeScript, React Hooks and accessibility rules, complexity at most 15) and tsc for the frontend, ruff format, ruff check (its defaults plus C901 at 15) and ty for the backend, gitleaks, and `npm test` with at least 80% unit coverage; `npm run check:quick` leaves out the end-to-end tests, and `npm run format` fixes the formatting. No rule is weakened, and the code has no lint or type suppressions: the seven old `eslint-disable` and two `noqa` comments are gone.

- Hooks: a lefthook pre-commit hook formats the staged files and re-stages them, then runs lint, types and gitleaks (no tests). Claude Code hooks run `npm run check:quick` when Claude finishes a turn, block once on a failure and then let it stop (`stop_hook_active`), and block edits to `.env`. Each was tested: throwaway commits for formatting, ESLint, tsc, ruff, ty and gitleaks; piped inputs and a live Write for `.env`; a passing and a failing run for the Stop hook.
- Coverage was 40% for the frontend: 26 new Vitest files test the screens through a fake backend (`src/test-utils.tsx`). Now about 99.8% frontend and 99% backend (Vitest 513, pytest 250, Playwright 73).
- Fixes the checks led to: the dialog's focus return no longer reads a ref during render; the deal, activity and lost-reason forms mount when they open instead of resetting in effects; `DealForm`, `OrganizationPage`, `keyboard.ts` and `seed.build` are split into smaller functions (sample data byte-identical); a pipeline card opens its deal through its name link stretched over the card, not a click handler on a `div`; the backend's optional results and seed rows are typed; the e2e tests have no `any`.
- TanStack Table is upgraded from v8 to v9 (`useTable` with only the sorting feature), because the React Hooks rules can't check v8's `useReactTable`.
- Bug found by the new tests: sorting contacts by phone put the contacts with no phone first. *Fixed:* `ContactsPage.tsx`; `ContactsPage.test.tsx`.
- Tool versions: ESLint 9, because `eslint-plugin-jsx-a11y` doesn't support 10 yet; typescript-eslint uses TypeScript 6.0 installed at the root, because it doesn't support TypeScript 7, while tsc for the frontend stays on 7.
- `e2e/` is linted and formatted but not type-checked: it has no tsconfig, and under strict mode it has about 110 possibly-undefined errors.

## Deviations from the spec and plan

- Badge tints are 9%, not 18% (spec updated).
- Pipeline cards, column headers, the funnel and global search show compact money (R12.5 and concern 27).
- `GET /api/activities/{id}` exists although the spec doesn't list it. Only backend tests use it; the edit form fills itself from the timeline entry.
- Extras not in the spec's API table: a Host-header check (`TrustedHostMiddleware`, localhost only), `PATCH /api/activities/{id}/follow-up` answers 422 for an activity with no follow-up date, and a failed first-start seed removes the new database file.
- The board component is `PipelineBoard.tsx`, because `Board.tsx` and `board.ts` differ only in case.
- The dashboard revenue line is Sea Green, as the visual design says; Won is Midnight and Lost is Slate in the bars and funnel.

## Not done, or only partly checked

- Windows was not tried (no machine), and nobody has cloned the repo fresh and run `npm run dev` on a clean machine.
- Contrast was checked by `contrast.test.ts` for badges and text tokens, not for every colour in the charts (Slate bars are under 3:1 on white, so the legend and a hidden data table carry the meaning).
- The by-eye walk-through covered the dashboard, board (mid-drag), a deal page, an organization page, the deals table, and the 1024px screenshots; other screens were checked by the tests rather than a full manual pass.

## Next

Nothing is planned. If you want to take it further: a fresh-clone run on another machine, and a full manual pass.
