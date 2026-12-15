'use client';

import { useCallback, useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { PlusIcon, TrashIcon } from '@radix-ui/react-icons';
import { clsx } from 'clsx';
import { type StratPictureMeta, type StratWithRows } from '@/lib/stratbook';
import { fileToDataUrl } from '@/lib/pictureResize';
import { useStratbookContext } from './StratbookProvider';
import { buttonClass } from './ui';

export const pictureUrl = (id: number) => `/stratbook/pictures/${id}`;

function titleOf(file: File): string {
  return file.name.replace(/\.[^.]+$/, '');
}

export function PictureGallery({
  strat,
  editing,
}: {
  strat: StratWithRows;
  editing: boolean;
}) {
  const { addPicture, removePicture } = useStratbookContext();
  const [zoomed, setZoomed] = useState<StratPictureMeta | null>(null);
  const [uploading, setUploading] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const stratId = strat.id;

  const upload = useCallback(
    async (files: Iterable<File>) => {
      const images = [...files].filter(file => file.type.startsWith('image/'));
      if (images.length === 0) return;
      setError(null);
      setUploading(count => count + images.length);
      for (const file of images) {
        try {
          const dataUrl = await fileToDataUrl(file);
          const added = await addPicture(stratId, titleOf(file), dataUrl);
          if (!added) setError('Could not upload the picture.');
        } catch {
          setError('This picture could not be read.');
        } finally {
          setUploading(count => count - 1);
        }
      }
    },
    [addPicture, stratId]
  );

  // Paste a screenshot anywhere on the page to attach it to this strat
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])];
      if (files.some(file => file.type.startsWith('image/'))) {
        event.preventDefault();
        void upload(files);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [upload]);

  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-xl font-semibold">Pictures</h3>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-[repeat(auto-fill,minmax(240px,320px))]">
        {strat.pictures.map(picture => (
          <figure
            key={picture.id}
            className="bg-surface border-border relative m-0 overflow-hidden rounded-lg border"
          >
            <button
              type="button"
              aria-label={`Enlarge picture: ${picture.title}`}
              onClick={() => setZoomed(picture)}
              className="focus-visible:ring-ring block w-full cursor-zoom-in focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset"
            >
              {/* stored pictures come from our own route, not a remote host */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pictureUrl(picture.id)}
                alt=""
                loading="lazy"
                className="block aspect-square w-full object-cover"
              />
            </button>
            <figcaption className="flex items-center gap-2 px-3 py-2 text-sm font-semibold">
              <span className="min-w-0 flex-1 truncate">
                {picture.title || 'Picture'}
              </span>
              {editing && (
                <button
                  type="button"
                  className={buttonClass.icon}
                  aria-label={`Delete picture: ${picture.title}`}
                  onClick={() => removePicture(stratId, picture.id)}
                >
                  <TrashIcon aria-hidden="true" />
                </button>
              )}
            </figcaption>
          </figure>
        ))}

        <label
          onDragOver={event => event.preventDefault()}
          onDrop={event => {
            event.preventDefault();
            void upload(event.dataTransfer.files);
          }}
          className={clsx(
            'border-border-elevated text-foreground hover:border-primary hover:bg-primary-bg/40 focus-within:ring-ring relative flex min-h-[120px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border-2 border-dashed p-4 text-center focus-within:ring-2',
            uploading > 0 && 'pointer-events-none opacity-60'
          )}
        >
          <PlusIcon aria-hidden="true" className="h-6 w-6" />
          <strong>{uploading > 0 ? 'Uploading…' : 'Add picture'}</strong>
          <span className="text-foreground-secondary text-sm">
            Drop, paste or choose an image
          </span>
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            multiple
            onChange={event => {
              void upload(event.target.files ?? []);
              event.target.value = '';
            }}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-status-unready text-sm">
          {error}
        </p>
      )}

      <Dialog.Root
        open={zoomed !== null}
        onOpenChange={open => {
          if (!open) setZoomed(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/90" />
          <Dialog.Content
            aria-describedby={undefined}
            onClick={() => setZoomed(null)}
            className="text-foreground fixed inset-0 z-50 flex cursor-zoom-out flex-col gap-3 p-4 sm:px-6"
          >
            <div className="flex items-center justify-between gap-4">
              <div>
                <Dialog.Title className="text-lg font-semibold text-white">
                  {zoomed?.title || 'Picture'}
                </Dialog.Title>
                <p className="text-sm text-white/70">Click anywhere to close</p>
              </div>
              <Dialog.Close asChild>
                <button type="button" className={buttonClass.primary}>
                  Close
                </button>
              </Dialog.Close>
            </div>
            {zoomed && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pictureUrl(zoomed.id)}
                alt={zoomed.title}
                className="min-h-0 w-full flex-1 object-contain"
              />
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
