'use client';

import { useState, type FormEvent, type SyntheticEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  DragHandleDots2Icon,
  ImageIcon,
  PersonIcon,
  PlusIcon,
} from '@radix-ui/react-icons';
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
import { STRAT_SIDES, type StratMap, type StratSide } from '@/lib/db/schema';
import {
  getStratType,
  isMyRow,
  columnCount,
  dealIntoColumns,
  rowsForMe,
  STRAT_DENSITIES,
  stratsFor,
  type StratDensity,
  type StratWithRows,
} from '@/lib/stratbook';
import { useElementWidth } from '@/hooks/useElementWidth';
import { useStratbookContext } from './StratbookProvider';
import { NoteCard } from './NoteCard';
import { PictureLightbox, pictureUrl } from './PictureLightbox';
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

/**
 * React events bubble out of portals, so a press in the enlarged picture
 * (rendered elsewhere in the document) would otherwise start dragging the card.
 */
function isInside(event: SyntheticEvent<HTMLElement>): boolean {
  return (
    event.target instanceof Node && event.currentTarget.contains(event.target)
  );
}

export function StratCard({
  strat,
  number,
  href,
}: {
  strat: StratWithRows;
  /** Its place in the numbered list; null for an inactive strat. */
  number: number | null;
  href: string;
}) {
  const {
    me,
    density,
    showPictures,
    onlyMine,
    collapsedStrats,
    toggleStratCollapsed,
  } = useStratbookContext();
  const [zoomed, setZoomed] = useState<number | null>(null);
  const pictureCount = strat.pictures.length;
  const compact = density === 'compact';
  const collapsed = collapsedStrats.has(strat.id);
  const rows = onlyMine ? rowsForMe(strat.rows, me) : strat.rows;
  const title = strat.name || 'strat';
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
      onPointerDown={event => {
        if (isInside(event)) listeners?.onPointerDown?.(event);
      }}
      onTouchStart={event => {
        if (isInside(event)) listeners?.onTouchStart?.(event);
      }}
      className={clsx(
        'bg-surface border-border hover:border-primary focus-within:border-primary relative flex flex-col rounded-lg border transition-colors',
        compact ? 'gap-1.5 p-3' : 'gap-2.5 p-4',
        collapsed && 'py-2',
        number === null && 'border-dashed opacity-70 hover:opacity-100',
        isDragging && 'border-primary z-20 cursor-grabbing opacity-90 shadow-xl'
      )}
    >
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className={clsx(
            'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-sm font-semibold',
            number === null
              ? 'border-border-elevated text-foreground-muted border'
              : clsx('text-side-ink', SIDE_BG[strat.side])
          )}
        >
          {number ?? '–'}
        </span>
        <h4
          className={clsx(
            'min-w-0 flex-1 leading-snug font-semibold break-words',
            compact ? 'text-base' : 'text-lg'
          )}
        >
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
          aria-expanded={!collapsed}
          aria-label={`${collapsed ? 'Expand' : 'Collapse'} ${title}`}
          title={collapsed ? 'Show this strat' : 'Fold this strat to its title'}
          onClick={() => toggleStratCollapsed(strat.id)}
          className="text-foreground-muted hover:text-foreground hover:bg-surface-elevated focus-visible:ring-ring relative z-10 -mr-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded focus-visible:ring-2 focus-visible:outline-none"
        >
          {collapsed ? (
            <ChevronDownIcon aria-hidden="true" />
          ) : (
            <ChevronUpIcon aria-hidden="true" />
          )}
        </button>
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${title}`}
          title="Drag to reorder"
          className="text-foreground-muted hover:text-foreground focus-visible:ring-ring relative z-10 -mr-2 flex h-8 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded focus-visible:ring-2 focus-visible:outline-none"
        >
          <DragHandleDots2Icon aria-hidden="true" />
        </button>
      </div>

      {!collapsed && onlyMine && rows.length === 0 && strat.rows.length > 0 && (
        <p className="text-foreground-muted text-sm">
          No job for you in this strat.
        </p>
      )}
      {!collapsed && rows.length > 0 && (
        <ul
          className={clsx(
            'grid grid-cols-[14px_max-content_minmax(0,1fr)] items-start gap-x-3 sm:grid-cols-[14px_max-content_fit-content(130px)_minmax(0,1fr)]',
            compact ? 'gap-y-1 text-sm' : 'gap-y-1.5'
          )}
        >
          {rows.map(row => {
            const mine = isMyRow(row, me);
            // "that's me": one band across the whole row, marker included. It
            // reaches 6px past the text on both sides, exactly like the note
            // below, so the two tinted blocks share their edges. The cells
            // stretch to the row height so an empty position still carries
            // the highlight.
            const band =
              mine &&
              clsx(
                HIGHLIGHT_BG[strat.side],
                '-my-0.5 self-stretch py-0.5 font-semibold'
              );
            return (
              <li key={row.id} className="contents" data-mine={mine}>
                <span
                  className={clsx(
                    'flex',
                    mine
                      ? clsx(
                          HIGHLIGHT_BG[strat.side],
                          '-mx-1.5 -my-0.5 self-stretch rounded-l-md px-1.5 pb-0.5',
                          compact ? 'pt-[5px]' : 'pt-1.5'
                        )
                      : compact
                        ? 'pt-[3px]'
                        : 'pt-1'
                  )}
                >
                  <Marker color={row.color} kind={row.kind} />
                </span>
                <span
                  className={clsx(
                    'font-semibold',
                    band,
                    mine && '-mx-1.5 px-1.5'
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
                      'max-sm:-mx-1.5 max-sm:-my-0.5 max-sm:self-stretch max-sm:rounded-r-md max-sm:px-1.5 max-sm:py-0.5 max-sm:font-semibold'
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
                      mine && 'sm:-mx-1.5 sm:rounded-r-md sm:px-1.5',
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

      {!collapsed && strat.note && (
        <div className="-mx-1.5 mt-auto">
          <NoteCard text={strat.note} side={strat.side} compact={compact} />
        </div>
      )}
      {!collapsed && pictureCount > 0 && !showPictures && (
        <p
          className={clsx(
            'text-foreground-muted',
            compact ? 'text-xs' : 'text-sm'
          )}
        >
          {pictureCount} {pictureCount === 1 ? 'picture' : 'pictures'} in
          details
        </p>
      )}
      {!collapsed && pictureCount > 0 && showPictures && (
        <ul className="flex flex-wrap gap-2">
          {strat.pictures.map((picture, index) => (
            <li key={picture.id} className="relative z-10">
              <button
                type="button"
                aria-label={`Enlarge picture: ${picture.title}`}
                title={picture.title || undefined}
                onClick={() => setZoomed(index)}
                className="border-border hover:border-primary focus-visible:ring-ring block cursor-zoom-in overflow-hidden rounded-md border focus-visible:ring-2 focus-visible:outline-none"
              >
                {/* stored pictures come from our own route, not a remote host */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pictureUrl(picture.id)}
                  alt=""
                  loading="lazy"
                  draggable={false}
                  className={clsx(
                    'block aspect-video object-cover',
                    compact ? 'h-16' : 'h-24'
                  )}
                />
              </button>
            </li>
          ))}
        </ul>
      )}
      {showPictures && (
        <PictureLightbox
          pictures={strat.pictures}
          index={zoomed}
          onIndexChange={setZoomed}
        />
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

const DENSITY_LABEL: Record<StratDensity, string> = {
  expanded: 'Expanded',
  compact: 'Compact',
};

const chipClass = (on: boolean) =>
  clsx(
    'focus-visible:ring-ring inline-flex min-h-9 items-center gap-1.5 px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50',
    on
      ? 'bg-primary text-white'
      : 'text-foreground-secondary hover:bg-surface-elevated hover:text-foreground'
  );

/** How the cards look on this device: density, pictures, only my rows. */
function ViewOptions({ stratIds }: { stratIds: number[] }) {
  const {
    collapsedStrats,
    setStratsCollapsed,
    topSide,
    setTopSide,
    me,
    density,
    setDensity,
    showPictures,
    setShowPictures,
    onlyMine,
    setOnlyMine,
  } = useStratbookContext();
  const allFolded =
    stratIds.length > 0 && stratIds.every(id => collapsedStrats.has(id));

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div
        role="group"
        aria-label="Card size"
        className="border-border-elevated inline-flex overflow-hidden rounded-full border"
      >
        {STRAT_DENSITIES.map(option => (
          <button
            key={option}
            type="button"
            aria-pressed={density === option}
            onClick={() => setDensity(option)}
            className={chipClass(density === option)}
          >
            {DENSITY_LABEL[option]}
          </button>
        ))}
      </div>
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
            className={chipClass(topSide === side)}
          >
            {side} on top
          </button>
        ))}
      </div>
      <button
        type="button"
        aria-pressed={showPictures}
        onClick={() => setShowPictures(!showPictures)}
        title="Show each strat's pictures on its card; click one to enlarge it"
        className={clsx(
          chipClass(showPictures),
          'border-border-elevated rounded-full border'
        )}
      >
        <ImageIcon aria-hidden="true" /> Pictures
      </button>
      <button
        type="button"
        aria-pressed={onlyMine}
        disabled={!me}
        onClick={() => setOnlyMine(!onlyMine)}
        title={
          me
            ? `Show only what ${me.name} does in each strat`
            : 'Pick yourself under "I am" first'
        }
        className={clsx(
          chipClass(onlyMine),
          'border-border-elevated rounded-full border'
        )}
      >
        <PersonIcon aria-hidden="true" /> Only my job
      </button>
      <button
        type="button"
        disabled={stratIds.length === 0}
        onClick={() => setStratsCollapsed(stratIds, !allFolded)}
        title={
          allFolded
            ? 'Open every strat of this map'
            : 'Fold every strat of this map to its title'
        }
        className={clsx(
          chipClass(false),
          'border-border-elevated rounded-full border'
        )}
      >
        {allFolded ? (
          <>
            <ChevronDownIcon aria-hidden="true" /> Unfold all
          </>
        ) : (
          <>
            <ChevronUpIcon aria-hidden="true" /> Fold all
          </>
        )}
      </button>
    </div>
  );
}

/** Narrowest a card may get, and the space between cards (px). */
const CARD_LAYOUT: Record<StratDensity, { minWidth: number; gap: number }> = {
  expanded: { minWidth: 420, gap: 16 },
  compact: { minWidth: 300, gap: 10 },
};

/* v8 ignore next -- only runs at the end of a real drag */
const swallowClick = (event: MouseEvent) => event.preventDefault();

/** The cards of one side; drag a card to change the order for everyone. */
function SortableStrats({
  map,
  list,
  numbered = true,
}: {
  map: StratMap;
  list: StratWithRows[];
  numbered?: boolean;
}) {
  const { sortStrats, density } = useStratbookContext();
  const [gridRef, width] = useElementWidth<HTMLDivElement>();
  const layout = CARD_LAYOUT[density];
  const columns = dealIntoColumns(
    list,
    columnCount(width, layout.minWidth, layout.gap)
  );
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
        {/* Packed columns: a folded or short card never leaves a hole, the
            card below it moves up. Cards are dealt left to right, so the top
            row still reads 1, 2, 3. */}
        <div
          ref={gridRef}
          data-columns={columns.length}
          className="flex items-start"
          style={{ gap: layout.gap }}
        >
          {columns.map((column, columnIndex) => (
            <div
              key={columnIndex}
              className="flex min-w-0 flex-1 flex-col"
              style={{ gap: layout.gap }}
            >
              {column.map(({ item: strat, index }) => (
                <StratCard
                  key={strat.id}
                  strat={strat}
                  number={numbered ? index + 1 : null}
                  href={`/stratbook/${map.slug}/${strat.id}`}
                />
              ))}
            </div>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );
}

/**
 * The parked strats of one side: one quiet line below the numbered list that
 * opens on demand, so they are out of the way but never lost.
 */
function InactiveStrats({
  map,
  side,
  list,
}: {
  map: StratMap;
  side: StratSide;
  list: StratWithRows[];
}) {
  const [open, setOpen] = useState(false);
  if (list.length === 0) return null;

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${list.length} inactive ${side} ${list.length === 1 ? 'strat' : 'strats'}`}
        title="Strats that are kept but not played right now. Open one to set it active again."
        onClick={() => setOpen(!open)}
        className={clsx(buttonClass.ghost, 'self-start')}
      >
        {open ? (
          <ChevronDownIcon aria-hidden="true" />
        ) : (
          <ChevronRightIcon aria-hidden="true" />
        )}
        {list.length} inactive
      </button>
      {open && <SortableStrats map={map} list={list} numbered={false} />}
    </>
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
  const mapStrats = book.strats.filter(strat => strat.mapId === map.id);
  const total = mapStrats.filter(strat => strat.isActive).length;

  return (
    <main className="@container flex flex-col gap-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-2xl font-semibold">{map.name}</h2>
        <div className="text-foreground-secondary flex flex-wrap items-center gap-4 text-sm">
          <Legend />
          <span>
            {total} {total === 1 ? 'strat' : 'strats'}
            <span className="max-sm:hidden">
              {' '}
              · click to open, drag to reorder
            </span>
          </span>
        </div>
      </div>

      <ViewOptions stratIds={mapStrats.map(strat => strat.id)} />

      <div className="grid grid-cols-1 gap-6 @min-[1700px]:grid-cols-2 @min-[1700px]:items-start">
        {order.map(side => {
          const list = stratsFor(book, map.id, side);
          const inactive = stratsFor(book, map.id, side, false);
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
                  {inactive.length === 0
                    ? 'No strats for this side yet.'
                    : 'No active strats on this side.'}
                </p>
              )}
              <SortableStrats map={map} list={list} />
              <InactiveStrats map={map} side={side} list={inactive} />
            </section>
          );
        })}
      </div>
    </main>
  );
}
