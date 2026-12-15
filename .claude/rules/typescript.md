---
paths:
  - '**/*.{ts,tsx}'
---

# TypeScript: no `as` assertions, no `any`

Both bypass the type checker and have hidden real bugs here, so they are lint errors (`@typescript-eslint/consistent-type-assertions` and `no-explicit-any` in `eslint.config.mjs`). Don't silence them with `eslint-disable`, `@ts-ignore` or `@ts-expect-error`; reach for one of these instead:

- **Type guards / narrowing** for values of uncertain shape (jsonb columns, `JSON.parse` results, DOM input values). Example: `toPlayerRole` in `src/components/PlayerManagementSection.tsx` narrows a `<select>` value.
- **`unknown` + narrowing** when a type is genuinely not known yet.
- **Generics** to carry types through helpers instead of widening and re-asserting.
- **Explicit type arguments** where inference is too wide: `useState<PlayerForm>(...)` rather than casting a field of the initial value.
- **`satisfies`** to check a literal against a type without changing its inferred type.
- **Iterate a typed constant** instead of `Object.entries(...)` + cast when keys are a known union (see `STATUS_ORDER` in `src/lib/gridUtils.ts`).
- **Drizzle `.$type<T>()`** on jsonb columns in `src/lib/db/schema.ts`, so DB values come back typed.
- **Typed mocks** in tests: build fixtures with `src/test-utils/factories.ts` and `mockDb.ts` rather than casting partial objects.

Still fine, because they are not type assertions: `as const`, and import renames such as `import { type Swiper as SwiperClass } from 'swiper'`.
