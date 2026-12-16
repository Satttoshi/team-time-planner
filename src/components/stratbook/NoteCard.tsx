import { clsx } from 'clsx';
import { type StratSide } from '@/lib/db/schema';
import { linkLabel, splitLinks } from '@/lib/stratbook';

/** The note is tinted in the colour of the strat's side, like the highlight. */
const NOTE_BG: Record<StratSide, string> = {
  T: 'bg-note-bg',
  CT: 'bg-note-ct-bg',
};
const NOTE_LABEL: Record<StratSide, string> = {
  T: 'text-note',
  CT: 'text-note-ct',
};

/** A strat's note as a prose block; http(s) links become real links. */
export function NoteCard({
  text,
  side,
  large = false,
  compact = false,
}: {
  text: string;
  side: StratSide;
  large?: boolean;
  /** Overview's compact cards: no label, small text, at most two lines. */
  compact?: boolean;
}) {
  return (
    <div
      data-side={side}
      className={clsx(
        'relative z-10 rounded-md',
        compact ? 'px-2 py-1' : 'px-3 py-2',
        NOTE_BG[side]
      )}
    >
      {!compact && (
        <p
          className={clsx(
            'text-xs font-semibold tracking-wide uppercase',
            NOTE_LABEL[side]
          )}
        >
          Note
        </p>
      )}
      <p
        className={clsx(
          'text-foreground max-w-[70ch] break-words whitespace-pre-line',
          large ? 'text-lg' : compact ? 'line-clamp-2 text-xs' : 'text-sm'
        )}
        title={compact ? text : undefined}
      >
        {splitLinks(text).map((part, index) =>
          part.type === 'link' ? (
            <a
              key={index}
              href={part.value}
              target="_blank"
              rel="noreferrer noopener"
              title={part.value}
              className="text-primary hover:text-primary-hover underline underline-offset-2"
            >
              {linkLabel(part.value)} ↗
            </a>
          ) : (
            <span key={index}>{part.value}</span>
          )
        )}
      </p>
    </div>
  );
}
