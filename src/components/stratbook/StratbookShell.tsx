'use client';

import { type ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { clsx } from 'clsx';
import { ArrowLeftIcon, Cross2Icon } from '@radix-ui/react-icons';
import { getRoster } from '@/lib/stratbook';
import { STRAT_SIDES } from '@/lib/db/schema';
import { useStratbookContext } from './StratbookProvider';
import { ManageMapsDialog } from './ManageMapsDialog';
import { MARKER_CLASS, Spinner } from './ui';

function SyncStatus() {
  const { isSaving, loadFailed } = useStratbookContext();
  const label = loadFailed
    ? 'Offline – retrying'
    : isSaving
      ? 'Saving…'
      : 'Saved';
  return (
    <span
      role="status"
      className="text-foreground-muted inline-flex items-center gap-1.5 text-xs"
    >
      <span
        aria-hidden="true"
        className={clsx(
          'h-2 w-2 rounded-full',
          loadFailed
            ? 'bg-status-unready'
            : isSaving
              ? 'bg-status-uncertain animate-pulse'
              : 'bg-status-ready'
        )}
      />
      {label}
    </span>
  );
}

function MePicker() {
  const { book, me, setMe } = useStratbookContext();
  const roster = book ? getRoster(book) : [];
  // keep an inactive player selectable while they are the chosen one
  const options =
    me && !roster.some(player => player.id === me.id)
      ? [...roster, me]
      : roster;

  return (
    <label className="inline-flex items-center gap-2">
      <span className="text-foreground-secondary text-sm font-medium">
        I am
      </span>
      <span className="relative inline-flex items-center">
        <span
          aria-hidden="true"
          className={clsx(
            'pointer-events-none absolute left-3 h-3.5 w-3.5 rounded-full',
            me ? MARKER_CLASS[me.color] : 'border-border-elevated border'
          )}
        />
        <select
          value={me ? String(me.id) : ''}
          onChange={event =>
            setMe(event.target.value ? Number(event.target.value) : null)
          }
          className="border-border-elevated bg-surface text-foreground focus-visible:ring-ring h-9 cursor-pointer appearance-none rounded-full border py-0 pr-4 pl-8 text-sm font-semibold focus-visible:ring-2 focus-visible:outline-none"
        >
          <option value="">nobody</option>
          {options.map(player => (
            <option key={player.id} value={player.id}>
              {player.name}
            </option>
          ))}
        </select>
      </span>
    </label>
  );
}

function SideToggle() {
  const { topSide, setTopSide } = useStratbookContext();
  return (
    <div
      role="group"
      aria-label="Side shown on top"
      className="border-border-elevated inline-flex overflow-hidden rounded-full border"
    >
      {STRAT_SIDES.map(side => (
        <button
          key={side}
          type="button"
          aria-pressed={topSide === side}
          onClick={() => setTopSide(side)}
          className={clsx(
            'focus-visible:ring-ring min-h-9 px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset',
            topSide === side
              ? 'bg-primary text-white'
              : 'text-foreground-secondary hover:bg-surface-elevated'
          )}
        >
          {side} on top
        </button>
      ))}
    </div>
  );
}

export function StratbookShell({ children }: { children: ReactNode }) {
  const { book, saveError, dismissSaveError } = useStratbookContext();
  const params = useParams<{ map?: string }>();

  return (
    <div className="bg-background text-foreground min-h-screen">
      <header className="bg-surface border-border z-30 flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2 sm:sticky sm:top-0 sm:px-6">
        <div>
          <Link
            href="/"
            className="text-foreground-muted hover:text-foreground inline-flex items-center gap-1 text-xs font-medium tracking-wide uppercase"
          >
            <ArrowLeftIcon aria-hidden="true" className="h-3 w-3" />
            Team planner
          </Link>
          <h1 className="text-xl leading-snug font-semibold">Stratbook</h1>
        </div>

        <nav
          aria-label="Map"
          className="flex flex-1 flex-wrap items-center gap-2 sm:pl-2"
        >
          {book?.maps.map(map => {
            const current = params.map === map.slug;
            return (
              <Link
                key={map.id}
                href={`/stratbook/${map.slug}`}
                aria-current={current ? 'page' : undefined}
                className={clsx(
                  'focus-visible:ring-ring inline-flex min-h-9 items-center rounded-full border px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                  current
                    ? 'border-primary bg-primary text-white'
                    : 'border-border-elevated text-foreground-secondary hover:bg-surface-elevated hover:text-foreground'
                )}
              >
                {map.name}
              </Link>
            );
          })}
          {book && <ManageMapsDialog />}
        </nav>

        <div className="flex flex-wrap items-center gap-3">
          <SyncStatus />
          <MePicker />
          <SideToggle />
        </div>
      </header>

      {saveError && (
        <div
          role="alert"
          className="bg-status-unready-bg text-status-unready flex items-center justify-between gap-3 px-4 py-2 text-sm sm:px-6"
        >
          {saveError}
          <button
            type="button"
            aria-label="Dismiss"
            onClick={dismissSaveError}
            className="rounded p-1 hover:brightness-125"
          >
            <Cross2Icon aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      )}

      {book ? children : <Spinner label="Loading stratbook" />}
    </div>
  );
}
