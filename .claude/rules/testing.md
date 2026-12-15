---
paths:
  - 'src/**/*.test.{ts,tsx}'
  - 'src/test-utils/**'
  - 'vitest.config.ts'
  - 'vitest.setup.ts'
---

# Writing tests

## Setup

- `vitest.config.ts`: jsdom, globals, `@` alias, coverage scope and the 70% thresholds. `vitest.setup.ts`: jest-dom matchers plus `matchMedia`/`ResizeObserver` stubs that next-themes and dnd-kit need.
- Tests sit next to their source: `src/lib/dateUtils.ts` → `src/lib/dateUtils.test.ts`.
- Shared helpers in `src/test-utils/` (excluded from coverage): `factories.ts` builds players and availability rows; `mockDb.ts` provides `chain()`, a thenable proxy that mimics Drizzle's fluent builder and records every call so a test can assert on the query that was built.

## Database

Tests never reach a real database. `src/lib/db/index.ts` throws without `DATABASE_URL`, so it must not be imported unmocked. Mock the module while keeping the real schema (full pattern at the top of `src/lib/actions.test.ts`):

```ts
vi.mock('@/lib/db', async () => {
  const schema =
    await vi.importActual<typeof import('@/lib/db/schema')>('@/lib/db/schema');
  return { ...schema, db };
});
```

## Timers

Batching, polling and activity tracking are timer-driven. Use `vi.useFakeTimers()` with `vi.advanceTimersByTimeAsync()` (the hook tests in `src/hooks/` show how); real waits make these tests slow and flaky.

## What makes a good test here

- Assert observable behaviour and edge cases: business rules, error paths, races between optimistic state and server data. A test that only re-asserts how a mock was wired, or exists to touch a line, protects nothing.
- Type fixtures against the real interfaces via the factories; the no-`as`/no-`any` rule applies to tests too.
- Coverage exclusions are for code jsdom genuinely cannot exercise (the Swiper wrapper, the DB bootstrap). They go in `vitest.config.ts` or an inline `/* v8 ignore start */ … /* v8 ignore stop */` block, each with a comment giving the reason. If a test is feasible, write the test.
