# Counter-Strike Team Planner

Real-time availability planner for a CS team: players fill in per-hour availability on a 14-day grid with optimistic updates and background polling.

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
- **Stay inside the free plans.** Neon Free gives 100 compute-hours (CU-h) and 5 GB of outgoing traffic a month, and suspends the project when either runs out. The compute sleeps after 5 minutes without a query, so nothing may query the database on a timer while nobody is looking: no cron jobs, keep-alives or bare `setInterval` fetches. Poll through `usePolling` (stops in hidden and idle tabs) and `readIfChanged` in `src/lib/db/versions.ts` (sends data only when it changed). → `rules/update-pipeline.md`
- **Tests never touch a real database.** Mock `@/lib/db`; importing `src/lib/db/index.ts` unmocked throws without `DATABASE_URL`. → `rules/testing.md`

## Domain notes

- `availability.hours` is JSONB: `{ "19": "ready", "20": "uncertain" }`. Statuses: `ready | uncertain | unready | unknown`. Default slots are 19:00–23:00; earlier hours can be added with the grid's + button.
- Players are managed in-app (`PlayerManagementSection`): each has a `role` (player/coach), a `sortOrder` (dnd-kit drag reordering) and `isActive`. Don't assume a fixed roster.
- Play-day detection (`findPlayDayOpportunities` in `src/lib/dateUtils.ts`): a viable block needs the **same** 5+ players (ready or uncertain) for 2+ consecutive hours.
- Availability is fetched on the client in the viewer's timezone; `src/app/page.tsx` is static and never touches the database. The first poll seeds the default roster into an empty database (`seedPlayersIfNeeded`) and never changes existing players.

## Stratbook (`/stratbook`)

- Routes: `/stratbook` (redirects to the first map), `/stratbook/[map]` (overview, `map` = slug), `/stratbook/[map]/[strat]` (details + editor), `/stratbook/pictures/[id]` (route handler serving a stored picture; below `/stratbook`, so the proxy's password gate covers it).
- Data: `strat_maps` → `strats` (side `T`/`CT`, name, note) → `strat_rows` (kind `player`/`spawn`, who, position, job, colour key) and `strat_pictures` (base64, downsized on the client). Maps are managed in-app (gear button); don't assume a fixed map pool. Fixed-player rows link to the planner's `players` table (`strat_rows.player_id`); a linked row shows that player's current name and `players.color`, so a rename in the planner renames them in every strat. Rows without a link are free text (spawn slots, "A / B", stand-ins). The roster ("I am", suggestions, the rows of a new strat) is the planner's active players.
- Server actions: `src/lib/stratbook-actions.ts`; pure helpers and types: `src/lib/stratbook.ts`.
- **One field per write.** `updateStratField` / `updateStratRowField` change a single column, so two people editing different cells of the same strat never erase each other (the stratbook's counterpart of `jsonb_set`). Don't replace them with "save the whole strat".
- **Polls never overwrite local changes.** `src/hooks/useStratbook.ts` applies edits optimistically, debounces text saves and bumps an epoch on every local change and finished save; a poll result from an older epoch is dropped. A local change also clears the known version, so the next poll loads the whole book. The provider sits in `src/app/stratbook/layout.tsx` so the book survives navigation.
- **No edit mode.** The details page is always editable (`StratRows`, `StratDetail`): cells are inputs that look like text. Don't reintroduce an Edit button or a separate editor. Every row keeps its visible remove (×) button; a strat has at most `MAX_ROWS_PER_STRAT` (10) rows.
- Strats are reordered by dragging cards on the overview (dnd-kit, `SortableStrats` in `MapOverview.tsx` → `sortStrats`); rows are reordered from the row's marker menu.
- Overview view options are per device (`useLocalPref` in `StratbookProvider`, never the database): card size (`density` expanded/compact), pictures on the cards (click to enlarge, `PictureLightbox`), "only my job" (`rowsForMe`: my rows, else the spawn rows; needs "I am") and a fold button per card (`collapsedStrats`).
- Overview cards sit in packed columns, not a CSS grid (`SortableStrats`): the column count comes from the measured width (`useElementWidth` + `columnCount`) and cards are dealt left to right (`dealIntoColumns`), so a folded or short card leaves no hole and the top row still reads 1, 2, 3. "Fold all / Unfold all" folds every strat of the current map (`setStratsCollapsed`).
- A strat can be set inactive (`strats.is_active`, `setStratActive`: its own one-column write): from the ⋯ menu on the details page, and back from there or from the banner an inactive strat shows. Inactive strats leave the numbered list, the counts and Previous/Next (`stratsFor` returns active strats unless asked otherwise); the overview keeps them behind one "N inactive" line per side (`InactiveStrats`). Don't add a per-card button for it.
- The ▾ next to a player row's name (`PlayerPicker` in `StratRows`) lists the whole roster whoever is set, so a player is swapped in one pick; the same player may take several rows of a strat. Typing an exact name still links, other text stays free.
- Marker and side colours are tokens (`--color-marker-*`, `--color-side-*`, `--color-highlight-t/-ct` in `globals.css`); rows store the colour key, never a hex value.
- `scripts/import-stratbook.ts` imports Google-Sheets CSV exports from `.dump/` (gitignored: the team's strats stay out of the repo). `npx tsx scripts/import-stratbook.ts [dir] [--replace] [--list]`; it writes to the database in `.env.local`.
- `scripts/link-stratbook-players.ts Nick=PlannerName …` links imported free-text rows to planner players (run it after an import; safe to repeat).

## Database

- Schema: `src/lib/db/schema.ts`. Migrations: `drizzle/`, generated with `npx drizzle-kit generate` after a schema change; don't hand-edit generated SQL or `drizzle/meta/`.
- Generating a migration is local and safe. Applying one (`drizzle-kit migrate` / `push`) changes the Neon database named in `.env.local`, so ask before running it.
- `.env.local` holds real secrets and is not readable by Claude; `.env.local.example` lists the variables.

## Auth

- Cookie-based password gate: `src/proxy.ts` redirects everything except `/auth`, `/api`, `/_next` to `/auth` unless the `auth-password` cookie matches `APP_PASSWORD`. No `APP_PASSWORD` set = open access (dev mode).
- `/api` routes are not covered by the proxy (there are none currently), so any new route must validate `APP_PASSWORD` itself.
