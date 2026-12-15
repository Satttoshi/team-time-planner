---
paths:
  - 'src/**/*.tsx'
  - 'src/app/globals.css'
---

# Styling: design tokens only

Colors come from the tokens declared in the `@theme` block of `src/app/globals.css`. Each token has a dark and a light value switched by next-themes, so a raw Tailwind color (`text-green-600`, `bg-blue-500`) or a hex value in a class looks right in one theme and wrong in the other.

| Group    | Tokens (use as `bg-…`, `text-…`, `border-…`)                                                      |
| -------- | ------------------------------------------------------------------------------------------------- |
| Surfaces | `background`, `surface`, `surface-elevated`                                                       |
| Text     | `foreground`, `foreground-secondary`, `foreground-muted`                                          |
| Borders  | `border`, `border-elevated`                                                                       |
| Accent   | `primary`, `primary-bg`, `primary-hover`                                                          |
| Status   | `status-ready`, `status-uncertain`, `status-unready`, `status-unknown`, each with a `-bg` variant |
| Focus    | `ring`, `ring-offset`                                                                             |

- Need a color that doesn't exist? Add a token to `globals.css` with both a dark and a light value, then use it.
- Status colors carry meaning (ready / uncertain / unready / unknown); don't borrow them for decoration.
- Compose conditional classes with `clsx`; Prettier sorts Tailwind classes (`prettier-plugin-tailwindcss`), so run `npm run format` rather than ordering them by hand.
