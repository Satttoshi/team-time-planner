import { clsx } from 'clsx';
import {
  type StratColor,
  type StratRowKind,
  type StratSide,
} from '@/lib/db/schema';

/** Static class names, so Tailwind sees every marker colour. */
export const MARKER_CLASS: Record<StratColor, string> = {
  gray: 'bg-marker-gray',
  green: 'bg-marker-green',
  yellow: 'bg-marker-yellow',
  orange: 'bg-marker-orange',
  purple: 'bg-marker-purple',
  blue: 'bg-marker-blue',
  pink: 'bg-marker-pink',
  red: 'bg-marker-red',
  teal: 'bg-marker-teal',
};

export const SIDE_BG: Record<StratSide, string> = {
  T: 'bg-side-t',
  CT: 'bg-side-ct',
};

export const SIDE_BORDER: Record<StratSide, string> = {
  T: 'border-side-t',
  CT: 'border-side-ct',
};

/** "That's me" row highlight, tinted in the colour of the strat's side. */
export const HIGHLIGHT_BG: Record<StratSide, string> = {
  T: 'bg-highlight-t',
  CT: 'bg-highlight-ct',
};

/** The same highlight, applied below the `sm` breakpoint only. */
export const HIGHLIGHT_BG_PHONE: Record<StratSide, string> = {
  T: 'max-sm:bg-highlight-t',
  CT: 'max-sm:bg-highlight-ct',
};

/** Who-marker: round = fixed player, square = taken by spawn. */
export function Marker({
  color,
  kind,
  className,
}: {
  color: StratColor;
  kind: StratRowKind;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-kind={kind}
      className={clsx(
        'ring-foreground/30 inline-block h-3.5 w-3.5 shrink-0 ring-1 ring-inset',
        kind === 'spawn' ? 'rounded-[3px]' : 'rounded-full',
        MARKER_CLASS[color],
        className
      )}
    />
  );
}

export function SideBadge({ side }: { side: StratSide }) {
  return (
    <span
      className={clsx(
        'text-side-ink inline-block rounded-full px-3 py-1 text-sm leading-tight font-bold tracking-wide whitespace-nowrap',
        SIDE_BG[side]
      )}
    >
      {side} side
    </span>
  );
}

export function TypeBadge({ type }: { type: string | null }) {
  if (!type) return null;
  return (
    <span className="border-border-elevated text-foreground-secondary rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap">
      {type}
    </span>
  );
}

const FOCUS =
  'focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none';

export const buttonClass = {
  primary: clsx(
    'bg-primary hover:bg-primary-hover inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    FOCUS
  ),
  secondary: clsx(
    'border-border-elevated text-foreground hover:bg-surface-elevated inline-flex min-h-9 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
    FOCUS
  ),
  ghost: clsx(
    'text-foreground-secondary hover:bg-surface-elevated hover:text-foreground inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40',
    FOCUS
  ),
  icon: clsx(
    'text-foreground-secondary hover:bg-surface-elevated hover:text-foreground inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-30',
    FOCUS
  ),
  danger: clsx(
    'bg-status-unready-bg text-status-unready inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-3 text-sm font-semibold transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50',
    FOCUS
  ),
};

export const inputClass = clsx(
  'border-border-elevated bg-background text-foreground placeholder:text-foreground-muted w-full rounded-md border px-2.5 py-1.5 text-sm',
  'focus:border-primary focus:ring-ring focus:ring-1 focus:outline-none'
);

/**
 * An always-editable cell that reads like plain text until you hover or
 * focus it (the stratbook is edited in place, like a spreadsheet).
 */
export const cellClass = clsx(
  'text-foreground placeholder:text-foreground-muted/60 w-full min-w-0 rounded border border-transparent bg-transparent px-2 py-1.5',
  'hover:border-border-elevated focus:border-primary focus:bg-background focus:outline-none'
);

/** Field that is being saved: the planner's sync ring. */
export const pendingRing = 'ring-primary/70 ring-2';

export function Spinner({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      className="flex min-h-[40vh] items-center justify-center"
    >
      <div className="text-foreground-muted h-8 w-8 animate-spin rounded-full border-2 border-current border-t-transparent" />
    </div>
  );
}
