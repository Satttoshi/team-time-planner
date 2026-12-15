'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import { DragHandleDots2Icon, PlusIcon } from '@radix-ui/react-icons';
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type StratMap, type StratSide } from '@/lib/db/schema';
import {
  getStratType,
  isMyRow,
  stratsFor,
  type StratWithRows,
} from '@/lib/stratbook';
import { useStratbookContext } from './StratbookProvider';
import { NoteCard } from './NoteCard';
import {
  buttonClass,
  HIGHLIGHT_BG,
  HIGHLIGHT_BG_PHONE,
  inputClass,
  Marker,
  SIDE_BG,
  SIDE_BORDER,
  SideBadge,
  TypeBadge,
} from './ui';

export function StratCard({
  strat,
  number,
  href,
}: {
  strat: StratWithRows;
  number: number;
  href: string;
}) {
  const { me } = useStratbookContext();
  const pictureCount = strat.pictures.length;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: strat.id });

  return (
    <article
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      // The whole card can be dragged with mouse or finger; keyboard users
      // use the grip button (the card itself stays a plain link).
      onPointerDown={event => listeners?.onPointerDown?.(event)}
      onTouchStart={event => listeners?.onTouchStart?.(event)}
      className={clsx(
        'bg-surface border-border hover:border-primary focus-within:border-primary relative flex flex-col gap-2.5 rounded-lg border p-4 transition-colors',
        isDragging && 'border-primary z-20 cursor-grabbing opacity-90 shadow-xl'
      )}
    >
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={clsx(
            'text-side-ink inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-sm font-semibold',
            SIDE_BG[strat.side]
          )}
        >
          {number}
        </span>
        <h4 className="min-w-0 flex-1 text-lg leading-snug font-semibold break-words">
          {/* the name is the real link; its hit area covers the whole card */}
          <Link
            href={href}
            draggable={false}
            className="after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none"
          >
            {strat.name || 'Untitled strat'}
          </Link>
        </h4>
        <TypeBadge type={getStratType(strat.rows)} />
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${strat.name || 'strat'}`}
          title="Drag to reorder"
          className="text-foreground-muted hover:text-foreground focus-visible:ring-ring relative z-10 -mr-2 flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded focus-visible:ring-2 focus-visible:outline-none"
        >
          <DragHandleDots2Icon aria-hidden="true" />
        </button>
      </div>

      {strat.rows.length > 0 && (
        <ul className="grid grid-cols-[14px_max-content_minmax(0,1fr)] items-start gap-x-3 gap-y-1.5 sm:grid-cols-[14px_max-content_fit-content(130px)_minmax(0,1fr)]">
          {strat.rows.map(row => {
            const mine = isMyRow(row, me);
            // "that's me": one band across the row. The cells stretch to the
            // row height so an empty position still carries the highlight.
            const band =
              mine &&
              clsx(
                HIGHLIGHT_BG[strat.side],
                '-my-0.5 self-stretch py-0.5 font-semibold'
              );
            return (
              <li key={row.id} className="contents" data-mine={mine}>
                <span className="flex pt-1">
                  <Marker color={row.color} kind={row.kind} />
                </span>
                <span
                  className={clsx(
                    'font-semibold',
                    band,
                    mine && '-mx-1.5 rounded-l px-1.5'
                  )}
                >
                  <span className="sr-only">
                    {mine ? 'You: ' : ''}
                    {row.kind === 'spawn' ? 'By spawn: ' : ''}
                  </span>
                  {row.who || '–'}
                </span>
                <span
                  className={clsx(
                    'col-start-3 flex min-w-0 flex-wrap gap-x-2 sm:contents',
                    mine && HIGHLIGHT_BG_PHONE[strat.side],
                    mine &&
                      'max-sm:-mx-1.5 max-sm:-my-0.5 max-sm:self-stretch max-sm:rounded-r max-sm:px-1.5 max-sm:py-0.5 max-sm:font-semibold'
                  )}
                >
                  <span
                    className={clsx(
                      'text-foreground-secondary',
                      mine && 'sm:-mx-1.5 sm:px-1.5',
                      mine && 'max-sm:bg-transparent',
                      band
                    )}
                  >
                    {row.position}
                  </span>
                  <span
                    className={clsx(
                      'min-w-0 break-words',
                      mine && 'sm:-mx-1.5 sm:rounded-r sm:px-1.5',
                      mine && 'max-sm:bg-transparent',
                      band
                    )}
                  >
                    {row.job}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {strat.note && (
        <div className="mt-auto">
          <NoteCard text={strat.note} side={strat.side} />
        </div>
      )}
      {pictureCount > 0 && (
        <p className="text-foreground-muted text-sm">
          {pictureCount} {pictureCount === 1 ? 'picture' : 'pictures'} in
          details
        </p>
      )}
    </article>
  );
}

function AddStratForm({ map, side }: { map: StratMap; side: StratSide }) {
  const { addStrat } = useStratbookContext();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [isAdding, setIsAdding] = useState(false);

  if (!open) {
    return (
      <button
        type="button"
        className={clsx(buttonClass.ghost, 'ml-auto')}
        onClick={() => setOpen(true)}
      >
        <PlusIcon aria-hidden="true" /> Add {side} strat
      </button>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setIsAdding(true);
    const strat = await addStrat(map.id, side, trimmed);
    setIsAdding(false);
    if (strat) {
      // straight into the editor: a new strat is only a name so far
      router.push(`/stratbook/${map.slug}/${strat.id}`);
    }
  };

  return (
    <form onSubmit={submit} className="ml-auto flex items-center gap-2">
      <input
        autoFocus
        aria-label={`Name of the new ${side} strat`}
        placeholder="Strat name"
        value={name}
        maxLength={60}
        onChange={event => setName(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Escape') setOpen(false);
        }}
        className={clsx(inputClass, 'w-44')}
      />
      <button
        type="submit"
        className={buttonClass.primary}
        disabled={!name.trim() || isAdding}
      >
        Create
      </button>
      <button
        type="button"
        className={buttonClass.ghost}
        onClick={() => setOpen(false)}
      >
        Cancel
      </button>
    </form>
  );
}

function Legend() {
  return (
    <>
      <span className="inline-flex items-center gap-1.5">
        <Marker color="gray" kind="player" /> fixed player
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Marker color="gray" kind="spawn" /> by spawn
      </span>
    </>
  );
}

/* v8 ignore next -- only runs at the end of a real drag */
const swallowClick = (event: MouseEvent) => event.preventDefault();

/** The cards of one side; drag a card to change the order for everyone. */
function SortableStrats({
  map,
  list,
}: {
  map: StratMap;
  list: StratWithRows[];
}) {
  const { sortStrats } = useStratbookContext();
  const sensors = useSensors(
    // a few pixels of movement start a drag, so a plain click still opens
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    // touch: press and hold, so swiping still scrolls the page
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );
  const ids = list.map(strat => strat.id);

  /* v8 ignore start -- dnd-kit drags cannot be simulated in jsdom; covered
     by manual testing (same as PlayerOrderSection) */
  // Dropping a card releases the mouse over its own link. dnd-kit keeps that
  // click from React but not from the browser, which would follow the link.
  const handleDragStart = () => {
    document.addEventListener('click', swallowClick, { capture: true });
  };
  const releaseClick = () => {
    // after the click that ends the drag (if any) has been dispatched
    setTimeout(() => {
      document.removeEventListener('click', swallowClick, { capture: true });
    }, 0);
  };
  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    releaseClick();
    if (!over || active.id === over.id) return;
    const from = ids.indexOf(Number(active.id));
    const to = ids.indexOf(Number(over.id));
    if (from < 0 || to < 0) return;
    sortStrats(arrayMove(ids, from, to));
  };
  /* v8 ignore stop */

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={releaseClick}
    >
      <SortableContext items={ids} strategy={rectSortingStrategy}>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(420px,100%),1fr))] gap-4">
          {list.map((strat, index) => (
            <StratCard
              key={strat.id}
              strat={strat}
              number={index + 1}
              href={`/stratbook/${map.slug}/${strat.id}`}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

export function MapNotFound({ slug }: { slug: string }) {
  return (
    <main className="flex flex-col items-start gap-3 p-6">
      <h2 className="text-2xl font-semibold">No map “{slug}”</h2>
      <p className="text-foreground-secondary">
        It may have been renamed or deleted. Pick a map above.
      </p>
      <Link href="/stratbook" className={buttonClass.secondary}>
        Go to the stratbook
      </Link>
    </main>
  );
}

export function MapOverview({ slug }: { slug: string }) {
  const { book, topSide } = useStratbookContext();
  const map = book?.maps.find(item => item.slug === slug);
  if (!book) return null;
  if (!map) return <MapNotFound slug={slug} />;

  const order: StratSide[] = topSide === 'T' ? ['T', 'CT'] : ['CT', 'T'];
  const total = book.strats.filter(strat => strat.mapId === map.id).length;

  return (
    <main className="@container flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-2xl font-semibold">{map.name}</h2>
        <div className="text-foreground-secondary flex flex-wrap items-center gap-4 text-sm">
          <Legend />
          <span>
            {total} {total === 1 ? 'strat' : 'strats'} · click to open, drag to
            reorder
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 @min-[1700px]:grid-cols-2 @min-[1700px]:items-start">
        {order.map(side => {
          const list = stratsFor(book, map.id, side);
          return (
            <section key={side} className="flex min-w-0 flex-col gap-3">
              <div
                className={clsx(
                  'flex flex-wrap items-center gap-3 border-b-2 pb-2',
                  SIDE_BORDER[side]
                )}
              >
                <h3 className="leading-none">
                  <SideBadge side={side} />
                </h3>
                <span className="text-foreground-secondary text-sm">
                  {list.length} {list.length === 1 ? 'strat' : 'strats'}
                </span>
                <AddStratForm map={map} side={side} />
              </div>
              {list.length === 0 && (
                <p className="text-foreground-secondary">
                  No strats for this side yet.
                </p>
              )}
              <SortableStrats map={map} list={list} />
            </section>
          );
        })}
      </div>
    </main>
  );
}
