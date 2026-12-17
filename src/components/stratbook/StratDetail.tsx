'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { clsx } from 'clsx';
import {
  ArchiveIcon,
  ChevronLeftIcon,
  DotsHorizontalIcon,
  ResetIcon,
  TrashIcon,
  UpdateIcon,
} from '@radix-ui/react-icons';
import { getStratType, stratsFor, type StratWithRows } from '@/lib/stratbook';
import { useStratbookContext } from './StratbookProvider';
import { MapNotFound } from './MapOverview';
import { NoteCard } from './NoteCard';
import { PictureGallery } from './PictureGallery';
import { StratRows } from './StratRows';
import {
  buttonClass,
  cellClass,
  Marker,
  pendingRing,
  SideBadge,
  TypeBadge,
} from './ui';

const menuItem =
  'data-[highlighted]:bg-surface flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40';

/**
 * The note reads as a card (with clickable links) and turns into a text box
 * when clicked; an empty note is a quiet "Add a note" line.
 */
function NoteField({ strat }: { strat: StratWithRows }) {
  const { setStratField, pendingKeys, flush } = useStratbookContext();
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <textarea
        autoFocus
        aria-label="Note"
        rows={2}
        value={strat.note}
        placeholder="Note, e.g. Bad spawns: open windows. Links become clickable."
        onChange={event => setStratField(strat.id, 'note', event.target.value)}
        onFocus={event => {
          const end = event.target.value.length;
          event.target.setSelectionRange(end, end);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
        onBlur={() => {
          setEditing(false);
          void flush();
        }}
        className={clsx(
          cellClass,
          'border-border-elevated field-sizing-content min-h-[58px] resize-none text-lg',
          pendingKeys.has(`strat:${strat.id}:note`) && pendingRing
        )}
      />
    );
  }

  if (!strat.note) {
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        className={clsx(
          cellClass,
          'text-foreground-muted w-auto self-start text-left text-sm'
        )}
      >
        + Add a note
      </button>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Edit note"
      title="Click to edit the note"
      onClick={event => {
        // links inside the note stay links
        if (event.target instanceof HTMLAnchorElement) return;
        setEditing(true);
      }}
      onKeyDown={event => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          setEditing(true);
        }
      }}
      className="hover:ring-border-elevated focus-visible:ring-ring cursor-text rounded-md hover:ring-1 focus-visible:ring-2 focus-visible:outline-none"
    >
      <NoteCard text={strat.note} side={strat.side} large />
    </div>
  );
}

function StratMenu({
  strat,
  onDelete,
}: {
  strat: StratWithRows;
  onDelete: () => void;
}) {
  const { setStratField, setStratActive } = useStratbookContext();
  const otherSide = strat.side === 'T' ? 'CT' : 'T';

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={buttonClass.secondary}
          aria-label="Strat options"
        >
          <DotsHorizontalIcon aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className="bg-surface-elevated border-border-elevated text-foreground z-50 min-w-52 rounded-md border p-1.5 shadow-lg"
        >
          <DropdownMenu.Item
            className={menuItem}
            onSelect={() => setStratField(strat.id, 'side', otherSide)}
          >
            <UpdateIcon aria-hidden="true" /> Switch to {otherSide} side
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuItem}
            onSelect={() => setStratActive(strat.id, !strat.isActive)}
          >
            {strat.isActive ? (
              <>
                <ArchiveIcon aria-hidden="true" /> Set inactive
              </>
            ) : (
              <>
                <ResetIcon aria-hidden="true" /> Set active
              </>
            )}
          </DropdownMenu.Item>
          <DropdownMenu.Separator className="bg-border my-1.5 h-px" />
          <DropdownMenu.Item
            className={clsx(menuItem, 'text-status-unready')}
            onSelect={onDelete}
          >
            <TrashIcon aria-hidden="true" /> Delete strat…
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function StratDetail({
  slug,
  stratId,
}: {
  slug: string;
  stratId: number;
}) {
  const {
    book,
    topSide,
    setStratField,
    setStratActive,
    removeStrat,
    pendingKeys,
    flush,
  } = useStratbookContext();
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!book) return null;

  const map = book.maps.find(item => item.slug === slug);
  if (!map) return <MapNotFound slug={slug} />;
  const overviewHref = `/stratbook/${map.slug}`;

  const strat = book.strats.find(
    item => item.id === stratId && item.mapId === map.id
  );
  if (!strat) {
    return (
      <main className="flex flex-col items-start gap-3 p-6">
        <h2 className="text-2xl font-semibold">This strat is gone</h2>
        <p className="text-foreground-secondary">
          Someone deleted it, or the link is wrong.
        </p>
        <Link href={overviewHref} className={buttonClass.secondary}>
          <ChevronLeftIcon aria-hidden="true" /> {map.name} overview
        </Link>
      </main>
    );
  }

  // same order as the overview: the top side first, then the other
  const flat = [
    ...stratsFor(book, map.id, topSide),
    ...stratsFor(book, map.id, topSide === 'T' ? 'CT' : 'T'),
  ];
  // an inactive strat is not in that list: it sits between the last and the
  // first, so Previous / Next lead back into the active ones
  const position = flat.findIndex(item => item.id === strat.id);
  const others = flat.filter(item => item.id !== strat.id);
  const previous =
    flat[
      position < 0
        ? flat.length - 1
        : (position - 1 + flat.length) % flat.length
    ];
  const next = flat[(position + 1) % flat.length];
  const sameSide = stratsFor(book, map.id, strat.side);
  const sideIndex = sameSide.findIndex(item => item.id === strat.id);

  return (
    <main className="mx-auto flex max-w-[1240px] flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={overviewHref} className={buttonClass.secondary}>
          <ChevronLeftIcon aria-hidden="true" /> Overview
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {others.length > 0 && previous && next && (
            <>
              <Link
                href={`${overviewHref}/${previous.id}`}
                className={clsx(buttonClass.ghost, 'max-w-56')}
              >
                <span className="truncate">Previous: {previous.name}</span>
              </Link>
              <Link
                href={`${overviewHref}/${next.id}`}
                className={clsx(buttonClass.ghost, 'max-w-56')}
              >
                <span className="truncate">Next: {next.name}</span>
              </Link>
            </>
          )}
          <StratMenu strat={strat} onDelete={() => setConfirmDelete(true)} />
        </div>
      </div>

      {confirmDelete && (
        <div
          role="alertdialog"
          aria-label="Delete strat"
          className="bg-status-unready-bg/40 border-status-unready/40 flex flex-wrap items-center gap-2 rounded-lg border p-3"
        >
          <p className="min-w-0 flex-1 text-sm">
            Delete <strong>{strat.name || 'this strat'}</strong> for everyone?
            This cannot be undone.
          </p>
          <button
            type="button"
            className={buttonClass.danger}
            onClick={async () => {
              await removeStrat(strat.id);
              router.replace(overviewHref);
            }}
          >
            <TrashIcon aria-hidden="true" /> Yes, delete
          </button>
          <button
            type="button"
            className={buttonClass.ghost}
            onClick={() => setConfirmDelete(false)}
          >
            Cancel
          </button>
        </div>
      )}

      {!strat.isActive && (
        <div
          role="status"
          className="border-border-elevated bg-surface-elevated flex flex-wrap items-center gap-2 rounded-lg border border-dashed p-3"
        >
          <p className="text-foreground-secondary min-w-0 flex-1 text-sm">
            <strong className="text-foreground">Inactive.</strong> Kept with
            everything in it, but out of the numbered list on the overview.
          </p>
          <button
            type="button"
            className={buttonClass.secondary}
            onClick={() => setStratActive(strat.id, true)}
          >
            <ResetIcon aria-hidden="true" /> Set active
          </button>
        </div>
      )}

      <div className="bg-surface border-border flex flex-col gap-4 rounded-lg border p-4 sm:p-6">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-3">
            <SideBadge side={strat.side} />
            <p className="text-foreground-secondary text-xs font-medium tracking-wide uppercase">
              {map.name} ·{' '}
              {strat.isActive ? `strat ${sideIndex + 1}` : 'inactive'}
            </p>
            <TypeBadge type={getStratType(strat.rows)} />
          </div>
          <h2 className="-mx-2">
            <input
              aria-label="Strat name"
              placeholder="Strat name"
              value={strat.name}
              maxLength={60}
              onChange={event =>
                setStratField(strat.id, 'name', event.target.value)
              }
              onKeyDown={event => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
              onBlur={() => void flush()}
              className={clsx(
                cellClass,
                'text-3xl font-semibold sm:text-4xl',
                pendingKeys.has(`strat:${strat.id}:name`) && pendingRing
              )}
            />
          </h2>
        </div>

        <NoteField strat={strat} />
        <StratRows strat={strat} />

        <div className="text-foreground-secondary flex flex-wrap items-center gap-4 text-sm">
          <span className="inline-flex items-center gap-1.5">
            <Marker color="gray" kind="player" /> fixed player
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Marker color="gray" kind="spawn" /> taken by spawn
          </span>
        </div>
      </div>

      <PictureGallery strat={strat} />
    </main>
  );
}
