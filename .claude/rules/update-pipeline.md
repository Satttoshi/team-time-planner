---
paths:
  - 'src/hooks/**'
  - 'src/components/PlannerClient.tsx'
  - 'src/components/AvailabilityGrid/**'
  - 'src/lib/actions.ts'
  - 'src/lib/stratbook-actions.ts'
  - 'src/lib/db/versions.ts'
---

# Availability update pipeline

Several players edit the same grid at once without websockets. The pipeline makes a click feel instant while keeping everyone's data intact:

| Hook                   | Job                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `useGridState`         | Pending-cell sets, extra early hours, and the "user is active" flag (clears 2s after a click) |
| `useOptimisticUpdates` | Overlays local, unsaved statuses on top of server data                                        |
| `useUpdateQueue`       | Batches clicks (~300ms) into server-action calls; re-runs for late clicks                      |
| `usePolling`           | Asks for news every 5s; paused while the user is editing                                      |
| `usePresence`          | Stops `usePolling` in a hidden tab and after 3 minutes without input; any input resumes it    |

## Invariants

These are what users notice when they break, so keep them when changing anything in this area, and keep the hook tests that pin them:

1. **Server data never overwrites a pending optimistic change.** A poll result that arrives while a cell is still queued or in flight must not flip the cell back.
2. **Polling pauses during active editing** and resumes about 2s after the last interaction, so a refetch cannot land between rapid clicks.
3. **Pending cells show the sync ring** until the server confirms them.
4. **Single-hour writes are atomic.** `updateAvailabilityStatus` in `src/lib/actions.ts` uses `jsonb_set` to change one key of `availability.hours`. Reading the row, modifying the object and writing it back would let two players editing different hours of the same day erase each other's change.

## Database budget

Neon's free plan pays per hour the compute is awake, and it only sleeps after 5 minutes without a query. One forgotten tab that keeps polling uses up most of the month's allowance on its own.

- **Unattended tabs don't poll** (`usePresence`). Coming back polls at once, so nobody works on old data.
- **A poll without news transfers a hash, not the data.** The client sends the version it has; `readIfChanged` (`src/lib/db/versions.ts`) compares it with an md5 that Postgres computes over the rows and answers null when they match. The version comes from the rows, so writes need no bookkeeping. A new table or column that a poll returns must be part of its version query.
- **The known version must describe what is on screen.** Set it only when the data is applied, and clear it when local state moves away from the server's (a local stratbook edit, the planner's fallback grid). Otherwise the server answers "nothing new" and the wrong state stays.

## Notes

- Availability is loaded on the client, in the viewer's timezone; `src/app/page.tsx` is static. `PlannerClient` shows a spinner until the first load.
- ESLint reports `react-hooks/set-state-in-effect` as a warning for a few existing hydration-guard and optimistic-cache effects. They are known; avoid adding new ones.
- Timing changes need the fake-timer tests updated alongside (`.claude/rules/testing.md`).
