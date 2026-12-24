'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  addStratPicture,
  addStratRow,
  createStrat,
  createStratMap,
  deleteStrat,
  deleteStratMap,
  deleteStratPicture,
  deleteStratRow,
  linkStratRow,
  pollStratbook,
  renameStratMap,
  reorderStratMaps,
  reorderStratRows,
  reorderStrats,
  setPlayerColor as savePlayerColor,
  setStratActive as saveStratActive,
  updateStratField,
  updateStratRowField,
} from '@/lib/stratbook-actions';
import {
  type Player,
  type StratColor,
  type StratMap,
  type StratRow,
  type StratRowKind,
  type StratSide,
} from '@/lib/db/schema';
import {
  getRoster,
  resolveBook,
  templateRows,
  type Stratbook,
  type StratField,
  type StratRowField,
  type StratWithRows,
} from '@/lib/stratbook';
import { usePolling } from './usePolling';

/** How long typing has to pause before the changed fields are sent. */
export const SAVE_DELAY_MS = 500;
export const POLL_INTERVAL_MS = 5000;

type BookUpdater = (book: Stratbook) => Stratbook;

function mapStrat(
  stratId: number,
  change: (strat: StratWithRows) => StratWithRows
): BookUpdater {
  return book => ({
    ...book,
    strats: book.strats.map(strat =>
      strat.id === stratId ? change(strat) : strat
    ),
  });
}

/** Moves `id` one place up (-1) or down (+1) among `ids`. */
export function moveInList(
  ids: number[],
  id: number,
  direction: -1 | 1
): number[] {
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

function sortByIds<T extends { id: number }>(list: T[], ids: number[]): T[] {
  const position = new Map(ids.map((id, index) => [id, index]));
  // items that are not part of the reorder keep their place
  const moved = list
    .filter(item => position.has(item.id))
    .sort((a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0));
  let next = 0;
  return list.map(item => (position.has(item.id) ? moved[next++] : item));
}

/**
 * The stratbook's update pipeline, mirroring the planner's:
 *
 * - every change is applied locally first (optimistic), so typing and clicking
 *   feel instant;
 * - text edits are debounced and sent one field at a time, so two people
 *   editing different cells of the same strat never overwrite each other;
 * - the book is polled, but **a poll result never overwrites a local change
 *   that is unsaved or was saved after the poll started**. Every local change
 *   and every finished save bumps an epoch; a poll result from an older epoch
 *   is dropped and the next poll brings the merged state;
 * - a poll only downloads the book when it differs from the version on screen.
 */
export function useStratbook() {
  const [book, setBook] = useState<Stratbook | null>(null);
  const [pendingKeys, setPendingKeys] = useState<ReadonlySet<string>>(
    () => new Set()
  );
  const [busyCount, setBusyCount] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);

  const bookRef = useRef<Stratbook | null>(null);
  // Version of the server state in bookRef. null = none, or changed locally
  // since: the next load then always brings the whole book.
  const versionRef = useRef<string | null>(null);
  const epochRef = useRef(0);
  const busyRef = useRef(0);
  const queueRef = useRef(new Map<string, () => Promise<void>>());
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const applyLocal = useCallback((update: BookUpdater) => {
    epochRef.current++;
    versionRef.current = null;
    if (bookRef.current) {
      bookRef.current = update(bookRef.current);
      setBook(bookRef.current);
    }
  }, []);

  const load = useCallback(async () => {
    const epoch = epochRef.current;
    let fresh: Awaited<ReturnType<typeof pollStratbook>>;
    try {
      fresh = await pollStratbook(versionRef.current);
    } catch (error) {
      console.error('Failed to load the stratbook:', error);
      setLoadFailed(true);
      return;
    }
    setLoadFailed(false);
    if (!fresh) return; // nothing new
    if (
      epoch !== epochRef.current ||
      busyRef.current > 0 ||
      queueRef.current.size > 0
    ) {
      return; // stale: a local change happened while this was in flight
    }
    versionRef.current = fresh.version;
    bookRef.current = fresh.data;
    setBook(fresh.data);
  }, []);

  usePolling(load, { interval: POLL_INTERVAL_MS });

  /** Runs server work while keeping polls from overwriting local state. */
  const track = useCallback(async <T>(run: () => Promise<T>): Promise<T> => {
    busyRef.current++;
    setBusyCount(count => count + 1);
    try {
      const result = await run();
      setSaveError(null);
      return result;
    } catch (error) {
      console.error('Stratbook change failed:', error);
      setSaveError('Could not save your last change. Showing the saved state.');
      throw error;
    } finally {
      busyRef.current--;
      epochRef.current++;
      setBusyCount(count => count - 1);
    }
  }, []);

  /** A structural change: optimistic update, server call, resync on failure. */
  const mutate = useCallback(
    async <T>(
      optimistic: BookUpdater | null,
      run: () => Promise<T>,
      settle?: (result: T) => BookUpdater
    ): Promise<T | undefined> => {
      if (optimistic) applyLocal(optimistic);
      try {
        const result = await track(run);
        if (settle) applyLocal(settle(result));
        return result;
      } catch {
        await load();
        return undefined;
      }
    },
    [applyLocal, track, load]
  );

  const flush = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const entries = [...queueRef.current.entries()];
    if (entries.length === 0) return;
    queueRef.current.clear();

    await Promise.all(
      entries.map(async ([key, send]) => {
        try {
          await track(send);
        } catch {
          // reported by track(); the reload below restores the saved value
        } finally {
          // a newer value for the same field may already be queued again
          if (!queueRef.current.has(key)) {
            setPendingKeys(prev => {
              const next = new Set(prev);
              next.delete(key);
              return next;
            });
          }
        }
      })
    );
    await load();
  }, [track, load]);

  const queueSave = useCallback(
    (key: string, send: () => Promise<void>) => {
      queueRef.current.set(key, send);
      setPendingKeys(prev => (prev.has(key) ? prev : new Set(prev).add(key)));
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        void flush();
      }, SAVE_DELAY_MS);
    },
    [flush]
  );

  // Don't lose the last keystrokes when the tab is hidden or closed
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [flush]);

  // ---------- fields ----------

  const setStratField = useCallback(
    (stratId: number, field: StratField, value: string) => {
      applyLocal(
        mapStrat(stratId, strat =>
          field === 'side'
            ? { ...strat, side: value === 'CT' ? 'CT' : 'T' }
            : { ...strat, [field]: value }
        )
      );
      queueSave(`strat:${stratId}:${field}`, () =>
        updateStratField(stratId, field, value)
      );
    },
    [applyLocal, queueSave]
  );

  /** Parks a strat (inactive) or puts it back in play. */
  const setStratActive = useCallback(
    (stratId: number, isActive: boolean) => {
      applyLocal(mapStrat(stratId, strat => ({ ...strat, isActive })));
      queueSave(`strat:${stratId}:isActive`, () =>
        saveStratActive(stratId, isActive)
      );
    },
    [applyLocal, queueSave]
  );

  const setRowField = useCallback(
    (rowId: number, field: StratRowField, value: string) => {
      applyLocal(book => ({
        ...book,
        strats: book.strats.map(strat =>
          strat.rows.some(row => row.id === rowId)
            ? {
                ...strat,
                rows: strat.rows.map(row =>
                  row.id === rowId ? { ...row, [field]: value } : row
                ),
              }
            : strat
        ),
      }));
      queueSave(`row:${rowId}:${field}`, () =>
        updateStratRowField(rowId, field, value)
      );
    },
    [applyLocal, queueSave]
  );

  /**
   * Links a row to a planner player (the row then shows the player's name and
   * colour) or, with null, makes it a free-text row again.
   */
  const setRowPlayer = useCallback(
    (rowId: number, player: Player | null) => {
      applyLocal(book => ({
        ...book,
        strats: book.strats.map(strat =>
          strat.rows.some(row => row.id === rowId)
            ? {
                ...strat,
                rows: strat.rows.map(row =>
                  row.id !== rowId
                    ? row
                    : player
                      ? {
                          ...row,
                          playerId: player.id,
                          who: player.name,
                          color: player.color,
                        }
                      : { ...row, playerId: null }
                ),
              }
            : strat
        ),
      }));
      queueSave(`row:${rowId}:playerId`, () =>
        linkStratRow(rowId, player?.id ?? null)
      );
      if (player) {
        // keep the stored text in step (it shows if the player is deleted)
        queueSave(`row:${rowId}:who`, () =>
          updateStratRowField(rowId, 'who', player.name)
        );
      }
    },
    [applyLocal, queueSave]
  );

  /** A planner player's marker colour: recolours all their rows at once. */
  const setPlayerColor = useCallback(
    (playerId: number, color: StratColor) => {
      applyLocal(book =>
        resolveBook({
          ...book,
          players: book.players.map(player =>
            player.id === playerId ? { ...player, color } : player
          ),
        })
      );
      queueSave(`player:${playerId}:color`, () =>
        savePlayerColor(playerId, color)
      );
    },
    [applyLocal, queueSave]
  );

  // ---------- strats ----------

  const addStrat = useCallback(
    async (mapId: number, side: StratSide, name: string) => {
      const rows = bookRef.current
        ? templateRows(getRoster(bookRef.current))
        : [];
      const strat = await mutate(
        null,
        () => createStrat(mapId, side, name, rows),
        created => current => ({
          ...current,
          strats: [...current.strats, created],
        })
      );
      return strat;
    },
    [mutate]
  );

  const removeStrat = useCallback(
    (stratId: number) =>
      mutate(
        current => ({
          ...current,
          strats: current.strats.filter(strat => strat.id !== stratId),
        }),
        () => deleteStrat(stratId)
      ),
    [mutate]
  );

  /**
   * Puts the strats of one map and side into `order` (their ids, as dragged
   * on the overview). The other side's strats keep their place.
   */
  const sortStrats = useCallback(
    (order: number[]) => {
      const first = bookRef.current?.strats.find(item => item.id === order[0]);
      if (!first) return;
      void mutate(
        latest => ({ ...latest, strats: sortByIds(latest.strats, order) }),
        () =>
          reorderStrats(
            (bookRef.current?.strats ?? [])
              .filter(item => item.mapId === first.mapId)
              .map(item => item.id)
          )
      );
    },
    [mutate]
  );

  // ---------- rows ----------

  const addRow = useCallback(
    (stratId: number, kind: StratRowKind) =>
      mutate<StratRow>(
        null,
        () => addStratRow(stratId, kind),
        row =>
          mapStrat(stratId, strat => ({ ...strat, rows: [...strat.rows, row] }))
      ),
    [mutate]
  );

  const removeRow = useCallback(
    (stratId: number, rowId: number) =>
      mutate(
        mapStrat(stratId, strat => ({
          ...strat,
          rows: strat.rows.filter(row => row.id !== rowId),
        })),
        () => deleteStratRow(rowId)
      ),
    [mutate]
  );

  const moveRow = useCallback(
    (stratId: number, rowId: number, direction: -1 | 1) => {
      const strat = bookRef.current?.strats.find(item => item.id === stratId);
      if (!strat) return;
      const ids = strat.rows.map(row => row.id);
      const order = moveInList(ids, rowId, direction);
      if (order === ids) return;
      void mutate(
        mapStrat(stratId, item => ({
          ...item,
          rows: sortByIds(item.rows, order),
        })),
        () => reorderStratRows(order)
      );
    },
    [mutate]
  );

  // ---------- maps ----------

  const addMap = useCallback(
    (name: string) =>
      mutate<StratMap>(
        null,
        () => createStratMap(name),
        map => current => ({ ...current, maps: [...current.maps, map] })
      ),
    [mutate]
  );

  const renameMap = useCallback(
    (mapId: number, name: string) =>
      mutate<StratMap>(
        null,
        () => renameStratMap(mapId, name),
        map => current => ({
          ...current,
          maps: current.maps.map(item => (item.id === mapId ? map : item)),
        })
      ),
    [mutate]
  );

  const removeMap = useCallback(
    (mapId: number) =>
      mutate(
        current => ({
          ...current,
          maps: current.maps.filter(map => map.id !== mapId),
          strats: current.strats.filter(strat => strat.mapId !== mapId),
        }),
        () => deleteStratMap(mapId)
      ),
    [mutate]
  );

  const moveMap = useCallback(
    (mapId: number, direction: -1 | 1) => {
      const ids = (bookRef.current?.maps ?? []).map(map => map.id);
      const order = moveInList(ids, mapId, direction);
      if (order === ids) return;
      void mutate(
        current => ({ ...current, maps: sortByIds(current.maps, order) }),
        () => reorderStratMaps(order)
      );
    },
    [mutate]
  );

  // ---------- pictures ----------

  const addPicture = useCallback(
    (stratId: number, title: string, dataUrl: string) =>
      mutate(
        null,
        () => addStratPicture(stratId, title, dataUrl),
        picture =>
          mapStrat(stratId, strat => ({
            ...strat,
            pictures: [...strat.pictures, picture],
          }))
      ),
    [mutate]
  );

  const removePicture = useCallback(
    (stratId: number, pictureId: number) =>
      mutate(
        mapStrat(stratId, strat => ({
          ...strat,
          pictures: strat.pictures.filter(picture => picture.id !== pictureId),
        })),
        () => deleteStratPicture(pictureId)
      ),
    [mutate]
  );

  return {
    book,
    loadFailed,
    saveError,
    dismissSaveError: useCallback(() => setSaveError(null), []),
    pendingKeys,
    isSaving: busyCount > 0 || pendingKeys.size > 0,
    flush,
    setStratField,
    setStratActive,
    setRowField,
    setRowPlayer,
    setPlayerColor,
    addStrat,
    removeStrat,
    sortStrats,
    addRow,
    removeRow,
    moveRow,
    addMap,
    renameMap,
    removeMap,
    moveMap,
    addPicture,
    removePicture,
  };
}

export type StratbookApi = ReturnType<typeof useStratbook>;
