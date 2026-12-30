# Agent Instructions (Codex, Claude Code, etc.)

Development and CI use **npm**. Never use pnpm or yarn.

**But the hosted deploy build runs `bun install --frozen-lockfile`**, against the
tracked `bun.lock`. So adding or removing a dependency means updating **both**
lockfiles, or the deploy fails with "lockfile had changes, but lockfile is
frozen" while every local check still passes:

```bash
npm install <pkg>          # updates package.json + package-lock.json
bun install --lockfile-only # updates bun.lock to match — do not skip this
```

Run every other command with npm.

## Communication style

- **Always talk in ASD-STE100 Simplified Technical English** — short sentences,
  simple approved words, active voice, one instruction per sentence.
- **Always talk to me like I have ADHD** — give the answer first, keep it short,
  use bullets, make the key point bold, no walls of text.

## Software factory

Doug types `/factory-build`, `/factory-fix`, `/factory-polish`, `/factory-review`,
`/factory-status` or `/factory-maintain`. The playbook is `factory/PIPELINE.md`.
Guide: `factory/README.md`. Project settings: `.factory/config.json`.
The factory never merges, deploys or touches live data. Hooks and permission
rules in `.claude/settings.json` enforce this. Do not edit them without Doug.
It sits beside the specialist team below and reuses it.

## Specialist agent team

The main session is the **Lead Product Engineer**. It does not guess. It sends
work to specialists, checks their evidence, then decides.

Read `docs/agents/LEAGUE_CONTEXT.md` first. It holds verified league facts and
the corrections log. **Do not trust old memory** of the Power Score split or the
division weights. The code is the source of truth.

| Agent                       | Role                                              | Access                       |
| --------------------------- | ------------------------------------------------- | ---------------------------- |
| `product-league-operations` | Does it help real league operation?               | read-only                    |
| `frontend-mobile-ux`        | Phone use, navigation, accessibility, admin UX    | read-only                    |
| `supabase-data`             | Schema, migrations, RLS, queries, history safety  | read-only                    |
| `competition-scoring`       | Standings, SOS, Power Score, playoffs, stats math | read-only                    |
| `security-reliability`      | RLS, admin-only actions, duplicates, recovery     | read-only                    |
| `skeptic`                   | Challenges the findings and the plan              | read-only                    |
| `implementer`               | Executes ONE approved plan                        | edits code                   |
| `qa-verifier`               | Checks code and league use. PASS / PARTIAL / FAIL | runs checks, no source edits |

Definitions live in `.claude/agents/*.md` (Claude Code). Codex reads
`.codex/agents/*.toml`. Those files are **generated**. Edit only the `.md`
files. Then run `node tools/sync-codex-agents.mjs`. Check with `--check`.

### Lead workflow

1. **Triage.** Pick only the specialists the task needs. A small bug may need one.
2. **Investigate in parallel.** Send the specialists out together. Give each the task, the goal, and what to return.
3. **Skeptic.** Give the Skeptic all reports and the draft plan. Resolve what it finds by evidence.
4. **Lead synthesis.** Write a short implementation plan: goal, files, steps, history impact, migration and hand-apply steps, tests, rollback.
5. **Implementer.** One approved plan. Small diffs. No unrelated cleanup.
6. **QA Verifier.** Returns PASS / PARTIAL / FAIL. On FAIL, go back to step 5.
7. **Re-review.** If the change touched a specialist's area, send it back to that specialist (read-only) for a short re-check.
8. **Report to Doug** in the communication style above.

Subagents cannot start other subagents. Only the Lead fans out.

### When to ask Doug

Ask only when the choice changes **league rules, product behavior, or UX
direction**. Examples: a weight, a tie-break, who can edit a score, a new admin
step. Resolve technical choices by evidence. Give a recommendation with each
question. Never change scoring or ranking meaning without his answer.

### Durable learning

When Doug corrects a rule, workflow, scoring assumption, or league behavior:

1. Add a row to the corrections log in `docs/agents/LEAGUE_CONTEXT.md`.
2. Fix the wrong doc, test, or agent file that held the old belief.
3. If the rule is code-enforceable, add or change a test.
4. Tell Doug in one line what was saved and where.

## Package manager

- Use `npm install` / `npm ci`.
- Never use `pnpm` or `yarn`.
- Never run a plain `bun install` — it would write `node_modules` from bun's
  resolution instead of npm's. `bun install --lockfile-only` only refreshes the
  lockfile, which is all the deploy needs.
- `knip.json` `ignoreDependencies` lists Lovable platform-injected dev plugins
  that no project file imports. The platform's build loads them, so keep them in
  `package.json` and both lockfiles. Do not delete them to silence knip, and do
  not remove them from `ignoreDependencies`.

## Running tests

Use `npm run test:file -- <path>` for focused tests; never bare `vitest`.
Use `npm test` for the full suite. npm adds the local binary to PATH.

## Typechecking

The root config delegates through project references. Never bare `tsc --noEmit`:
it checks an empty file list. Use the checks below.

```bash
# The real check
npm run typecheck

# Ignore stale build info
npm run typecheck:full
```

### Two TypeScript installs

- `typescript` is pinned to **7.1.2** — the native compiler used by
  `npm run typecheck` and by the editor.
- `typescript-6` is an alias of **typescript@6.0.3**, used **only by ESLint**.
  typescript-eslint still needs the JavaScript compiler API, which TypeScript 7
  no longer ships.
- The `lint` / `lint:fix` / `lint:prune` scripts load `tools/lint-typescript-6.cjs` with
  `node --require`. That hook redirects `require('typescript')` inside the lint
  process to `typescript-6`. Always lint through `npm run lint`; a bare
  `npx eslint .` skips the hook and fails.
- Bump both versions together.

### Lint ratchet

- See `CONTRIBUTING.md` → Lint ratchet. Lint has type-aware rules for app code.
  A warning or an unused `eslint-disable` fails it. Old problems sit in
  `eslint-suppressions.json`. After a fix, run `npm run lint:prune` and lower the
  total in `tests/lintSuppressions.test.ts`. Never `--suppress-all`.

## Coverage

See `TESTING.md`. Default fast gate is `npm run test:coverage`; serial fallback is `npm run test:coverage:serial`. For diagnosing a slow or stuck non-coverage run, use `npm run test:debug` (serial + verbose, 10-min cap).

## More project conventions

- `supabase/functions/mcp/` and `mcp-public/` are compiled output of `src/lib/mcp/` (types stripped by the SDK). `npm run typecheck` checks the source; never `deno check` the output or hand-edit it, because it reports implicit-any noise that no gate enforces.
- A function that only a row-security rule calls, and whose answer is private, lives in the `private` schema: the web API serves every `public` function that visitors can run.
- Keep division override notes internal; grant public reads only for rateable scoring keys so public scores still work.
- Keep Power Score unification workers owner-only; the admin entry points must reject missing profiles before calling them.

- The public Join page reuses the league contact form for team and solo requests; keep one submission path so requests stay in one admin inbox.
- The /live page shows only official Scoreholio content: framed https scoreholio.com pages (checked in code and by DB CHECKs) and the official overlay script's live court cards. Scoreholio has no public data API, so never sync or store its scores. The overlay key table is admin-managed with a public read only while the page is on.
- Join conversion events run after successful contact submission, exclude honeypots, and carry only allowlisted source and solo/team metadata; analytics failure must not suggest resending a saved request.

See `CLAUDE.md` for architecture rules, error handling, and testing patterns.

- Live court cards on /live use only Scoreholio's official overlay script with the overlay-only key (sh_ovl_, readable by the public only while the page is on); never use a read or read/write API key in the browser.
