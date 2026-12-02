# NOTES (scratchpad, not committed)

## UI revamp → "Atrium" (branch feat/ui-revamp-2026, 2026-11-14)
- Tokens in `src/app/globals.css`; old palette names (teal/lagoon/sapphire/plum/blush/lavender) are aliases → whole app repainted without touching ~90 files.
- New: `src/lib/ask/intents.ts` (deterministic intent → route, filtered by user's nav), `src/components/command/ask-provider.tsx` (⌘K and `/`), `ask-hero.tsx` (dashboard front door), `src/components/icons/app-icon.tsx` (live icons, see round 2), `src/features/landing/*`, `src/app/manifest.ts`, `public/icons/*`.
- Shell: light sidebar on ground + inset canvas; phone tab bar (`MobileTabBar`) with Ask in the middle.
- `/` is now a landing page; signed-in users still redirect to their dashboard. e2e.mjs updated accordingly.
- Motion kit in globals.css (`.icon-anim`, `.lift`, `.rise`, `.sparkle-breathe`, `.float-y`): transform/opacity only; reduced-motion respected globally.

## Round 2 (same day): real revamp, not a repaint
- Brand: Evergreen (#176D58) + marigold; neutrals green-tinted. Old teal/lagoon aliases → brand.
- `src/components/icons/app-icon.tsx`: 24 hand-drawn two-tone live icons, one colour per module; motion in `li-*` CSS (ring, spin, draw, bars, drop…). `from-lucide.ts` auto-upgrades CardHeader/StatCard/EmptyState icons app-wide.
- Sidebar: colour tiles, framer `layoutId` sliding active pill, spring collapse. PageHeader auto module icon from route.
- Dashboard: MetricCard with mini charts (MiniBars, DotRow, Sparkline, SplitBar), date-tile agenda, attention list with icons, QuickActions, fee ring. Students: card grid + list toggle. Teacher/student: subject-coloured timetables.
- Comparison v2: https://claude.ai/code/artifact/88addd9f-711a-4b9e-9f2e-0549ab0d3d0d

## Verification
- `tsc --noEmit` clean. vitest 560/561; the 1 failure (teacher-live.tsx unowned in module ownership) also fails on main.
- No sideways overflow at 390px: landing, login, 10 admin, 4 teacher, 4 student pages.
- Motion verified by computed styles (bell/clock/bars/check/gear) and sidebar pill position over time.
- Before/after PNGs: `.revamp-screens/` (git-excluded locally). Comparison artifact: https://claude.ai/code/artifact/07228656-8cdc-47ba-bd4f-924821f358f8

## Open
- Not committed yet (waiting for the go-ahead).
- Deps added with bun (`bun.lock` created); `package-lock.json` is now stale. Team decision: keep npm lock or switch to bun.lock.
- No service worker on purpose (avoid caching authed pages); manifest + icons make it installable.
- Dark mode not added (100+ hardcoded `bg-white` across feature pages).
- Local Convex: anonymous local backend, `.env.local` points at 127.0.0.1:3210 (gitignored).

## Round 3
- Ask icon: sparkle → Atrium arch + floating orb (glyph "spark" in app-icon.tsx, motion li-orb/li-orb-ring).
- Ask recents (device-only, filtered to current pages). Full sidebar labels restored (e2e expects them).
- e2e: fixed stale selectors (fees search label exact, homework form subject+sections). Remaining failures are pre-existing on main:
  email-login message, W1 roll number, A8a "Review attendance", ACC create-account needs scholar no. (server rule).
- Own click-through smoke (scratchpad smoke.cjs): 41/41.
- Committed e9b1006 on feat/ui-revamp-2026 (not pushed).
- Launch film: ../videos/atrium-launch (HyperFrames). Music: HeyGen catalog track ddf3cd3c (royalty-free). See its REVIEW.md.
- Disk: keep ≥5 GB free; one dev server at a time (filled the disk once).

## Offline demo build (branch demo/offline, 2026-11-28)
- Goal: show the app on a phone in school with flaky/no network. Main app path untouched.
- `NEXT_PUBLIC_OFFLINE_DEMO=1` → Convex never mounted (config.ts), personas sign in locally (OfflineDemoSessionProvider), proxy lets pages load, data = in-browser mock DB.
- `public/sw.js` + `src/features/auth/offline-demo.tsx`: on first load downloads all ~500 pages listed by `/offline-routes` (seed is deterministic) + their chunks. Cache-first; uncached RSC → 503 so Next does a full load from cache (Next 16.4 waits for connectivity on a network *error*).
- Records created during the demo have no cached detail page (offline only).
- Offline build gives a never-connecting ConvexReactClient + OfflineMembershipProvider so shared components with skipped Convex queries don't crash (useMembership threw before).
- Convex-only pages swapped for demo screens when offline: admin/students (StudentsList), admin+teacher attendance (restored DemoAttendanceWorkspace from 4822b0d^), admin/timetable (AdminTimetable). Dashboard "Students enrolled" uses demo total.
- Still not offline: student certificates (stays loading), accounts/credentials/permissions/promotions ("Backend not connected").
- Verified: offline build + tsc clean; Chrome (Pixel 7) offline sweep of 53 pages across 3 personas: 0 page errors; offline reload keeps persona. vitest 560/561 (pre-existing teacher-live ownership failure). ownership.ts: new demo files marked "demo".
- Not committed / not deployed yet.
- Deployed (no commit) as Vercel PREVIEW of project smart-school-management, 2026-11-28: https://atrium-offline-demo.vercel.app (alias → dpl_4CvEhrqhXZBzjytZdt7QeKntxLXm). Production untouched. Offline sweep on live URL: same result as local.
- Redeploy: move bun.lock aside, `bunx vercel deploy --yes --build-env NEXT_PUBLIC_OFFLINE_DEMO=1 --env NEXT_PUBLIC_OFFLINE_DEMO=1`, then `bunx vercel alias set <new-url> atrium-offline-demo.vercel.app`.

## Offline v2: real backend in the browser (2026-11-28 night)
- User wanted EVERY feature offline (accounts, permissions, credentials, promotions, certificates were "Backend not connected").
- Now: convex-test runs the REAL convex/* functions in a Web Worker (src/lib/services/offline-backend/worker.ts) on a seeded snapshot (public/offline-db.json from `bun run offline:snapshot` = seed.demo in vitest). OfflineConvexClient (client.ts) extends ConvexReactClient, overrides watchQuery/mutation/action/query, re-runs open queries after writes.
- Worker because convex-test patches globals (setTimeout/fetch/Date) and needs AsyncLocalStorage → browser shim (async-hooks-shim.ts, aliased in next.config only for the offline build); requests serialized.
- convex-test vendored by gen-modules.mjs (drops its import.meta.glob default; Turbopack evaluated it and pulled .d.ts files).
- Ids reproduced by inserting in id order (convex-test ids are sequential); gaps burned with throwaway users inserts.
- Changes persist in IndexedDB (atrium-offline-backend) after every mutation/action; Settings → Reset demo data clears it and reloads.
- `build` now runs scripts/offline/list-assets.mjs (no-op unless NEXT_PUBLIC_OFFLINE_DEMO=1) → public/offline-assets.json so the SW precaches worker chunks.
- Reverted the v1 page swaps (demo screens for students/attendance/timetable): live screens now work offline exactly like online.
- Verified locally: 53 pages × 3 personas offline, no stuck/empty screens; attendance change persists across offline reload; account create returns the real server rule error (no scholar no.).
- Known: one "Missing worker bootstrap config" pageerror seen once on /login during persona switching (harmless so far).
- Asset list moved to a force-static route /offline-assets (Vercel ignored a postbuild-written public file and served the stale local one). On Vercel chunks live under /_next/static/immutable/.
- Deployed 2026-11-29: atrium-offline-demo.vercel.app → dpl_5Q4BCZoG2Jc6K5JrcvtZejrUFAEr (preview). Live offline sweep 53 pages OK; attendance change persists after offline reload.
- Redeploy: `bun run offline:snapshot` (only if seed changed), move bun.lock aside, `bunx vercel deploy --yes --build-env NEXT_PUBLIC_OFFLINE_DEMO=1 --env NEXT_PUBLIC_OFFLINE_DEMO=1`, `bunx vercel inspect <dpl> --wait`, `bunx vercel alias set <url> atrium-offline-demo.vercel.app`.
