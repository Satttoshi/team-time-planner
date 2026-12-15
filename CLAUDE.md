# Counter-Strike Team Planner

Real-time availability planner for a CS team: players fill in per-hour availability on a 14-day grid with optimistic updates and background polling. A second feature, the **match planner**, provides collaborative Tiptap documents for planning FACEIT matches.

## Stack

Next.js 16 (App Router, server actions, `src/proxy.ts` for auth) · Neon Postgres + Drizzle ORM · Tailwind CSS 4 + Radix UI · Swiper.js · Temporal API (`temporal-polyfill`) · Vitest 4 + React Testing Library.

## Commands

- `npm run dev` — dev server
- `npm run check` — the full gate: lint, format check, typecheck, tests with coverage (same steps as CI)
- `npx vitest run <path>` — single test file; `npm test` — whole suite without coverage
- `npm run lint` · `npm run typecheck` · `npm run format` (write) · `npm run format:check`
- `npm run db:studio` — Drizzle Studio

## Definition of done

A change is finished when `npm run check` passes and new or changed behaviour has tests. While iterating, run the co-located test of the file you changed (`src/lib/dateUtils.ts` → `src/lib/dateUtils.test.ts`); run the full gate once before reporting the work as done, and report failures as they are.

- Coverage must stay above the 70% thresholds in `vitest.config.ts` (it normally sits near 90%).
- Lint warnings for `react-hooks/set-state-in-effect` are known and tolerated; errors are not.
- A hook (`.claude/hooks/pre-push-check.mjs`) runs the same gate before any `git push` and blocks the push when it fails.

## Project rules

Each rule has more detail in a file under `.claude/rules/`, loaded automatically when you work on matching files.

- **Design tokens only.** Colors come from the tokens in `src/app/globals.css` (`bg-surface`, `text-foreground-muted`, `text-status-ready`, …), never raw Tailwind colors like `text-green-600`, because every token has a light and a dark value. → `rules/styling.md`
- **No `as` type assertions, no `any`.** Enforced by ESLint; use narrowing, generics or `satisfies` instead. → `rules/typescript.md`
- **Temporal API for date/time logic** (`temporal-polyfill`), not `Date`. Calendar dates are `Temporal.PlainDate` in code and `YYYY-MM-DD` strings in the database. The one accepted use of `Date` is `new Date()` for Drizzle `timestamp` columns such as `updatedAt`.
- **Atomic hour updates.** Single-hour availability writes use `jsonb_set` (`updateAvailabilityStatus` in `src/lib/actions.ts`) so two players editing the same day never erase each other's hours. → `rules/update-pipeline.md`
- **Server data never overwrites pending optimistic changes.** The pipeline `useGridState` → `useOptimisticUpdates` → `useUpdateQueue` → `usePolling` batches clicks and pauses polling during editing. → `rules/update-pipeline.md`
- **Tests never touch a real database.** Mock `@/lib/db`; importing `src/lib/db/index.ts` unmocked throws without `DATABASE_URL`. → `rules/testing.md`

## Domain notes

- `availability.hours` is JSONB: `{ "19": "ready", "20": "uncertain" }`. Statuses: `ready | uncertain | unready | unknown`. Default slots are 19:00–23:00; earlier hours can be added with the grid's + button.
- Players are managed in-app (`PlayerManagementSection`): each has a `role` (player/coach), a `sortOrder` (dnd-kit drag reordering) and `isActive`. Don't assume a fixed roster.
- Play-day detection (`findPlayDayOpportunities` in `src/lib/dateUtils.ts`): a viable block needs the **same** 5+ players (ready or uncertain) for 2+ consecutive hours.
- Availability is fetched on the client in the viewer's timezone; `src/app/page.tsx` only seeds players.

## Database

- Schema: `src/lib/db/schema.ts`. Migrations: `drizzle/`, generated with `npx drizzle-kit generate` after a schema change; don't hand-edit generated SQL or `drizzle/meta/`.
- Generating a migration is local and safe. Applying one (`drizzle-kit migrate` / `push`) changes the Neon database named in `.env.local`, so ask before running it.
- `.env.local` holds real secrets and is not readable by Claude; `.env.local.example` lists the variables.

## Auth

- Cookie-based password gate: `src/proxy.ts` redirects everything except `/auth`, `/api`, `/_next` to `/auth` unless the `auth-password` cookie matches `APP_PASSWORD`. No `APP_PASSWORD` set = open access (dev mode).
- `/api` routes are not covered by the proxy — they validate `APP_PASSWORD` themselves. Keep doing that for new routes.

## Match Planner

Collaborative match-planning documents at `/match-planner` (Tiptap editor, `match_documents` table). Gotchas:

- Concurrency uses a `version` counter (optimistic concurrency) and a `presence` JSONB map on the row — not websockets.
- Image uploads go to Vercel Blob via `/api/upload` + `/api/image` (needs `BLOB_READ_WRITE_TOKEN`).
- The editor UI (`src/components/match-planner/`) is excluded from unit-test coverage — jsdom can't exercise ProseMirror/contenteditable.
