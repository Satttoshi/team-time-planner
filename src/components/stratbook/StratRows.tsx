'use client';

import { type KeyboardEvent } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  Cross2Icon,
  PlusIcon,
  TrashIcon,
} from '@radix-ui/react-icons';
import { clsx } from 'clsx';
import {
  STRAT_COLORS,
  STRAT_ROW_KINDS,
  type Player,
  type StratRow,
  type StratRowKind,
} from '@/lib/db/schema';
import {
  findPlayerByName,
  getRoster,
  isMyRow,
  MAX_ROWS_PER_STRAT,
  type StratRowField,
  type StratWithRows,
} from '@/lib/stratbook';
import { useStratbookContext } from './StratbookProvider';
import {
  buttonClass,
  cellClass,
  HIGHLIGHT_BG,
  Marker,
  MARKER_CLASS,
  pendingRing,
} from './ui';

const KIND_LABEL: Record<StratRowKind, string> = {
  player: 'Fixed player',
  spawn: 'Taken by spawn',
};

const menuItem =
  'data-[highlighted]:bg-surface flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm outline-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-40';

/** Like a spreadsheet: Enter goes one row down, Shift+Enter one row up. */
function moveFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
  const cell = event.currentTarget;
  const field = cell.dataset.field;
  const rows = cell.closest('[data-rows]');
  if (!field || !rows) return;
  event.preventDefault();
  const column = [
    ...rows.querySelectorAll<HTMLElement>(`[data-field="${field}"]`),
  ];
  const next = column[column.indexOf(cell) + (event.shiftKey ? -1 : 1)];
  if (next) {
    next.focus();
  } else {
    cell.blur();
  }
}

function RowMenu({
  strat,
  row,
  index,
  label,
}: {
  strat: StratWithRows;
  row: StratRow;
  index: number;
  label: string;
}) {
  const { setRowField, setPlayerColor, removeRow, moveRow, pendingKeys } =
    useStratbookContext();
  const pending =
    pendingKeys.has(`row:${row.id}:kind`) ||
    pendingKeys.has(`row:${row.id}:color`);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className={clsx(buttonClass.icon, pending && pendingRing)}
          aria-label={`Row options for ${label}`}
          title="Type, colour, move, delete"
        >
          <Marker color={row.color} kind={row.kind} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="bg-surface-elevated border-border-elevated text-foreground z-50 min-w-52 rounded-md border p-1.5 shadow-lg"
        >
          {STRAT_ROW_KINDS.map(kind => (
            <DropdownMenu.Item
              key={kind}
              className={clsx(menuItem, row.kind === kind && 'font-semibold')}
              onSelect={() => setRowField(row.id, 'kind', kind)}
            >
              <Marker color="gray" kind={kind} />
              {KIND_LABEL[kind]}
              {row.kind === kind && <span className="ml-auto">✓</span>}
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="bg-border my-1.5 h-px" />
          <DropdownMenu.Group
            aria-label={
              row.playerId === null
                ? 'Marker colour'
                : `Colour of ${row.who} in every strat`
            }
            className="grid grid-cols-9 gap-0.5 px-1"
          >
            {STRAT_COLORS.map(color => (
              <DropdownMenu.Item
                key={color}
                aria-label={color}
                onSelect={() =>
                  // a planner player has one colour, shared by all their rows
                  row.playerId === null
                    ? setRowField(row.id, 'color', color)
                    : setPlayerColor(row.playerId, color)
                }
                className={clsx(
                  'data-[highlighted]:ring-ring flex h-7 w-7 cursor-pointer items-center justify-center rounded outline-none data-[highlighted]:ring-2',
                  row.color === color && 'bg-surface'
                )}
              >
                <span
                  className={clsx('h-4 w-4 rounded-full', MARKER_CLASS[color])}
                />
              </DropdownMenu.Item>
            ))}
          </DropdownMenu.Group>
          <DropdownMenu.Separator className="bg-border my-1.5 h-px" />
          <DropdownMenu.Item
            className={menuItem}
            disabled={index === 0}
            onSelect={() => moveRow(strat.id, row.id, -1)}
          >
            <ArrowUpIcon aria-hidden="true" /> Move up
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={menuItem}
            disabled={index === strat.rows.length - 1}
            onSelect={() => moveRow(strat.id, row.id, 1)}
          >
            <ArrowDownIcon aria-hidden="true" /> Move down
          </DropdownMenu.Item>
          <DropdownMenu.Item
            className={clsx(menuItem, 'text-status-unready')}
            onSelect={() => removeRow(strat.id, row.id)}
          >
            <TrashIcon aria-hidden="true" /> Delete row
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/**
 * Every roster player, whoever the row has now: one click swaps the player.
 * The same player may take several rows of a strat (handy while reshuffling).
 */
function PlayerPicker({
  row,
  index,
  roster,
}: {
  row: StratRow;
  index: number;
  roster: Player[];
}) {
  const { setRowPlayer } = useStratbookContext();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`Pick player (row ${index + 1})`}
          title="Pick a player"
          className="text-foreground-muted hover:bg-surface-elevated hover:text-foreground focus-visible:ring-ring inline-flex h-8 w-7 shrink-0 items-center justify-center rounded-md focus-visible:ring-2 focus-visible:outline-none"
        >
          <ChevronDownIcon aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="bg-surface-elevated border-border-elevated text-foreground z-50 max-h-80 min-w-44 overflow-y-auto rounded-md border p-1.5 shadow-lg"
        >
          {roster.map(player => {
            const current = row.playerId === player.id;
            return (
              <DropdownMenu.Item
                key={player.id}
                className={clsx(menuItem, current && 'font-semibold')}
                onSelect={() => {
                  if (!current) setRowPlayer(row.id, player);
                }}
              >
                <Marker color={player.color} kind="player" />
                {player.name}
                {current && <span className="ml-auto">✓</span>}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

function Row({
  strat,
  row,
  index,
  roster,
}: {
  strat: StratWithRows;
  row: StratRow;
  index: number;
  roster: Player[];
}) {
  const { me, setRowField, setRowPlayer, removeRow, pendingKeys, flush } =
    useStratbookContext();
  const mine = isMyRow(row, me);
  const label = row.who || `row ${index + 1}`;
  const pending = (field: StratRowField) =>
    pendingKeys.has(`row:${row.id}:${field}`) && pendingRing;

  return (
    <li
      data-mine={mine}
      className={clsx(
        'grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_auto] items-start gap-x-1 px-2 py-1.5 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_minmax(0,3fr)_auto]',
        mine && HIGHLIGHT_BG[strat.side]
      )}
    >
      <RowMenu strat={strat} row={row} index={index} label={label} />
      <div className="flex min-w-0 items-center gap-0.5">
        {mine && <span className="sr-only">You: </span>}
        <input
          data-field="who"
          aria-label={`Who (row ${index + 1})`}
          placeholder={row.kind === 'player' ? 'Player' : 'Spawn slot'}
          value={row.who}
          onChange={event => {
            const value = event.target.value;
            // A planner player's exact name links the row to that player;
            // anything else ("Yush / Daniel", a stand-in) stays free text.
            // No match while a space is being typed, so "Dimi / …" works.
            const player =
              row.kind === 'player' && value === value.trim()
                ? findPlayerByName(roster, value)
                : undefined;
            if (player) {
              setRowPlayer(row.id, player);
              return;
            }
            if (row.playerId !== null) setRowPlayer(row.id, null);
            setRowField(row.id, 'who', value);
          }}
          onKeyDown={moveFocus}
          onBlur={() => void flush()}
          className={clsx(
            cellClass,
            'font-semibold',
            pending('who'),
            pendingKeys.has(`row:${row.id}:playerId`) && pendingRing
          )}
        />
        {row.kind === 'player' && roster.length > 0 && (
          <PlayerPicker row={row} index={index} roster={roster} />
        )}
        {mine && (
          <span
            aria-hidden="true"
            className="border-border-elevated shrink-0 rounded-full border px-2 text-xs font-medium"
          >
            You
          </span>
        )}
      </div>
      <input
        data-field="position"
        aria-label={`Position (row ${index + 1})`}
        placeholder="Position"
        value={row.position}
        onChange={event => setRowField(row.id, 'position', event.target.value)}
        onKeyDown={moveFocus}
        onBlur={() => void flush()}
        className={clsx(
          cellClass,
          'text-foreground-secondary',
          pending('position')
        )}
      />
      <button
        type="button"
        className={clsx(
          buttonClass.icon,
          'hover:text-status-unready md:order-last'
        )}
        aria-label={`Remove ${label}`}
        title="Remove this row"
        onClick={() => removeRow(strat.id, row.id)}
      >
        <Cross2Icon aria-hidden="true" />
      </button>
      <textarea
        data-field="job"
        aria-label={`Job (row ${index + 1})`}
        placeholder="Job: util, timing, what to do"
        rows={1}
        value={row.job}
        onChange={event => setRowField(row.id, 'job', event.target.value)}
        onKeyDown={moveFocus}
        onBlur={() => void flush()}
        className={clsx(
          cellClass,
          'col-span-2 col-start-2 field-sizing-content resize-none md:col-span-1 md:col-start-auto md:text-lg',
          pending('job')
        )}
      />
    </li>
  );
}

/**
 * The "who does what" sheet of a strat. Every cell is a live input: click and
 * type, like in a spreadsheet. The marker in front of a row opens its options.
 */
export function StratRows({ strat }: { strat: StratWithRows }) {
  const { book, addRow } = useStratbookContext();
  const roster = book ? getRoster(book) : [];
  const full = strat.rows.length >= MAX_ROWS_PER_STRAT;

  return (
    <div className="flex flex-col gap-2">
      <div className="border-border overflow-hidden rounded-lg border">
        <div
          aria-hidden="true"
          className="bg-surface-elevated text-foreground-secondary hidden grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_minmax(0,3fr)_auto] gap-x-1 px-2 py-2 text-xs font-semibold tracking-wide uppercase md:grid"
        >
          <span className="w-9" />
          <span className="px-2">Who</span>
          <span className="px-2">Position</span>
          <span className="px-2">Job</span>
          <span className="w-9" />
        </div>
        {strat.rows.length === 0 ? (
          <p className="text-foreground-secondary px-4 py-3">
            No rows yet. Add who does what below.
          </p>
        ) : (
          <ul data-rows className="divide-border divide-y">
            {strat.rows.map((row, index) => (
              <Row
                key={row.id}
                strat={strat}
                row={row}
                index={index}
                roster={roster}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="text-foreground-secondary flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <button
          type="button"
          className={buttonClass.ghost}
          disabled={full}
          onClick={() => addRow(strat.id, 'player')}
        >
          <PlusIcon aria-hidden="true" />
          <Marker color="gray" kind="player" /> Player row
        </button>
        <button
          type="button"
          className={buttonClass.ghost}
          disabled={full}
          onClick={() => addRow(strat.id, 'spawn')}
        >
          <PlusIcon aria-hidden="true" />
          <Marker color="gray" kind="spawn" /> Spawn row
        </button>
        <span className="ml-auto">
          {full
            ? `${MAX_ROWS_PER_STRAT} rows is the maximum.`
            : 'Click any cell to edit · Enter moves down · ▾ swaps the player · click a marker for type and colour'}
        </span>
      </div>
    </div>
  );
}
