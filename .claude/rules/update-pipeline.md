---
paths:
  - 'src/hooks/**'
  - 'src/components/PlannerClient.tsx'
  - 'src/components/AvailabilityGrid/**'
  - 'src/lib/actions.ts'
---

# Availability update pipeline

Several players edit the same grid at once without websockets. The pipeline makes a click feel instant while keeping everyone's data intact:

| Hook                   | Job                                                                                           |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| `useGridState`         | Pending-cell sets, extra early hours, and the "user is active" flag (clears 2s after a click) |
| `useOptimisticUpdates` | Overlays local, unsaved statuses on top of server data                                        |
| `useUpdateQueue`       | Batches clicks (~300ms) into server-action calls; re-runs for late clicks                      |
| `usePolling`           | Refetches every 3s; paused while the user is active                                           |

## Invariants

These are what users notice when they break, so keep them when changing anything in this area, and keep the hook tests that pin them:

1. **Server data never overwrites a pending optimistic change.** A poll result that arrives while a cell is still queued or in flight must not flip the cell back.
2. **Polling pauses during active editing** and resumes about 2s after the last interaction, so a refetch cannot land between rapid clicks.
3. **Pending cells show the sync ring** until the server confirms them.
4. **Single-hour writes are atomic.** `updateAvailabilityStatus` in `src/lib/actions.ts` uses `jsonb_set` to change one key of `availability.hours`. Reading the row, modifying the object and writing it back would let two players editing different hours of the same day erase each other's change.

## Notes

- Availability is loaded on the client, in the viewer's timezone; `src/app/page.tsx` only seeds players. `PlannerClient` shows a spinner until the first load.
- ESLint reports `react-hooks/set-state-in-effect` as a warning for a few existing hydration-guard and optimistic-cache effects. They are known; avoid adding new ones.
- Timing changes need the fake-timer tests updated alongside (`.claude/rules/testing.md`).
