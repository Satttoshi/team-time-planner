'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { clsx } from 'clsx';
import { ChevronLeftIcon, Pencil1Icon } from '@radix-ui/react-icons';
import { getStratType, isMyRow, stratsFor } from '@/lib/stratbook';
import { useStratbookContext } from './StratbookProvider';
import { MapNotFound } from './MapOverview';
import { NoteCard } from './NoteCard';
import { PictureGallery } from './PictureGallery';
import { StratEditor } from './StratEditor';
import { buttonClass, Marker, SideBadge, TypeBadge } from './ui';

export function StratDetail({
  slug,
  stratId,
}: {
  slug: string;
  stratId: number;
}) {
  const { book, me, topSide, editingStratId, setEditingStratId } =
    useStratbookContext();
  const router = useRouter();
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
  const position = flat.findIndex(item => item.id === strat.id);
  const previous = flat[(position - 1 + flat.length) % flat.length];
  const next = flat[(position + 1) % flat.length];
  const sameSide = stratsFor(book, map.id, strat.side);
  const sideIndex = sameSide.findIndex(item => item.id === strat.id);
  const editing = editingStratId === strat.id;

  return (
    <main className="mx-auto flex max-w-[1240px] flex-col gap-4 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={overviewHref} className={buttonClass.secondary}>
          <ChevronLeftIcon aria-hidden="true" /> Overview
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {flat.length > 1 && (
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
          {!editing && (
            <button
              type="button"
              className={buttonClass.primary}
              onClick={() => setEditingStratId(strat.id)}
            >
              <Pencil1Icon aria-hidden="true" /> Edit
            </button>
          )}
        </div>
      </div>

      {editing ? (
        <StratEditor
          strat={strat}
          canMoveUp={sideIndex > 0}
          canMoveDown={sideIndex < sameSide.length - 1}
          onDone={() => setEditingStratId(null)}
          onDeleted={() => {
            setEditingStratId(null);
            router.replace(overviewHref);
          }}
        />
      ) : (
        <div className="bg-surface border-border flex flex-col gap-4 rounded-lg border p-4 sm:p-6">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <SideBadge side={strat.side} />
              <p className="text-foreground-secondary text-xs font-medium tracking-wide uppercase">
                {map.name} · strat {sideIndex + 1}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-3xl font-semibold break-words sm:text-4xl">
                {strat.name || 'Untitled strat'}
              </h2>
              <TypeBadge type={getStratType(strat.rows)} />
            </div>
          </div>

          {strat.note && <NoteCard text={strat.note} large />}

          {strat.rows.length === 0 ? (
            <p className="text-foreground-secondary">
              No rows yet. Press Edit to add who does what.
            </p>
          ) : (
            <>
              {/* phone: stacked rows */}
              <ul className="border-border divide-border divide-y overflow-hidden rounded-lg border md:hidden">
                {strat.rows.map(row => {
                  const mine = isMyRow(row, me);
                  return (
                    <li
                      key={row.id}
                      className={clsx(
                        'flex flex-col gap-1 px-4 py-3',
                        mine && 'bg-highlight'
                      )}
                    >
                      <div className="flex items-center gap-2">
                        <Marker color={row.color} kind={row.kind} />
                        <strong className="flex-1">
                          <span className="sr-only">
                            {mine ? 'You: ' : ''}
                            {row.kind === 'spawn' ? 'By spawn: ' : ''}
                          </span>
                          {row.who || '–'}
                        </strong>
                        <span className="text-foreground-secondary text-sm">
                          {row.position}
                        </span>
                      </div>
                      {row.job && (
                        <p className="pl-[22px] leading-snug whitespace-pre-line">
                          {row.job}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>

              {/* second screen: table */}
              <div className="border-border hidden overflow-hidden rounded-lg border md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-surface-elevated text-foreground-secondary text-xs tracking-wide uppercase">
                      <th scope="col" className="w-1/5 px-4 py-2.5">
                        Who
                      </th>
                      <th scope="col" className="w-1/5 px-4 py-2.5">
                        Position
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Job
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {strat.rows.map(row => {
                      const mine = isMyRow(row, me);
                      return (
                        <tr
                          key={row.id}
                          className={clsx(mine && 'bg-highlight')}
                        >
                          <th scope="row" className="px-4 py-3.5 font-semibold">
                            <div className="flex items-center gap-2.5">
                              <Marker color={row.color} kind={row.kind} />
                              <span>
                                <span className="sr-only">
                                  {mine ? 'You: ' : ''}
                                  {row.kind === 'spawn' ? 'By spawn: ' : ''}
                                </span>
                                {row.who || '–'}
                              </span>
                              {mine && (
                                <span
                                  aria-hidden="true"
                                  className="border-border-elevated rounded-full border px-2 text-xs font-medium"
                                >
                                  You
                                </span>
                              )}
                            </div>
                          </th>
                          <td className="px-4 py-3.5">{row.position || '–'}</td>
                          <td className="px-4 py-3.5 text-lg whitespace-pre-line">
                            {row.job || '–'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="text-foreground-secondary flex flex-wrap items-center gap-4 text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <Marker color="gray" kind="player" /> fixed player
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Marker color="gray" kind="spawn" /> taken by spawn
                </span>
              </div>
            </>
          )}
        </div>
      )}

      <PictureGallery strat={strat} editing={editing} />
    </main>
  );
}
