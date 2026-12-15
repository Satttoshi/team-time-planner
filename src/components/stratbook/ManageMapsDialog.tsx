'use client';

import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  Cross2Icon,
  GearIcon,
  Pencil1Icon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { clsx } from 'clsx';
import { type StratMap } from '@/lib/db/schema';
import { useStratbookContext } from './StratbookProvider';
import { buttonClass, inputClass } from './ui';

type RowMode = 'view' | 'rename' | 'delete';

function MapRow({
  map,
  index,
  count,
  stratCount,
}: {
  map: StratMap;
  index: number;
  count: number;
  stratCount: number;
}) {
  const { renameMap, removeMap, moveMap } = useStratbookContext();
  const params = useParams<{ map?: string }>();
  const router = useRouter();
  const [mode, setMode] = useState<RowMode>('view');
  const [name, setName] = useState(map.name);
  const isCurrent = params.map === map.slug;

  const submitRename = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed === map.name) {
      setMode('view');
      return;
    }
    const renamed = await renameMap(map.id, trimmed);
    setMode('view');
    // the slug follows the name: keep the open map open under its new URL
    if (renamed && isCurrent && renamed.slug !== map.slug) {
      router.replace(`/stratbook/${renamed.slug}`);
    }
  };

  const confirmDelete = async () => {
    await removeMap(map.id);
    if (isCurrent) router.replace('/stratbook');
  };

  if (mode === 'rename') {
    return (
      <li>
        <form onSubmit={submitRename} className="flex items-center gap-2">
          <input
            autoFocus
            aria-label={`New name for ${map.name}`}
            value={name}
            maxLength={60}
            onChange={event => setName(event.target.value)}
            className={inputClass}
          />
          <button type="submit" className={buttonClass.primary}>
            <CheckIcon aria-hidden="true" /> Save
          </button>
          <button
            type="button"
            className={buttonClass.ghost}
            onClick={() => {
              setName(map.name);
              setMode('view');
            }}
          >
            Cancel
          </button>
        </form>
      </li>
    );
  }

  if (mode === 'delete') {
    return (
      <li className="bg-status-unready-bg/40 flex flex-wrap items-center gap-2 rounded-md p-2">
        <p className="text-foreground min-w-0 flex-1 text-sm">
          Delete <strong>{map.name}</strong>
          {stratCount > 0
            ? ` and its ${stratCount} ${stratCount === 1 ? 'strat' : 'strats'}?`
            : '?'}{' '}
          This cannot be undone.
        </p>
        <button
          type="button"
          className={buttonClass.danger}
          onClick={confirmDelete}
        >
          <TrashIcon aria-hidden="true" /> Yes, delete
        </button>
        <button
          type="button"
          className={buttonClass.ghost}
          onClick={() => setMode('view')}
        >
          Cancel
        </button>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-1">
      <span className="min-w-0 flex-1 truncate text-sm font-medium">
        {map.name}
        <span className="text-foreground-muted ml-2 font-normal">
          {stratCount} {stratCount === 1 ? 'strat' : 'strats'}
        </span>
      </span>
      <button
        type="button"
        className={buttonClass.icon}
        aria-label={`Move ${map.name} up`}
        disabled={index === 0}
        onClick={() => moveMap(map.id, -1)}
      >
        <ArrowUpIcon aria-hidden="true" />
      </button>
      <button
        type="button"
        className={buttonClass.icon}
        aria-label={`Move ${map.name} down`}
        disabled={index === count - 1}
        onClick={() => moveMap(map.id, 1)}
      >
        <ArrowDownIcon aria-hidden="true" />
      </button>
      <button
        type="button"
        className={buttonClass.icon}
        aria-label={`Rename ${map.name}`}
        onClick={() => setMode('rename')}
      >
        <Pencil1Icon aria-hidden="true" />
      </button>
      <button
        type="button"
        className={buttonClass.icon}
        aria-label={`Delete ${map.name}`}
        onClick={() => setMode('delete')}
      >
        <TrashIcon aria-hidden="true" />
      </button>
    </li>
  );
}

export function AddMapForm({ onAdded }: { onAdded?: (map: StratMap) => void }) {
  const { book, addMap } = useStratbookContext();
  const [name, setName] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const trimmed = name.trim();
  const duplicate = (book?.maps ?? []).some(
    map => map.name.toLowerCase() === trimmed.toLowerCase()
  );

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed || duplicate) return;
    setIsAdding(true);
    const map = await addMap(trimmed);
    setIsAdding(false);
    if (map) {
      setName('');
      onAdded?.(map);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex items-center gap-2">
        <input
          aria-label="New map name"
          placeholder="New map, e.g. Overpass"
          value={name}
          maxLength={60}
          onChange={event => setName(event.target.value)}
          className={inputClass}
        />
        <button
          type="submit"
          className={buttonClass.primary}
          disabled={!trimmed || duplicate || isAdding}
        >
          <PlusIcon aria-hidden="true" /> Add map
        </button>
      </div>
      {duplicate && (
        <p className="text-status-uncertain text-xs">
          There already is a map with this name.
        </p>
      )}
    </form>
  );
}

export function ManageMapsDialog() {
  const { book } = useStratbookContext();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const maps = book?.maps ?? [];

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className={clsx(buttonClass.icon, 'rounded-full')}
          aria-label="Manage maps"
          title="Add, rename, reorder or delete maps"
        >
          <GearIcon aria-hidden="true" />
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
        <Dialog.Content
          className={clsx(
            'fixed top-1/2 left-1/2 z-50 w-[calc(100vw-16px)] max-w-lg',
            'max-h-[calc(100svh-32px)] overflow-y-auto',
            '-translate-x-1/2 -translate-y-1/2 rounded-lg p-6 shadow-lg',
            'bg-surface-elevated border-border-elevated text-foreground border'
          )}
        >
          <Dialog.Title className="mb-1 text-lg font-semibold">
            Maps
          </Dialog.Title>
          <Dialog.Description className="text-foreground-secondary mb-4 text-sm">
            The map pool of the stratbook. Deleting a map deletes its strats.
          </Dialog.Description>

          {maps.length === 0 ? (
            <p className="text-foreground-muted mb-4 text-sm">No maps yet.</p>
          ) : (
            <ul className="mb-4 flex flex-col gap-1">
              {maps.map((map, index) => (
                <MapRow
                  key={map.id}
                  map={map}
                  index={index}
                  count={maps.length}
                  stratCount={
                    book?.strats.filter(strat => strat.mapId === map.id)
                      .length ?? 0
                  }
                />
              ))}
            </ul>
          )}

          <AddMapForm
            onAdded={map => {
              setOpen(false);
              router.push(`/stratbook/${map.slug}`);
            }}
          />

          <Dialog.Close asChild>
            <button
              type="button"
              aria-label="Close"
              className={clsx(buttonClass.icon, 'absolute top-3 right-3')}
            >
              <Cross2Icon aria-hidden="true" />
            </button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
