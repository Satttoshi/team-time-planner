'use client';

import { useState } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { STRAT_COLORS, STRAT_SIDES, type StratRow } from '@/lib/db/schema';
import {
  colorForWho,
  getRoster,
  MAX_ROWS_PER_STRAT,
  type RosterEntry,
  type StratWithRows,
} from '@/lib/stratbook';
import { useStratbookContext } from './StratbookProvider';
import {
  buttonClass,
  inputClass,
  Marker,
  MARKER_CLASS,
  pendingRing,
} from './ui';

const ROSTER_LIST_ID = 'stratbook-roster';

function RowEditor({
  strat,
  row,
  index,
  roster,
}: {
  strat: StratWithRows;
  row: StratRow;
  index: number;
  roster: RosterEntry[];
}) {
  const { setRowField, removeRow, moveRow, pendingKeys, flush } =
    useStratbookContext();
  const label = row.who || `row ${index + 1}`;
  const pending = (field: string) =>
    pendingKeys.has(`row:${row.id}:${field}`) && pendingRing;

  return (
    <li className="border-border bg-surface grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-start gap-2 rounded-md border p-2 md:grid-cols-[auto_auto_minmax(0,1fr)_minmax(0,1fr)_minmax(0,2.5fr)_auto]">
      <button
        type="button"
        className={clsx(buttonClass.icon, pending('kind'))}
        title={
          row.kind === 'player'
            ? 'Fixed player – click to make it a spawn slot'
            : 'Taken by spawn – click to make it a fixed player'
        }
        aria-label={`${label}: ${
          row.kind === 'player' ? 'fixed player' : 'taken by spawn'
        }. Switch`}
        onClick={() =>
          setRowField(
            row.id,
            'kind',
            row.kind === 'player' ? 'spawn' : 'player'
          )
        }
      >
        <Marker color="gray" kind={row.kind} />
      </button>

      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className={clsx(buttonClass.icon, pending('color'))}
            aria-label={`Colour of ${label}: ${row.color}`}
            title="Marker colour"
          >
            <Marker color={row.color} kind="player" className="h-5 w-5" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="start"
            sideOffset={4}
            className="bg-surface-elevated border-border-elevated z-50 grid grid-cols-3 gap-1 rounded-md border p-2 shadow-lg"
          >
            {STRAT_COLORS.map(color => (
              <DropdownMenu.Item
                key={color}
                aria-label={color}
                onSelect={() => setRowField(row.id, 'color', color)}
                className={clsx(
                  'data-[highlighted]:ring-ring flex h-9 w-9 cursor-pointer items-center justify-center rounded outline-none data-[highlighted]:ring-2',
                  row.color === color && 'bg-surface'
                )}
              >
                <span
                  className={clsx('h-5 w-5 rounded-full', MARKER_CLASS[color])}
                />
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <input
        aria-label={`Who (row ${index + 1})`}
        placeholder={row.kind === 'player' ? 'Player' : 'Spawn, e.g. 1st spawn'}
        list={row.kind === 'player' ? ROSTER_LIST_ID : undefined}
        value={row.who}
        onChange={event => setRowField(row.id, 'who', event.target.value)}
        onBlur={() => {
          // a known player gets their usual colour, unless one was chosen
          const usual = colorForWho(roster, row.who);
          if (row.kind === 'player' && row.color === 'gray' && usual) {
            setRowField(row.id, 'color', usual);
          }
          void flush();
        }}
        className={clsx(inputClass, 'font-semibold', pending('who'))}
      />

      <div className="flex justify-end md:order-last">
        <button
          type="button"
          className={buttonClass.icon}
          aria-label={`Move ${label} up`}
          disabled={index === 0}
          onClick={() => moveRow(strat.id, row.id, -1)}
        >
          <ArrowUpIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          className={buttonClass.icon}
          aria-label={`Move ${label} down`}
          disabled={index === strat.rows.length - 1}
          onClick={() => moveRow(strat.id, row.id, 1)}
        >
          <ArrowDownIcon aria-hidden="true" />
        </button>
        <button
          type="button"
          className={buttonClass.icon}
          aria-label={`Remove ${label}`}
          onClick={() => removeRow(strat.id, row.id)}
        >
          <TrashIcon aria-hidden="true" />
        </button>
      </div>

      <input
        aria-label={`Position (row ${index + 1})`}
        placeholder="Position"
        value={row.position}
        onChange={event => setRowField(row.id, 'position', event.target.value)}
        onBlur={() => void flush()}
        className={clsx(
          inputClass,
          'col-span-full md:col-span-1',
          pending('position')
        )}
      />
      <textarea
        aria-label={`Job (row ${index + 1})`}
        placeholder="Job: util, timing, what to do"
        rows={1}
        value={row.job}
        onChange={event => setRowField(row.id, 'job', event.target.value)}
        onBlur={() => void flush()}
        className={clsx(
          inputClass,
          'col-span-full field-sizing-content min-h-[34px] resize-none md:col-span-1',
          pending('job')
        )}
      />
    </li>
  );
}

/** Edit mode of a strat. There is no save button: every field saves itself. */
export function StratEditor({
  strat,
  canMoveUp,
  canMoveDown,
  onDone,
  onDeleted,
}: {
  strat: StratWithRows;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onDone: () => void;
  onDeleted: () => void;
}) {
  const {
    book,
    setStratField,
    addRow,
    removeStrat,
    moveStrat,
    pendingKeys,
    flush,
  } = useStratbookContext();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const roster = book ? getRoster(book) : [];
  const pending = (field: string) =>
    pendingKeys.has(`strat:${strat.id}:${field}`) && pendingRing;
  const full = strat.rows.length >= MAX_ROWS_PER_STRAT;

  return (
    <div className="bg-surface-elevated border-primary/60 flex flex-col gap-4 rounded-lg border p-4 sm:p-6">
      <datalist id={ROSTER_LIST_ID}>
        {roster.map(entry => (
          <option key={entry.name} value={entry.name} />
        ))}
      </datalist>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-foreground-secondary text-sm">
          Editing · changes save automatically and show up for everyone.
        </p>
        <button
          type="button"
          className={buttonClass.primary}
          onClick={() => {
            void flush();
            onDone();
          }}
        >
          Done
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
          <span className="text-foreground-secondary text-xs font-medium tracking-wide uppercase">
            Name
          </span>
          <input
            value={strat.name}
            maxLength={60}
            onChange={event =>
              setStratField(strat.id, 'name', event.target.value)
            }
            onBlur={() => void flush()}
            className={twMerge(
              clsx(inputClass, 'text-2xl font-semibold', pending('name'))
            )}
          />
        </label>
        <div
          role="group"
          aria-label="Side"
          className={clsx(
            'border-border-elevated inline-flex overflow-hidden rounded-full border',
            pending('side')
          )}
        >
          {STRAT_SIDES.map(side => (
            <button
              key={side}
              type="button"
              aria-pressed={strat.side === side}
              onClick={() => setStratField(strat.id, 'side', side)}
              className={clsx(
                'min-h-9 px-4 text-sm font-semibold transition-colors',
                strat.side === side
                  ? side === 'T'
                    ? 'bg-side-t text-side-ink'
                    : 'bg-side-ct text-side-ink'
                  : 'text-foreground-secondary hover:bg-surface'
              )}
            >
              {side} side
            </button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-foreground-secondary text-xs font-medium tracking-wide uppercase">
          Note (optional, links become clickable)
        </span>
        <textarea
          rows={2}
          value={strat.note}
          placeholder="e.g. Bad spawns: open windows"
          onChange={event =>
            setStratField(strat.id, 'note', event.target.value)
          }
          onBlur={() => void flush()}
          className={clsx(
            inputClass,
            'field-sizing-content min-h-[58px] resize-none',
            pending('note')
          )}
        />
      </label>

      <div className="flex flex-col gap-2">
        <p className="text-foreground-secondary text-xs font-medium tracking-wide uppercase">
          Who does what
        </p>
        {strat.rows.length === 0 && (
          <p className="text-foreground-muted text-sm">
            No rows yet. Add a fixed player or a spawn slot.
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {strat.rows.map((row, index) => (
            <RowEditor
              key={row.id}
              strat={strat}
              row={row}
              index={index}
              roster={roster}
            />
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={buttonClass.secondary}
            disabled={full}
            onClick={() => addRow(strat.id, 'player')}
          >
            <PlusIcon aria-hidden="true" />
            <Marker color="gray" kind="player" /> Player row
          </button>
          <button
            type="button"
            className={buttonClass.secondary}
            disabled={full}
            onClick={() => addRow(strat.id, 'spawn')}
          >
            <PlusIcon aria-hidden="true" />
            <Marker color="gray" kind="spawn" /> Spawn row
          </button>
          {full && (
            <span className="text-foreground-muted text-sm">
              {MAX_ROWS_PER_STRAT} rows is the maximum.
            </span>
          )}
        </div>
      </div>

      <div className="border-border flex flex-wrap items-center gap-2 border-t pt-4">
        <button
          type="button"
          className={buttonClass.ghost}
          disabled={!canMoveUp}
          onClick={() => moveStrat(strat.id, -1)}
        >
          <ArrowUpIcon aria-hidden="true" /> Move earlier
        </button>
        <button
          type="button"
          className={buttonClass.ghost}
          disabled={!canMoveDown}
          onClick={() => moveStrat(strat.id, 1)}
        >
          <ArrowDownIcon aria-hidden="true" /> Move later
        </button>
        <span className="flex-1" />
        {confirmDelete ? (
          <>
            <span className="text-sm">Delete this strat for everyone?</span>
            <button
              type="button"
              className={buttonClass.danger}
              onClick={async () => {
                await removeStrat(strat.id);
                onDeleted();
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
          </>
        ) : (
          <button
            type="button"
            className={buttonClass.ghost}
            onClick={() => setConfirmDelete(true)}
          >
            <TrashIcon aria-hidden="true" /> Delete strat
          </button>
        )}
      </div>
    </div>
  );
}
