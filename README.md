# 717REC

717REC is the league management app for a recreational cornhole league in
Lancaster, PA. It runs the full season lifecycle: teams and rosters, weekly
match scheduling (including auto-scheduling), score submission and admin
score entry, standings and power rankings, playoff brackets, and season
history — plus an admin dashboard for managing all of it.

The project started on [Lovable](https://lovable.dev/projects/71485458-eece-4db2-a818-0dbc3e38e42e)
and can still be edited there; changes made via Lovable are committed back to
this repo automatically.

## Tech stack

- **Frontend**: React 19 + TypeScript + Vite, styled with Tailwind CSS + shadcn/ui
- **Backend**: Supabase (PostgreSQL, Auth, Realtime, Edge Functions)
- **Server state**: TanStack Query v5
- **Playoff brackets**: [`brackets-manager`](https://github.com/Drarig29/brackets-manager.js)
- **Tests**: Vitest + Testing Library (unit/integration), Playwright (browser E2E)

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full picture: project
structure, routing, data flow, and the service-layer rules.

## Getting started

Requires Node.js 24 (pinned in `.nvmrc`) and npm. Day-to-day development and CI are npm-based —
`npm ci` installs from `package-lock.json`, and `.npmrc` sets
`legacy-peer-deps=true`. Do not use pnpm or yarn.

Two further lockfiles are tracked on purpose:

- `deno.lock` — Supabase edge functions.
- `bun.lock` — **the hosted deploy build runs `bun install --frozen-lockfile`.**
  Adding or removing a dependency must update this too, or the deploy fails with
  "lockfile had changes, but lockfile is frozen" even though every local check
  passes. After `npm install <pkg>`, run `bun install --lockfile-only`.

```sh
git clone <repo-url>
cd 717rec
npm ci          # install exact dependencies from package-lock.json
npm run dev     # start the Vite dev server on http://localhost:8080
```

## Environment setup

Copy `.env.example` to `.env` and fill in the values from your Supabase
project (Dashboard → Project Settings → API). All variables prefixed with
`VITE_` are publishable/browser-safe — access control is enforced by Supabase
Row Level Security. **Never** put a `service_role` key in a `VITE_*` variable
or any frontend `.env` file. See [`docs/SECRETS.md`](docs/SECRETS.md) for the
full guide and what to do if a secret is accidentally committed.

Every pull request runs [Gitleaks](https://github.com/gitleaks/gitleaks)
secret scanning (the `gitleaks` job in `.github/workflows/security.yml`).
Commits that contain API keys or Supabase `service_role` JWTs will fail CI;
tune `.gitleaks.toml` if you hit a false positive.

## Testing

```sh
npm test                 # full Vitest suite
npm run test:coverage    # fast coverage gate (parallel workers)
npm run e2e              # Playwright browser suite
```

[`TESTING.md`](TESTING.md) is the single source of truth for everything else:
the full command list, the coverage baseline and threshold policy, E2E setup,
manual QA expectations, and the coverage hang triage playbook.

## Continuous integration

GitHub Actions workflows live in `.github/workflows/` (the opt-in `factory-issue.yml` is described in [`factory/README.md`](factory/README.md)):

| Workflow             | File              | What it runs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CI                   | `ci.yml`          | `quality`: lint, typecheck, full test suite, knip dead-code check. `deepsource-coverage`: generate LCOV coverage, enforce thresholds, report to DeepSource. `build-size`: production build + bundle-size budgets. `browser`: Playwright smoke tests, blocking axe a11y scan, Lighthouse (error-level assertions). `react-doctor`: React best-practice scan. (No `e2e-real-backend` job today — the live-backend spec runs locally only; see [`docs/E2E_REAL_BACKEND.md`](docs/E2E_REAL_BACKEND.md).) |
| Security             | `security.yml`    | `audit`: npm audit. `committed-env-files`: fails if local `.env` files are tracked. `gitleaks`: secret scan on PRs, pushes to main, and a weekly cron.                                                                                                                                                                                                                                                                                                                                               |
| Supabase CI          | `supabase-ci.yml` | `db-lint`: `supabase db lint`. `db-apply-and-smoke`: apply migrations + SQL smoke tests. `edge-function-tests`: edge-function Deno tests.                                                                                                                                                                                                                                                                                                                                                            |
| Summarize new issues | `summary.yml`     | Posts an AI-generated summary comment on newly opened GitHub issues.                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### Bundle-size budgets

`.size-limit.json` holds three, all enforced by the `build-size` job:

- **Main entry (index)** — 155 KB gzipped. This guards the entry chunk's own
  code, the part visitors download first. It is not the whole first paint: the
  `vendor-*` chunks are not counted, and since Vite 8 the code the entry shares
  with lazy pages sits in its own small chunks that `index.html` preloads
  (about 290 KB gzipped in total at the Vite 8 upgrade). Note that the glob also
  catches any lazy chunk Rolldown happens to name `index-*.js` after its
  package's own entry file, which is why `vite.config.ts` gives `html-to-image`
  its own `vendor-html-to-image` code-splitting group. `canvas-confetti`
  (`vendor-canvas-confetti`) is named the same way.
- **All JS chunks** — 1450 KB gzipped. This counts _every_ chunk except the
  lazy Excel export, including admin-only lazy ones no visitor ever downloads,
  so it grows whenever the admin console does. Raised from 1200 KB to 1250 KB
  when the Weekly Content Pack landed (an admin section, a public recap page and
  `html-to-image`, ~23 KB gzipped, none of it on the first-paint path), then to
  1300 KB, then to 1310 KB (2026-12-02: `main` sat exactly on 1300 KB, so any
  refactor that added a few bytes failed), then to 1320 KB (2026-12-09: the
  paper badge stamps and seals added ~2.4 KB; Doug chose to raise it), then to
  1330 KB (2026-12-23: the offseason edition of Insights, a lazy chunk), then to
  1335 KB (2026-12-23: the last five design-audit rows, ~1.1 KB), then to 1340 KB
  (2026-12-24: the five points of design audit 1921, ~4.3 KB), then to 1345 KB
  (2026-12-26: the points of design audit 1923, ~4.6 KB), then to 1350 KB
  (2026-12-26: the points of design audit 1932; the build was 83 bytes over),
  then to 1355 KB (2026-12-27: the match-night ticket and the playoff card, ~4.3 KB),
  then to 1360 KB (2026-12-28: the steady score entry and the Insights lead, ~3 KB),
  then to 1370 KB (2026-12-28: the team season card, ~10 KB in chunks that load only with its link),
  then to 1450 KB (2026-12-28: `html-to-image` 2, whose lazy chunk went from ~5 KB to ~93 KB; it loads
  only when someone makes a picture, and Doug chose to take the update).
- **Excel export chunk** — 290 KB gzipped. The lazy `vendor-exceljs-*` chunk
  that loads on demand when an admin clicks Export in the matchup exporter;
  budgeted on its own so the admin-only exceljs dependency does not count
  against the rest.

Lighthouse audits four pages of the built app: home, `/schedule`, `/stats` and
one team page (Cuzzo's Clinic). `tools/verify-lighthouse-pages.mjs` then fails
the job if any report ended on a different path. The report does not hold the
page text, so `e2e/lighthouse-pages.spec.ts` (in the smoke step) opens the same
pages in a browser, with Supabase stubbed, and fails if one shows the "Missed
the board" not-found screen or "Team Not Found" instead of its own heading.
Lighthouse assertions (`lighthouserc.json`) are error-level and fail the
`browser` job when breached: performance ≥ 0.25, accessibility ≥ 0.90,
best-practices ≥ 0.85, SEO ≥ 0.90. Lighthouse runs three times and the
assertion uses the best run (LHCI's default aggregation), because single-run
performance scores on shared CI runners are noisy — recent runs on `main`
measured 0.30–0.51. The floor catches real regressions, not runner noise;
raise it if measured scores improve.

## Deployment

Production deploys go through **Lovable Publish** (open the
[Lovable project](https://lovable.dev/projects/71485458-eece-4db2-a818-0dbc3e38e42e)
and click Share → Publish); the published SPA is served through Cloudflare,
with HTTP security headers defined in [`public/_headers`](public/_headers).
For governed releases (versioning, tags, deployment checklist, rollback
steps), use the runbook in
[`docs/RELEASE_AND_DEPLOYMENT.md`](docs/RELEASE_AND_DEPLOYMENT.md).

A custom domain can be connected in Lovable under Project → Settings →
Domains ([guide](https://docs.lovable.dev/tips-tricks/custom-domain#step-by-step-guide)).

## Documentation map

| Doc                                                          | What's in it                                                                                                                                                                                                                 |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`ARCHITECTURE.md`](ARCHITECTURE.md)                         | Stack, project structure, routing, data flow, service-layer rules                                                                                                                                                            |
| [`TESTING.md`](TESTING.md)                                   | Test commands, coverage baseline and thresholds, E2E setup, manual QA checklists                                                                                                                                             |
| [`CLAUDE.md`](CLAUDE.md)                                     | Working agreements for AI agents (and humans): architecture rules, service template, test-running notes                                                                                                                      |
| [`docs/PRODUCTION_SETTINGS.md`](docs/PRODUCTION_SETTINGS.md) | Checked baseline of every out-of-repo dashboard setting (expected value + last-verified date): auth, backups, API/RLS, edge secrets, cron, hosting                                                                           |
| [`docs/OPERATIONS.md`](docs/OPERATIONS.md)                   | League-night incident playbook, recovery + standings reconciliation, and the merge gate                                                                                                                                      |
| [`docs/product-description/`](docs/product-description/)     | What the app does **for the user**, feature by feature: 58 prose documents on one skeleton, hand-verification checklists, and a triaged list of suspected defects. Start at its [README](docs/product-description/README.md) |
| [`docs/`](docs/)                                             | Deep dives: secrets handling, release runbook, Supabase CI, RLS notes, bracket schema, past audits                                                                                                                           |
