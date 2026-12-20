# Testing

This file describes what's tested in 717rec, the coverage targets we're aiming
for, and what's intentionally left out. It is meant to be skimmable — not a
full testing guide.

## How to run tests

```bash
npm test              # run the full suite once
npm run test:file -- <path>  # run a single test file (agent-safe; injects node_modules/.bin into PATH)
npm run test:debug    # serial + verbose test run (10m timeout) for diagnosing slow or stuck test files
npm run test:watch    # re-run on file changes (while you're coding)
npm run test:coverage # fast gate: parallel forked workers + lightweight reporters (text + json-summary)
npm run test:coverage:serial # slow single-worker fallback for diagnosing flaky parallel coverage runs
npm run test:coverage:full # deep local diagnostics: includes HTML artifact at coverage/index.html
npm run test:coverage:refresh-docs # run coverage and auto-sync baseline metrics in this doc
npm run test:coverage:ci # fast parallel threshold enforcement (10m timeout); local equivalent of the CI gate
npm run test:coverage:deepsource # CI PR gate: enforces thresholds and emits LCOV @ coverage/deepsource/lcov.info (15m timeout)
npm run test:coverage:debug # serial + verbose coverage diagnostics (15m timeout)
npm run test:coverage:triage # bounded verbose coverage run with timestamped triage log
```

Single source of truth: script values in `package.json` are authoritative; this document should mirror those exact script definitions.

After `test:coverage:full`, open `coverage/index.html` in a browser to see
per-file percentages with line-by-line highlighting.

## End-to-end tests (Playwright)

E2E specs live in `e2e/` (separate from Vitest, which only picks up
`__tests__/` and `tests/` folders). There are currently eleven specs:

| Spec                            | What it checks                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `smoke.spec.ts`                 | App loads; main shell and primary navigation render                                                                                                                                                                                                                                                                                                                   |
| `score-submission.spec.ts`      | Public score-submission workflow in the browser                                                                                                                                                                                                                                                                                                                       |
| `admin-access.spec.ts`          | Admin route gating for admin vs non-admin users                                                                                                                                                                                                                                                                                                                       |
| `admin-mass-score.spec.ts`      | Admin mass score entry flow                                                                                                                                                                                                                                                                                                                                           |
| `playoff-bracket.spec.ts`       | Bracket advances semifinal winners into the final and crowns a champion                                                                                                                                                                                                                                                                                               |
| `a11y.spec.ts`                  | axe WCAG 2 A/AA scan of six public routes (blocking step in CI's `browser` job)                                                                                                                                                                                                                                                                                       |
| `admin-confirmations.spec.ts`   | Destructive admin actions ask first: deleting a contact request or a notification, removing a Challonge fallback bracket, changing a team's division                                                                                                                                                                                                                  |
| `navigation-scroll.spec.ts`     | A linked page opens at the top; scroll resets going forward but is restored going back                                                                                                                                                                                                                                                                                |
| `toast-messages.spec.ts`        | Three toasts stack rather than replacing one another; a failed write shows the edge function's own reason, never supabase-js's placeholder                                                                                                                                                                                                                            |
| `offline.spec.ts`               | Offline banner appears when the connection drops, an in-app navigation to an undownloaded page keeps the header and shows the recovery screen, and the page loads itself on reconnect                                                                                                                                                                                 |
| `reliable-interactions.spec.ts` | Against a made-up league (`e2e/helpers/leagueMocks.ts`): a Home section that fails its first load offers Try again and recovers; Back from a team page restores the Schedule night, filter, open time group, scroll and focus, and the Standings sort and scroll; a failed Schedule refresh keeps the matches; a live save whose reply is lost shows the saved result |
| `real-backend.spec.ts`          | Optional live Supabase golden path: logs in, views the schedule, submits a score for a seeded pending match, and verifies the submission row in `score_submissions`; skipped unless `E2E_SUPABASE_URL`, `E2E_SUPABASE_ANON_KEY`, `E2E_SUPABASE_SERVICE_ROLE_KEY`, `E2E_TEST_USER_EMAIL`, and `E2E_TEST_USER_PASSWORD` are set                                         |

**Honest caveat:** most specs intercept and mock all Supabase network calls
(`page.route`) — they exercise the real UI in a real browser, but against
canned data, not a live backend or real RLS policies. They are best thought
of as browser-level integration tests. `real-backend.spec.ts` is the exception:
it uses a live Supabase backend, service-role setup/cleanup, and a real test
login when its required `E2E_SUPABASE_*` and `E2E_TEST_USER_*` environment
variables are configured. Anything outside that golden path that depends on
actual database behavior still needs the manual checks below.

```bash
npm ci                # install the exact npm dependencies from package-lock.json
npm run e2e:install   # one-time: install Chromium + OS deps for Playwright
npm run e2e           # run the smoke suite (auto-starts `npm run dev` on :8080)
npm run e2e:ui        # interactive UI mode for authoring/debugging
npm run e2e:report    # open the last HTML report
```

Local E2E setup checklist:

1. Run `npm ci` from the repo root. Do not use pnpm or yarn; this repo's
   lockfile and scripts are npm-based.
2. Run `npm run e2e:install` before the first E2E run and after Playwright
   version bumps. The script installs Playwright's pinned Chromium build plus
   required Linux packages via `playwright install --with-deps chromium`.
3. If browser installation fails behind a corporate proxy or sandbox allowlist,
   allow access to the Playwright browser CDN or configure an approved
   `PLAYWRIGHT_DOWNLOAD_HOST`, then rerun `npm run e2e:install`. As a local-only
   escape hatch for locked-down sandboxes, install an approved Chrome/Chromium
   binary and run E2E with
   `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/path/to/chrome npm run e2e`; do not
   use that override in CI unless the workflow also installs that exact browser
   first.
4. Run `npm run e2e`. Playwright reuses an already-running dev server locally;
   otherwise it auto-starts `npm run dev` on port 8080.

In CI, the `browser` job in `.github/workflows/ci.yml` runs `npm ci`, then
`npm run e2e:install`, and only then `npm run e2e`, so browser installation is
validated before tests start. Artifacts (HTML report, traces, screenshots) are
written to `playwright-report/` and `test-results/` and are gitignored.

### CI status: blocking

The Playwright smoke suite runs in the `browser` job of
`.github/workflows/ci.yml` on every PR with no `continue-on-error`, so a
failing spec fails the job. (Before the CI consolidation the suite lived in a
separate workflow marked non-blocking; that escape hatch is gone.)

The axe a11y scan (`e2e/a11y.spec.ts`) runs as a **blocking** step in the same
`browser` job.

## Coverage troubleshooting (hangs/timeouts)

If coverage appears to hang in CI/Codex, start with the dedicated triage command first:

```bash
npm run test:coverage:triage
```

This command runs a bounded verbose coverage pass and writes a timestamped log to `logs/coverage-triage/coverage-triage-<UTC timestamp>.log`.

After triage logging, use this quick follow-up sequence as needed:

```bash
timeout 10m npm run test:coverage
timeout 10m npm test
timeout 10m env CI=true npx vitest run --coverage --reporter=verbose
timeout 10m env CI=true npx vitest run --coverage --maxWorkers=1
```

Interpretation:

- If `npm test` passes but coverage times out, the issue is coverage-only.
- Use `--reporter=verbose` to see the last completed suite before the stall.
- The default `test:coverage` runs in fast parallel mode (`VITEST_FAST_COVERAGE=1` → forked workers). If parallelism appears unstable, fall back to `npm run test:coverage:serial` to confirm before changing CI defaults.

### Bisecting a hang to a single file

When coverage keeps hanging, run this sequence exactly to narrow down the
culprit without guesswork:

1. **Confirm hang in deterministic mode**
   ```sh
   npm run test:coverage:debug
   ```
2. **Run focused subset (services/hooks/utils)**
   ```sh
   npm run test:coverage:debug:subset
   ```
3. **Bisect by directory with file-pattern execution**
   ```sh
   npm run test:coverage:debug -- "src/services/**/{__tests__,tests}/**/*.{test,spec}.{ts,tsx}"
   npm run test:coverage:debug -- "src/hooks/**/{__tests__,tests}/**/*.{test,spec}.{ts,tsx}"
   npm run test:coverage:debug -- "src/utils/**/{__tests__,tests}/**/*.{test,spec}.{ts,tsx}"
   ```
4. **Narrow to one package/folder**
   ```sh
   npm run test:coverage:debug -- "src/services/<area>/**/{__tests__,tests}/**/*.{test,spec}.{ts,tsx}"
   ```
5. **Narrow to one file**
   ```sh
   npm run test:coverage:debug -- "src/services/<area>/tests/<name>.test.ts"
   ```

If a directory keeps hanging, temporarily tighten `test.include` in
`vitest.config.ts` to only that directory's globs, then rerun
`npm run test:coverage:debug`. Keep shrinking the include globs until a single
culprit spec is identified, then restore the broader include patterns after
fixing the test.

## Troubleshooting agent shells (Codex / Claude Code)

If you see either of these errors when an AI agent tries to run a single test file:

- `sh: 1: vitest: not found` — the shell doesn't have `node_modules/.bin` on `PATH`.
- `pnpm: command not found` / "toolchain path issue" — this repo uses **npm**, not pnpm.

Use one of these instead (all reliably resolve the local vitest binary):

```bash
npm run test:file -- src/components/foo/__tests__/Foo.test.tsx
npx vitest run src/components/foo/__tests__/Foo.test.tsx
./node_modules/.bin/vitest run src/components/foo/__tests__/Foo.test.tsx
```

Do not use `pnpm` or `yarn` — neither is installed.

## Current baseline

Last measured: 2026-11-22.

| Metric     | Covered |
| ---------- | ------- |
| Lines      | 91.72%  |
| Statements | 90.17%  |
| Functions  | 89.97%  |
| Branches   | 81.48%  |

Measured from a full passing run on 2026-11-22: 886 test files / 8,542 tests (15 of
them expected-fail cases).

The component layer sits at about 92% lines and the service layer at about 95%
(summed from the 2026-11-22 coverage report). The logic-heavy
areas (utils, scheduling, rankings, career math) are in similar shape. See the
per-area table below. `src/components/**` and `src/pages/**` have their own
enforced floors, so the component layer can no longer regress silently behind
the global aggregate.

Full baseline output is saved to `coverage-baseline.txt` at the repo root.

This baseline exists to prevent future changes from silently lowering
confidence, not to claim the app is comprehensively tested. It is not.

### Automated vs manual confidence

Be precise about which kind of confidence a claim rests on:

- **Verified by automated tests (runs on every PR):** services/data-access
  layer, ranking/career/prediction/playoff math, scheduling algorithms,
  bracket seeding, error handling, and a sample of hooks, pages, and admin
  components. The axe accessibility scan of public routes is also a blocking
  automated gate.
- **Automated in a real browser (blocking since the CI consolidation):** the
  Playwright suite in `e2e/` (smoke, score submission, admin access, mass
  score entry, playoff bracket) plus the axe a11y scan run in the `browser`
  job of `.github/workflows/ci.yml` on every PR, and failures fail the job.
  These specs mock all Supabase traffic (`page.route`), so they exercise the
  real UI against canned data, not a live backend or real RLS.
  `real-backend.spec.ts` is the one live-backend spec, but it is **not
  currently run in CI** — `ci.yml` has no `e2e-real-backend` job. It runs only
  locally/manually when the `E2E_SUPABASE_*` and `E2E_TEST_USER_*` variables
  are set (`npx playwright test --project=real-backend`). Wiring it back into
  CI is described in the archived 2026-07 review brief
  `docs/audits/archive/quality-review-2026-07/briefs/PR-03-make-soft-ci-gates-honest.md`
  (the review is archived; the CI job is still not wired).
- **Automated at the database layer (advisory, path-filtered):** when
  `supabase/**` changes, `supabase-ci.yml` applies every migration and runs
  the SQL smoke tests under `supabase/tests/` (e.g. finalize standings,
  score-submission dedupe, counter drift) plus the Deno edge-function tests
  under `supabase/functions/`. These are real automated checks, but they run
  only on database-touching PRs, are advisory (non-required), and do not cover
  every RLS policy, RPC, or trigger.
- **Manual only — no automated coverage:** broad RLS-policy enforcement across
  all tables and RPCs, real authentication against Supabase, image
  upload/storage, realtime subscriptions, and most of the visual component
  layer. The JS/Vitest suite never touches the database. Confidence here comes
  from the manual checks documented below.

## Coverage threshold policy (enforced)

Vitest coverage thresholds are now enforced in CI and locally via
`npm run test:coverage` (fast gate) or `npm run test:coverage:full` (deep local diagnostics).

### Stage 2 (active now): no regression at the global level

Global thresholds in `vitest.config.ts` are pinned a few points below the
current baseline:

- Lines: **67%**
- Statements: **65%**
- Functions: **61%**
- Branches: **55%**

If a PR drops any global metric below those numbers, the coverage job fails.

The global set covers **every** file in the coverage scope, including files
that a folder glob below also matches. Vitest does not subtract glob-matched
files from the global set, so folder floors add protection rather than carve
holes in the global one.

The PR gate (`npm run test:coverage:deepsource`, run in the `deepsource-coverage`
CI job) measures the same full `src/**` scope as local coverage, including
components and pages. Numbers in `vitest.config.ts` are authoritative; if this
doc and the config disagree, the config wins and this doc needs a sync.

### Stage 2 (active now): folder thresholds

These floors sit ~3 points below the 2026-08-11 measured coverage for each
area, so they catch regressions without blocking normal work:

| Folder glob                                | Lines | Statements | Functions | Branches |
| ------------------------------------------ | ----- | ---------- | --------- | -------- |
| `src/services/**`                          | 86%   | 83%        | 87%       | 70%      |
| `src/services/brackets/viewer/**`          | 82%   | 81%        | 82%       | 63%      |
| `src/hooks/**`                             | 59%   | 57%        | 52%       | 45%      |
| `src/hooks/auth/**`                        | 69%   | 67%        | 60%       | 55%      |
| `src/hooks/scheduling/**`                  | 61%   | 60%        | 62%       | 43%      |
| `src/components/**`                        | 58%   | 57%        | 55%       | 47%      |
| `src/components/admin/**`                  | 58%   | 57%        | 51%       | 47%      |
| `src/components/admin/live-corrections/**` | 91%   | 88%        | 81%       | 72%      |
| `src/pages/**`                             | 70%   | 70%        | 68%       | 62%      |
| `src/utils/**`                             | 77%   | 76%        | 76%       | 68%      |
| `src/utils/autoSchedule/**`                | 68%   | 67%        | 66%       | 54%      |
| `src/utils/autoSchedule/blossom/**`        | 60%   | 58%        | 56%       | 47%      |

Nested globs are cumulative, not exclusive. A file under
`src/hooks/scheduling/**` is also measured by `src/hooks/**` and by the global
set, so a narrow floor tightens an area without loosening the broader one.

These values are below current measured coverage for those areas and are meant
as a floor, not a final target.

### Stage 2 ratchet history

- **2026-08-11**: Ratchet, close the components/pages floor gap, and finish
  PR-09. Measured a full passing run (511 files / 3840 tests) and pinned every
  floor ~3 points under it. Global gates went 62/61/56/51 → **67/65/61/55**
  (lines/statements/functions/branches). Folder floors rose across the board —
  services 72→**86** lines, hooks 44→**59**, hooks/auth 66→**69**, utils
  67→**77**, autoSchedule 65→**68**, and `src/components/admin/**` 5→**58**
  (that floor had been left at a token 5% and no longer reflected reality).
  Added five new floors: `src/components/**` and `src/pages/**` — the specific
  hole PR-09 called out, where component regressions previously only dented the
  global aggregate — plus `src/services/brackets/viewer/**`,
  `src/hooks/scheduling/**`, and `src/utils/autoSchedule/blossom/**`.

  This pass also closed PR-09's last open acceptance criterion. Live
  corrections had two entirely untested container files
  (`LiveCorrectionsSection`, `MatchCorrectionsPanel`) holding the folder at 45%
  lines against a ≥60% bar; both gained suites, lifting the folder to **94%**
  lines and its floor 40→**91**. The `EditRoundDialog` remote-change clobber
  that PR-09 named by hand was also **fixed** — a realtime refetch of the round
  being edited no longer discards the admin's unsaved input — with regression
  tests covering same-round refetch, different-round reset, and reopen. This is
  the only product change in the ratchet.

- **2026-07-02**: Documentation audit. Re-synced this doc with reality: the
  late-June ratchets (below) had raised enforced thresholds without updating
  this file, the E2E section still claimed a single smoke spec (there are
  six), and the baseline table was one ratchet stale. No thresholds changed
  in this pass — docs only, plus removal of a dead `COVERAGE_CRITICAL_ONLY`
  env var from two package.json scripts (nothing reads it).
- **2026-06-25 → 06-30**: Two test-expansion ratchets ("add unit tests for 13
  hooks", "raise page + hook coverage") lifted global gates from 42/41/34/33
  to **49/48/41/39** (lines/statements/functions/branches) and hooks folder
  floors from 36/36/29/27 to **44/43/38/34**.
- **2026-06-24**: Refreshed the baseline from the latest passing fast coverage run
  (285 files / 2318 tests in 429.38s) and raised global plus high-risk folder
  floors by a small margin. The new gates remain below measured coverage and
  leave runtime stabilization work ahead of any larger Stage-3 ratchet.
- **2026-05-26**: First Stage-2 ratchet. Global gates raised from
  27.27/26.96/21.12/19.98 to 40/39/32/31; folder floors raised for services
  (45→70 lines), hooks (15→33 lines), and utils (50→64 lines). Added a
  regression suite for the playoff bracket-seeding algorithm
  (`src/services/__tests__/bracket-creator.test.ts`). The other named domains
  (scheduling, timeslots, blind draw) were already covered by existing suites.

### Stage 3 (next): tighten by domain

We will keep incrementing thresholds over time, focusing on:

1. `src/services/**`
2. `src/hooks/**`
3. key util domains (ranking, career, predictions, playoffs, scheduling)

Each threshold increase should happen in a dedicated PR with rationale in the
description and an updated table in this file. The broader (non-threshold)
improvement plan lives in the "Next ratchet plan" section at the end of this
document.

### Ownership expectations

- **PR author**: keep coverage at or above thresholds for touched code.
- **Area owners/reviewers**: ratchet thresholds upward when an area improves and
  stays stable; avoid additional threshold increases while the coverage runtime
  is still being actively tuned or investigated.
- **Maintainers**: keep `vitest.config.ts` thresholds and this policy in sync.
- **Everyone**: never lower thresholds just to merge unrelated work. If a drop is
  unavoidable (e.g., broad refactor), call it out explicitly in the PR and
  restore in follow-up work.

### Baseline generation note

To promote the latest passing coverage run to the repository baseline, run a
single command from the repo root:

```bash
npm run test:coverage:update-baseline
```

This command runs the fast coverage gate, replaces `coverage-baseline.txt` only
after that run succeeds, then reads `coverage/coverage-summary.json` and updates
the `## Current baseline` date + top-level metric rows in this file. If you
already have a fresh successful coverage run and only need to resync this doc,
run `npm run test:coverage:sync-docs`.

## Coverage by area

Line coverage snapshot by folder, measured 2026-08-11 from
`coverage/coverage-summary.json`. Targets are what we want each area to reach
over time; anything already above target is just "keep it green". The "Floor"
column is the enforced threshold from `vitest.config.ts` — blank means the
area has no floor of its own and is covered only by a parent glob and the
global gate.

| Area                                       | Lines today | Floor | Target | Notes                                           |
| ------------------------------------------ | ----------- | ----- | ------ | ----------------------------------------------- |
| `src/services/**`                          | 89%         | 86%   | 70%    | Data access layer — well above target           |
| `src/services/auth`                        | 100%        | —     | 70%    | On target                                       |
| `src/services/brackets/viewer`             | 86%         | 82%   | 70%    | New floor this ratchet                          |
| `src/hooks/**`                             | 62%         | 59%   | 60%    | React Query hooks wrapping services — at target |
| `src/hooks/matches`                        | 92%         | —     | 60%    | Well above target                               |
| `src/hooks/auth`                           | 72%         | 69%   | 60%    | Above target                                    |
| `src/hooks/scheduling`                     | 65%         | 61%   | 60%    | New floor this ratchet                          |
| `src/utils/**` (aggregate)                 | 81%         | 77%   | 85%    | Strong gains from logic-heavy utility tests     |
| `src/utils/career`                         | 89%         | —     | 85%    | On target                                       |
| `src/utils/rankingUtils`                   | 100%        | —     | 85%    | On target                                       |
| `src/utils/predictions`                    | 96%         | —     | 85%    | On target                                       |
| `src/utils/playoffs`                       | 100%        | —     | 85%    | On target                                       |
| `src/utils/auth`                           | 90%         | —     | 85%    | On target                                       |
| `src/utils/autoSchedule`                   | 72%         | 68%   | 85%    | Complex scheduling algorithms — gradual         |
| `src/utils/autoSchedule/dualBlock`         | 90%         | —     | 85%    | On target                                       |
| `src/utils/autoSchedule/blossom`           | 63%         | 60%   | 85%    | New floor; weakest autoSchedule sub-area        |
| `src/utils/scheduling/greedy`              | 86%         | —     | 85%    | On target                                       |
| `src/utils/colors`                         | 90%         | —     | 60%    | On target                                       |
| `src/utils/timezone`                       | 90%         | —     | 60%    | On target                                       |
| `src/utils/teamDetailsUtils`               | 92%         | —     | 60%    | On target                                       |
| `src/pages/**`                             | 73%         | 70%   | 40%    | New floor this ratchet — above target           |
| `src/components/**` (non-UI)               | 62%         | 58%   | 40%    | New floor this ratchet; still uneven by folder  |
| `src/components/admin/**`                  | 62%         | 58%   | 40%    | Floor raised from a token 5% to match reality   |
| `src/components/admin/live-corrections/**` | 94%         | 91%   | 60%    | Now above target — closed PR-09's last gap      |
| `src/types`                                | 100%        | —     | —      | Types only — no target                          |

This table is a manual snapshot and drifts as code lands. Only the top-level
baseline table above is auto-synced by `npm run test:coverage:sync-docs`; when
per-area numbers matter for a decision, recompute them from a fresh
`coverage/coverage-summary.json` rather than trusting this table.

## What's tested today

920 test files / 8,843 tests (15 of them expected-fail cases) as of 2026-12-11. The highlights by layer below are
from the 2026-08-11 run (511 test files / 3840 tests):

**Services (89% lines):** the data-access layer is the best-covered area.
Suites exist for `ProfileService`, `HeadToHeadService`, team fetch/create/
update, match read/write, the ranking services (career, persistence, current,
trends), the season services, `DivisionService`, `BlindDrawService`,
`RankingsCalculationService`, plus the brackets
subtree — `brackets/manager` (SQL storage, admin/rearrange services, utils),
`brackets/read`, `brackets/validation`, and `brackets/viewer` (86% lines:
adapter, match/participant transformers, label and source-node calculators).
Also covered: admin, auth, career, contact, insights, live-scoring, messages,
notifications, ops-health, profile, selectors, support, teams, timeslots.

**Hooks (62% lines):** ~40 top-level hook suites (admin access, auth form,
divisions, seasons, teams, timeslots, team rankings/details/matches, pending
matches/memberships, score submissions, ops health, power-score trends, and
more), plus subtree suites for `matches` (92% lines, incl. updates and
validation), `playoffs`, `live-scoring`, `brackets`, `auth` (72% lines),
`useAutoSchedule`, and `scheduling` (65% lines — dual-block scheduler and
scheduling helpers).

**Utils (81% lines):** ranking calculations (SOS, head-to-head, streaks,
win %, power score), career stats (match stats, playoff stats, sweep rate,
clutch rate, narratives, career SOS), predictions, playoffs, match utilities,
bracket validators/mappers, error handler, auto-schedule (blossom algorithm at
63% lines, dual-block metrics, validation, edge cases), greedy
scheduler (feasibility, constraints, rematch repair), colors, timezone,
team details/stats, `sanitizeReturnTo`.

**Pages (73% lines):** 20 of the 21 page components have suites — `Index`,
`Schedule`, `Stats`, `TeamsPage`, `TeamDetails`, `MyTeam`, `Playoffs`,
`LiveScoring`, `History`, `Compare`, `Insights`, `MessageBoard`, `Contact`,
`Help`, `Auth`, `ProfileSetup`, `AdminDashboard`, `NotificationsAdmin`,
`Timeslots`, and `NotFound`.

**Components (62% lines, uneven):** heaviest coverage in `admin` (48 suites —
mass-score-entry incl. delete/submit-sync/brackets-error paths, auto-schedule,
batch-matches, divisions, seasons, teams, timeslots, requests, scores, theme,
hero-cards, league-night-status, power-migration, participation,
challonge-fallback, live-corrections), `playoffs` (40), `stats` (28),
`schedule` (22), `message-board` (11), `live-scoring` (9), `teams` (8),
`home` (8), `history` (5), plus timeslots, notifications, insights, hero,
layout, help, a11y, navigation, and auth. Coverage is still uneven folder to
folder — the new `src/components/**` floor guards the aggregate, not each
subtree.

**Live corrections (94% lines):** the highest-risk admin surface — it edits and
deletes completed live-scoring rounds and changes game winners — is now covered
end to end. `LiveCorrectionsSection` covers season filtering, the loading /
error / empty states, match selection, and clearing it.
`MatchCorrectionsPanel` covers the game and round listing, the finalized-match
warning, the change-winner action appearing only for completed games, and the
wiring of all three mutations (round edit, round delete, winner change) through
`useAdminCorrections`. The dialogs themselves cover bag-math validation,
patch shape, and delete confirmation.

The `EditRoundDialog` remote-change clobber that PR-09 flagged as a known
waiver risk is **fixed**, not just documented. The reset effect keyed on the
`round` object, so it could not tell a genuinely different round from a
realtime refetch of the round already open — and every refetch wiped the
admin's unsaved typing mid-correction. It now tracks the loaded `round.id` and
reloads only when the dialog opens or a different round is selected. Three
tests hold the behavior in place: a same-round refetch keeps in-progress
edits, a different round still resets the form, and reopening the dialog
reloads stored values so an abandoned edit does not persist.

**Season workflow:** the season services in `src/services/seasons/` (incl. `partial_archive`, `finalize_playoffs`,
`activate_season_with_partial_archive`, `fetchPlayoffActiveSeason`),
`useSeasonMutations` (cache invalidation + error surfacing for the new RPCs),
`SeasonActivationDialog` (the "keep playoffs active" branch),
`SeasonFinalizePlayoffsDialog` (confirm / cancel / error paths).

See `__tests__/` folders next to the source for unit tests and the root
`tests/` folder for integration tests.

## What's intentionally excluded

Configured in `vitest.config.ts` under `test.coverage.exclude`:

- `src/components/ui/**` — shadcn/Radix UI primitives; tested upstream
- `src/integrations/supabase/types.ts` — auto-generated, do not edit
- Test files themselves (`*.test.ts(x)`, `*.spec.ts(x)`)
- `src/setupTests.ts` — test harness, not shipped code

## Raising coverage — rules of thumb

- **Prefer unit tests** for pure functions in `src/utils/**`. They're cheap
  and fast.
- **Services** should be mocked at the Supabase-client boundary. The
  "Service Template" in `CLAUDE.md` shows the shape.
- **Hooks**: use `@testing-library/react` with a wrapped TanStack Query
  client.
- **Components**: only cover non-trivial behavior — don't test that a button
  renders text.
- When adding a new service or util function, add its test in the same PR.

## CI enforcement

Coverage enforcement runs on pull requests via the `deepsource-coverage` job
in `.github/workflows/ci.yml`, which executes:

```bash
npm run test:coverage:deepsource
```

This command enforces a hard runtime cap (`timeout 15m`) and emits the LCOV
artifact at `coverage/deepsource/lcov.info` that the job uploads to DeepSource.
Because Vitest thresholds are configured in `vitest.config.ts`, that same job
fails automatically when any enforced global or folder threshold regresses.

Use `npm run test:coverage` for fast local/CI gating and
`npm run test:coverage:full` for deep local diagnostics with HTML output.

## PR baseline checklist

Before merging any PR, confirm:

- [ ] Unit/integration tests pass (`npm test` — CI runs this in the `quality` job of `ci.yml`)
- [ ] Typecheck passes (`npm run typecheck`)
- [ ] Build passes (`npm run build`)
- [ ] Coverage thresholds hold (`npm run test:coverage:ci` — enforced in CI)
- [ ] a11y scan passes (blocking CI gate)
- [ ] Critical user flows manually checked when the change touches them
      (home page, schedule, standings, teams)
- [ ] Admin score submission flow checked when score/match logic changed
- [ ] Bracket/playoff flow checked when bracket, seeding, or playoff code
      changed
- [ ] Supabase migration / RLS / RPC changes reviewed extra carefully — the
      only automated coverage is the advisory, path-filtered `supabase-ci.yml`
      (migrations apply + SQL smoke tests + Deno edge-function tests), which does
      not exercise every RLS policy or RPC, so run the relevant manual checks below
- [ ] No new `any` usage unless justified in the PR description
- [ ] No docs claiming test coverage that does not exist — if you touch
      thresholds or add/remove suites, update this file in the same PR

## Manual QA expectations

Some things can only be validated by a human clicking through the app,
because only the optional `real-backend` spec exercises a live backend
(and it covers a single golden-path login/score-submission flow):

- **Every release-worthy change:** load the home page, schedule, standings,
  and teams pages on desktop and mobile widths; confirm no blank sections or
  console errors.
- **Score/match changes:** submit a score as admin (single and mass entry)
  and confirm standings and team records update.
- **Playoff changes:** open an active bracket, advance a match, and confirm
  the bracket redraws correctly through the final round.
- **Database changes (migrations, RLS, RPCs, triggers):** run the relevant
  staging checks — see "Manual checks: overlapping seasons" below for the
  season-workflow example. There is no automated safety net here.
- **Auth changes:** log in/out with a real account, confirm admin routes stay
  blocked for non-admins.

When you complete manual QA for a PR, say so in the PR description ("manually
verified X and Y") so reviewers know which confidence is human-verified
rather than assumed.

## Manual checks: overlapping seasons

The three new Postgres RPCs and the `ensure_single_playoffs_active_season`
trigger run inside the database and aren't covered by the JS test suite. After
any change touching `supabase/migrations/*playoffs_active*` or the season
RPC wrappers in `src/services/seasons/`, run this 4-step smoke check in a staging environment:

1. **Plain activation**: activate a season normally (checkbox unchecked). Old
   season flips to `is_active=false`; new season flips to `is_active=true`. No
   `playoffs_active` flags should be set.
2. **Activate with partial archive**: activate a new season with the "Keep
   playoffs active" checkbox **checked**. Old season:
   `is_active=false, playoffs_active=true`; its completed regular-season
   matches move to `matches_archive`; team win/loss counters reset.
3. **Trigger guard**: in SQL, manually try
   `UPDATE seasons SET playoffs_active = true WHERE id = '<some other season>';`
   while another season already has `playoffs_active=true`. The trigger should
   flip the previous season's flag to `false` so only one row is true.
4. **Finalize playoffs**: from Season Management, click "Finalize Playoffs" on
   the partial-archived season. It should flip to
   `is_active=false, is_archived=true, playoffs_active=false`, snapshot team
   details, and award champion badges in the relevant divisions.

## Next ratchet plan

Realistic next improvements, in tiers. Each tier should be fully true before
moving to the next; don't skip ahead and claim higher-tier confidence.

### Tier 1 — Minimum protection (where we are today)

Already in place and enforced:

- Typecheck must pass (CI: `quality` job in `ci.yml`)
- Build must pass (CI: `build-size` job in `ci.yml`)
- Existing tests must pass (CI: `quality` job in `ci.yml`)
- Coverage floors enforced globally and on services, hooks, utils, components,
  and pages (CI: `deepsource-coverage` job in `ci.yml`)
- a11y scan blocking on public routes (CI: `browser` job in `ci.yml`)
- Manual smoke expectations documented (this file)

### Tier 2 — Core app confidence (mostly done as of 2026-07-06)

- ~~Extend tests for score submission logic~~ **Done.** All seven
  `src/components/admin/mass-score-entry/hooks/` files have suites,
  including game-wins submission via `useMatchScores`.
- ~~Extend to standings display components / pull rankingUtils above 85%~~
  **Done.** `src/components/stats/**` gained suites (rank/, containers/,
  hooks, career table, HeadToHeadRecords, OpponentHistoryModal), and
  `src/utils/rankingUtils/` sits well above its 85% target after the
  2026-07 dead-code cleanup removed untested orphans and equal-score
  tiebreaker tests were added.
- ~~Match completion/winner handling at the hook level~~ **Done.** Every
  hook and util in `src/hooks/matches` has a suite.
- ~~Playoff viewer/renderer regression tests~~ **Done.** All three
  `src/components/playoffs/viewer/` files are tested.
- ~~Make the Playwright E2E workflow a blocking gate~~ **Done.** The CI
  consolidation moved the smoke suite into the `browser` job of `ci.yml`
  with no `continue-on-error`, so E2E failures now fail the job.

### Tier 3 — Higher confidence (later)

- ~~Component tests for the remaining admin flows~~ **Largely done
  (2026-07-06).** Divisions (DivisionsTab, DivisionRow,
  CreateDivisionDialog, useDivisionMutations), timeslots (TimeslotsTab,
  useTimeslots/useTimeslotQuery — useTimeslotMutation already had a suite),
  and requests (RequestsTab, useTeamRequests) are now covered.
- Integration tests against mocked Supabase data for multi-step admin
  workflows (season rollover, blind draw)
- E2E smoke coverage for public schedule, standings, teams, and admin score
  entry against a seeded staging backend (today's E2E mocks all network
  traffic, so RLS and RPC behavior is never exercised)
- Automated checks for database code (pgTAP or a scripted staging smoke) so
  the "manual only" list above starts shrinking
