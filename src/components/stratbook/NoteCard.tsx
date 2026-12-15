import { clsx } from 'clsx';
import { linkLabel, splitLinks } from '@/lib/stratbook';

/** A strat's note as a prose block; http(s) links become real links. */
export function NoteCard({
  text,
  large = false,
}: {
  text: string;
  large?: boolean;
}) {
  return (
    <div className="bg-note-bg relative z-10 rounded-md px-3 py-2">
      <p className="text-note text-xs font-semibold tracking-wide uppercase">
        Note
      </p>
      <p
        className={clsx(
          'text-foreground max-w-[70ch] break-words whitespace-pre-line',
          large ? 'text-lg' : 'text-sm'
        )}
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
