'use client';

import * as Dialog from '@radix-ui/react-dialog';
import { ChevronLeftIcon, ChevronRightIcon } from '@radix-ui/react-icons';
import { clsx } from 'clsx';
import { type StratPictureMeta } from '@/lib/stratbook';
import { buttonClass } from './ui';

export const pictureUrl = (id: number) => `/stratbook/pictures/${id}`;

/**
 * One picture of `pictures` at full size. `index` null = closed. With several
 * pictures the arrow keys and the two side buttons step through them.
 */
export function PictureLightbox({
  pictures,
  index,
  onIndexChange,
}: {
  pictures: StratPictureMeta[];
  index: number | null;
  onIndexChange: (index: number | null) => void;
}) {
  const zoomed = index === null ? undefined : pictures[index];
  const several = pictures.length > 1;
  const step = (by: -1 | 1) => {
    if (index === null || !several) return;
    onIndexChange((index + by + pictures.length) % pictures.length);
  };
  const stepButton = clsx(
    buttonClass.icon,
    'absolute top-1/2 h-11 w-11 -translate-y-1/2 bg-black/60 text-white hover:bg-black/80 hover:text-white'
  );

  return (
    <Dialog.Root
      open={zoomed !== undefined}
      onOpenChange={open => {
        if (!open) onIndexChange(null);
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/90" />
        <Dialog.Content
          aria-describedby={undefined}
          onClick={() => onIndexChange(null)}
          onKeyDown={event => {
            if (event.key === 'ArrowLeft') step(-1);
            if (event.key === 'ArrowRight') step(1);
          }}
          className="text-foreground fixed inset-0 z-50 flex cursor-zoom-out flex-col gap-3 p-4 sm:px-6"
        >
          <div className="flex items-center justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-semibold text-white">
                {zoomed?.title || 'Picture'}
              </Dialog.Title>
              <p className="text-sm text-white/70">
                {several && index !== null
                  ? `${index + 1} of ${pictures.length} · `
                  : ''}
                Click anywhere to close
              </p>
            </div>
            <Dialog.Close asChild>
              <button type="button" className={buttonClass.primary}>
                Close
              </button>
            </Dialog.Close>
          </div>
          {zoomed && (
            <div className="relative flex min-h-0 flex-1">
              {/* stored pictures come from our own route, not a remote host */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pictureUrl(zoomed.id)}
                alt={zoomed.title}
                className="min-h-0 w-full flex-1 object-contain"
              />
              {several && (
                <>
                  <button
                    type="button"
                    aria-label="Previous picture"
                    className={clsx(stepButton, 'left-0')}
                    onClick={event => {
                      event.stopPropagation();
                      step(-1);
                    }}
                  >
                    <ChevronLeftIcon aria-hidden="true" className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next picture"
                    className={clsx(stepButton, 'right-0')}
                    onClick={event => {
                      event.stopPropagation();
                      step(1);
                    }}
                  >
                    <ChevronRightIcon aria-hidden="true" className="h-6 w-6" />
                  </button>
                </>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
