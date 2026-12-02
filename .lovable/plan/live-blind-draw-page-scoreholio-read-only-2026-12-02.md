# Live Blind Draw page (Scoreholio, read-only)

## What I found (verified this turn)
- **Scoreholio has no public data API.** Its docs say webhooks are the only way to get data out. So we cannot read scores and draw them ourselves.
- **Scoreholio does give public live web pages:** the tournament dashboard (courts, round robin, bracket), per-court stream widgets (`app.scoreholio.com/overlay?...`), and Custom Dashboards (ADVANCED plan). They update live on their own.
- **These pages can be shown inside our site.** Scoreholio sends no "do not embed" rule.
- **No public docs describe an "Overlay API key" script.** I will not guess one. Step 1 checks it with the key you have. If no official script exists, the page uses the official dashboard and widget links only.

## What you get
- **New public page `/live`** ("Live Blind Draw"), phone-first, dark and light themes.
  - Shows the official Scoreholio live dashboard inside the page.
  - Optional tabs when you add the links: Courts, Bracket, Court widgets (one per court).
  - "Open in Scoreholio" button always visible.
  - Empty state when no blind draw is on: "No live blind draw right now" plus next Thursday info link.
  - If Scoreholio does not load (slow or offline): a clear message, a Retry button, and the Scoreholio link.
- **New admin tab "Live Blind Draw"**:
  - Turn the page on or off.
  - Paste this week's tournament dashboard link (and optional bracket link and court widget links).
  - Overlay key field, admin-only, never shown to the public.
  - Preview button: shows the live page to admins before you turn it on.
  - Weekly switch = paste the new link, press Save. No code change, no redeploy.

## Limits to expect (from Scoreholio)
- We cannot restyle what is inside Scoreholio's frame. Its colors stay Scoreholio's.
- Scores update only as fast as Scoreholio's own page.
- Court widgets are sized for 1920x1080 streams; on phones they are scaled down.

## Not touched
Standings, schedule, Power Scores, stats, the existing match live-scoring page, webhooks, and the read/write key.

## Technical details
- Migration: `scoreholio_live_settings` single-row table (enabled, dashboard_url, bracket_url, court_urls jsonb, updated_at). Public SELECT only when enabled, admin-only writes via `has_role`. Overlay key in a separate admin-only table (no public grant).
- URL validation: only `https://app.scoreholio.com/...` (and `scoreholio.com`) accepted, in service + DB CHECK. Iframes use `sandbox` and `referrerpolicy`.
- `src/services/ScoreholioLiveService.ts` → `useScoreholioLive` hook → `pages/LiveBlindDraw.tsx` + `components/admin/scoreholio/`. Route `/live` in App.tsx with RouteErrorBoundary, SeoHead, lazy load, admin tab lazy.
- Load-timeout fallback (iframe onLoad within 15s, else error state) and `online`/`offline` watchers.
- Tests: URL allowlist rules, enabled/disabled visibility, empty state, timeout fallback, admin save and preview. Playwright check at phone and desktop sizes.
