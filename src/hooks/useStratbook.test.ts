import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  makePlayer,
  makeStrat,
  makeStratbook,
  makeStratMap,
  makeStratRow,
} from '@/test-utils/factories';
import { type Stratbook } from '@/lib/stratbook';
import { type Poll } from '@/lib/db/versions';

const actions = vi.hoisted(() => ({
  pollStratbook: vi.fn(),
  createStratMap: vi.fn(),
  renameStratMap: vi.fn(),
  deleteStratMap: vi.fn(),
  reorderStratMaps: vi.fn(),
  createStrat: vi.fn(),
  updateStratField: vi.fn(),
  setStratActive: vi.fn(),
  deleteStrat: vi.fn(),
  reorderStrats: vi.fn(),
  addStratRow: vi.fn(),
  updateStratRowField: vi.fn(),
  deleteStratRow: vi.fn(),
  reorderStratRows: vi.fn(),
  linkStratRow: vi.fn(),
  setPlayerColor: vi.fn(),
  addStratPicture: vi.fn(),
  deleteStratPicture: vi.fn(),
}));
vi.mock('@/lib/stratbook-actions', () => actions);

import {
  moveInList,
  POLL_INTERVAL_MS,
  SAVE_DELAY_MS,
  useStratbook,
} from './useStratbook';

function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (error: Error) => void = () => {};
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/**
 * Map 1 holds strats 10 (T), 12 (CT) and 11 (T) in that order, map 2 holds
 * strat 20. Strat 10 has the free-text rows 100 (Yush) and 101 (Toby). The
 * planner knows the players 1 (Yush, green) and 2 (Toby, yellow).
 */
const yush = makePlayer({ id: 1, name: 'Yush', color: 'green' });
const toby = makePlayer({ id: 2, name: 'Toby', color: 'yellow' });

function makeBook(job = ''): Stratbook {
  return makeStratbook({
    players: [yush, toby],
    maps: [
      makeStratMap({ id: 1, slug: 'nuke', name: 'Nuke' }),
      makeStratMap({ id: 2, slug: 'mirage', name: 'Mirage' }),
    ],
    strats: [
      makeStrat({
        id: 10,
        mapId: 1,
        side: 'T',
        name: 'Default',
        rows: [
          makeStratRow({
            id: 100,
            stratId: 10,
            who: 'Yush',
            color: 'green',
            job,
          }),
          makeStratRow({
            id: 101,
            stratId: 10,
            who: 'Toby',
            color: 'yellow',
          }),
        ],
        pictures: [{ id: 500, title: 'Spawns' }],
      }),
      makeStrat({ id: 12, mapId: 1, side: 'CT', name: 'Hold' }),
      makeStrat({ id: 11, mapId: 1, side: 'T', name: 'Rush' }),
      makeStrat({ id: 20, mapId: 2, side: 'T', name: 'Other map' }),
    ],
  });
}

/** A poll that brings `book`, as a new version unless one is given. */
let versions = 0;
const fresh = (book: Stratbook, version = `v${++versions}`) => ({
  version,
  data: book,
});

const tick = (ms = 0) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

async function setup(book: Stratbook = makeBook()) {
  actions.pollStratbook.mockResolvedValue(fresh(book));
  const hook = renderHook(() => useStratbook());
  await tick();
  return hook;
}

type Hook = Awaited<ReturnType<typeof setup>>;

const strat = (hook: Hook, id = 10) =>
  hook.result.current.book?.strats.find(item => item.id === id);
const jobOf = (hook: Hook) =>
  strat(hook)?.rows.find(row => row.id === 100)?.job;
const stratIds = (hook: Hook) =>
  hook.result.current.book?.strats.map(item => item.id);

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  for (const action of Object.values(actions)) {
    action.mockReset();
    action.mockResolvedValue(undefined);
  }
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('moveInList', () => {
  it('swaps an id with its neighbour', () => {
    expect(moveInList([1, 2, 3], 2, -1)).toEqual([2, 1, 3]);
    expect(moveInList([1, 2, 3], 2, 1)).toEqual([1, 3, 2]);
  });

  it('returns the same list at the edges and for unknown ids', () => {
    const ids = [1, 2, 3];
    expect(moveInList(ids, 1, -1)).toBe(ids);
    expect(moveInList(ids, 3, 1)).toBe(ids);
    expect(moveInList(ids, 9, 1)).toBe(ids);
  });

  it('does not mutate its input', () => {
    const ids = [1, 2, 3];
    moveInList(ids, 1, 1);
    expect(ids).toEqual([1, 2, 3]);
  });
});

describe('useStratbook: loading and polling', () => {
  it('starts without a book, loads it and keeps polling', async () => {
    actions.pollStratbook.mockResolvedValue(fresh(makeBook()));
    const hook = renderHook(() => useStratbook());
    expect(hook.result.current.book).toBeNull();

    await tick();
    expect(stratIds(hook)).toEqual([10, 12, 11, 20]);
    expect(actions.pollStratbook).toHaveBeenCalledTimes(1);

    actions.pollStratbook.mockResolvedValue(fresh(makeBook('from a teammate')));
    await tick(POLL_INTERVAL_MS);
    expect(actions.pollStratbook).toHaveBeenCalledTimes(2);
    expect(jobOf(hook)).toBe('from a teammate');
  });

  it('flags a failed load, keeps the last book and recovers', async () => {
    const hook = await setup();

    actions.pollStratbook.mockRejectedValueOnce(new Error('offline'));
    await tick(POLL_INTERVAL_MS);
    expect(hook.result.current.loadFailed).toBe(true);
    expect(stratIds(hook)).toEqual([10, 12, 11, 20]);

    await tick(POLL_INTERVAL_MS);
    expect(hook.result.current.loadFailed).toBe(false);
  });

  it('stays without a book when the very first load fails', async () => {
    actions.pollStratbook.mockRejectedValue(new Error('offline'));
    const hook = renderHook(() => useStratbook());
    await tick();

    expect(hook.result.current.book).toBeNull();
    expect(hook.result.current.loadFailed).toBe(true);
  });
});

describe('useStratbook: only downloading news', () => {
  const lastKnownVersion = () => actions.pollStratbook.mock.lastCall?.[0];

  it('asks with the version on screen and keeps the book when nothing changed', async () => {
    actions.pollStratbook.mockResolvedValue(fresh(makeBook('saved'), 'v-a'));
    const hook = renderHook(() => useStratbook());
    expect(lastKnownVersion()).toBeNull();
    await tick();
    const before = hook.result.current.book;

    actions.pollStratbook.mockResolvedValue(null);
    await tick(POLL_INTERVAL_MS);

    expect(lastKnownVersion()).toBe('v-a');
    expect(hook.result.current.book).toBe(before);
  });

  it('asks for the whole book after a local change, so a failed save is undone', async () => {
    const hook = await setup(makeBook('saved'));
    // like the server: no news for a version it still has
    actions.pollStratbook.mockImplementation(async (known: string | null) =>
      known === null ? fresh(makeBook('saved')) : null
    );
    actions.updateStratRowField.mockRejectedValueOnce(new Error('boom'));

    act(() => hook.result.current.setRowField(100, 'job', 'lost'));
    await tick(SAVE_DELAY_MS);

    expect(jobOf(hook)).toBe('saved');
  });

  it('does not count a dropped poll as seen', async () => {
    const hook = await setup();
    const poll = deferred<Poll<Stratbook>>();
    actions.pollStratbook.mockReturnValueOnce(poll.promise);
    await tick(POLL_INTERVAL_MS); // poll is now in flight

    act(() => hook.result.current.setRowField(100, 'job', 'mine'));
    await act(async () => {
      poll.resolve(fresh(makeBook('dropped'), 'v-dropped'));
      await vi.advanceTimersByTimeAsync(0);
    });
    await tick(SAVE_DELAY_MS);

    expect(lastKnownVersion()).toBeNull();
  });
});

describe('useStratbook: field edits', () => {
  it('applies an edit at once, marks it pending and saves it after the delay', async () => {
    const hook = await setup();

    act(() => hook.result.current.setRowField(100, 'job', 'smoke'));
    expect(jobOf(hook)).toBe('smoke');
    expect(hook.result.current.pendingKeys.has('row:100:job')).toBe(true);
    expect(hook.result.current.isSaving).toBe(true);
    expect(actions.updateStratRowField).not.toHaveBeenCalled();

    actions.pollStratbook.mockResolvedValue(fresh(makeBook('smoke')));
    const loadsBefore = actions.pollStratbook.mock.calls.length;
    await tick(SAVE_DELAY_MS);

    expect(actions.updateStratRowField).toHaveBeenCalledExactlyOnceWith(
      100,
      'job',
      'smoke'
    );
    expect(hook.result.current.pendingKeys.size).toBe(0);
    expect(hook.result.current.isSaving).toBe(false);
    // the save is followed by a reload that brings in everyone's changes
    expect(actions.pollStratbook.mock.calls.length).toBe(loadsBefore + 1);
    expect(jobOf(hook)).toBe('smoke');
  });

  it('collapses fast typing into one save per field, with the last value', async () => {
    const hook = await setup();

    act(() => hook.result.current.setRowField(100, 'job', 's'));
    await tick(SAVE_DELAY_MS - 100);
    act(() => hook.result.current.setRowField(100, 'job', 'sm'));
    await tick(SAVE_DELAY_MS - 100);
    act(() => {
      hook.result.current.setRowField(100, 'job', 'smoke');
      hook.result.current.setRowField(100, 'position', 'Silo');
      hook.result.current.setStratField(10, 'name', 'Default 2');
    });
    expect(actions.updateStratRowField).not.toHaveBeenCalled();

    await tick(SAVE_DELAY_MS);

    expect(actions.updateStratRowField.mock.calls).toEqual([
      [100, 'job', 'smoke'],
      [100, 'position', 'Silo'],
    ]);
    expect(actions.updateStratField.mock.calls).toEqual([
      [10, 'name', 'Default 2'],
    ]);
  });

  it('edits strat fields optimistically, including the side', async () => {
    const hook = await setup();

    act(() => {
      hook.result.current.setStratField(10, 'note', 'bad spawns');
      hook.result.current.setStratField(10, 'side', 'CT');
    });

    expect(strat(hook)?.note).toBe('bad spawns');
    expect(strat(hook)?.side).toBe('CT');
    expect(strat(hook, 11)?.side).toBe('T');
    expect([...hook.result.current.pendingKeys].sort()).toEqual([
      'strat:10:note',
      'strat:10:side',
    ]);
  });

  it('parks a strat at once and saves just that flag', async () => {
    const hook = await setup();

    act(() => hook.result.current.setStratActive(10, false));

    expect(strat(hook)?.isActive).toBe(false);
    expect(strat(hook, 11)?.isActive).toBe(true);
    expect([...hook.result.current.pendingKeys]).toEqual(['strat:10:isActive']);

    await tick(SAVE_DELAY_MS);

    expect(actions.setStratActive).toHaveBeenCalledExactlyOnceWith(10, false);
    expect(actions.updateStratField).not.toHaveBeenCalled();
  });

  it('flush() sends queued edits immediately', async () => {
    const hook = await setup();

    act(() => hook.result.current.setRowField(100, 'job', 'now'));
    await act(async () => {
      await hook.result.current.flush();
    });

    expect(actions.updateStratRowField).toHaveBeenCalledExactlyOnceWith(
      100,
      'job',
      'now'
    );
    // nothing is left for the timer
    await tick(SAVE_DELAY_MS);
    expect(actions.updateStratRowField).toHaveBeenCalledTimes(1);
  });

  it('flush() with nothing queued does not touch the server', async () => {
    const hook = await setup();
    const loads = actions.pollStratbook.mock.calls.length;

    await act(async () => {
      await hook.result.current.flush();
    });

    expect(actions.pollStratbook.mock.calls.length).toBe(loads);
  });

  it('saves pending edits when the tab is hidden', async () => {
    const hook = await setup();
    act(() => hook.result.current.setRowField(100, 'job', 'last words'));

    const visibility = vi
      .spyOn(document, 'visibilityState', 'get')
      .mockReturnValue('hidden');
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(0);
    });
    visibility.mockRestore();

    expect(actions.updateStratRowField).toHaveBeenCalledExactlyOnceWith(
      100,
      'job',
      'last words'
    );
  });

  it('keeps a field pending when it was edited again while its save was in flight', async () => {
    const hook = await setup();
    const save = deferred<void>();
    actions.updateStratRowField.mockReturnValueOnce(save.promise);

    act(() => hook.result.current.setRowField(100, 'job', 'first'));
    await tick(SAVE_DELAY_MS);
    act(() => hook.result.current.setRowField(100, 'job', 'second'));
    await act(async () => {
      save.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(hook.result.current.pendingKeys.has('row:100:job')).toBe(true);
    expect(jobOf(hook)).toBe('second');

    await tick(SAVE_DELAY_MS);
    expect(actions.updateStratRowField).toHaveBeenLastCalledWith(
      100,
      'job',
      'second'
    );
  });
});

describe('useStratbook: server data never overwrites local changes', () => {
  it('drops a poll that was started before a local edit', async () => {
    const hook = await setup();
    const poll = deferred<Poll<Stratbook>>();
    actions.pollStratbook.mockReturnValueOnce(poll.promise);
    await tick(POLL_INTERVAL_MS); // poll is now in flight

    act(() => hook.result.current.setRowField(100, 'job', 'mine'));
    await act(async () => {
      poll.resolve(fresh(makeBook('stale')));
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(jobOf(hook)).toBe('mine');
  });

  it('drops a poll that arrives while an edit is still queued', async () => {
    const hook = await setup();
    actions.pollStratbook.mockResolvedValue(fresh(makeBook('stale')));

    // edit just before the poll fires: the save timer has not run yet
    await tick(POLL_INTERVAL_MS - 100);
    act(() => hook.result.current.setRowField(100, 'job', 'mine'));
    actions.updateStratRowField.mockReturnValue(deferred<void>().promise);
    await tick(100);

    expect(jobOf(hook)).toBe('mine');
  });

  it('drops a poll that resolves while a save is in flight', async () => {
    const hook = await setup();
    const save = deferred<void>();
    actions.updateStratRowField.mockReturnValueOnce(save.promise);
    actions.pollStratbook.mockResolvedValue(fresh(makeBook('stale')));

    act(() => hook.result.current.setRowField(100, 'job', 'mine'));
    await tick(SAVE_DELAY_MS); // save in flight
    await tick(POLL_INTERVAL_MS); // a whole poll starts and resolves meanwhile

    expect(jobOf(hook)).toBe('mine');
    expect(hook.result.current.isSaving).toBe(true);
  });

  it('drops a poll that started during a save and resolves after it', async () => {
    const hook = await setup();
    const save = deferred<void>();
    const poll = deferred<Poll<Stratbook>>();
    actions.updateStratRowField.mockReturnValueOnce(save.promise);

    act(() => hook.result.current.setRowField(100, 'job', 'mine'));
    await tick(SAVE_DELAY_MS); // save in flight

    actions.pollStratbook.mockReturnValueOnce(poll.promise);
    await tick(POLL_INTERVAL_MS - SAVE_DELAY_MS); // poll in flight too

    // the save lands; the reload after it reads the saved value
    actions.pollStratbook.mockResolvedValue(fresh(makeBook('mine')));
    await act(async () => {
      save.resolve();
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(jobOf(hook)).toBe('mine');

    // the older poll read the row before the write: it must not win
    await act(async () => {
      poll.resolve(fresh(makeBook('stale')));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(jobOf(hook)).toBe('mine');
  });

  it('drops a poll that resolves while a structural change is in flight', async () => {
    const hook = await setup();
    const removal = deferred<void>();
    actions.deleteStrat.mockReturnValueOnce(removal.promise);

    act(() => {
      void hook.result.current.removeStrat(11);
    });
    await tick(POLL_INTERVAL_MS); // poll still returns the strat

    expect(stratIds(hook)).toEqual([10, 12, 20]);
  });
});

describe('useStratbook: failed saves', () => {
  it('reports the failure, shows the saved state again and can be dismissed', async () => {
    const hook = await setup();
    actions.updateStratRowField.mockRejectedValueOnce(new Error('boom'));

    act(() => hook.result.current.setRowField(100, 'job', 'lost'));
    await tick(SAVE_DELAY_MS);

    expect(hook.result.current.saveError).toMatch(/could not save/i);
    expect(jobOf(hook)).toBe(''); // reloaded from the server
    expect(hook.result.current.pendingKeys.size).toBe(0);
    expect(hook.result.current.isSaving).toBe(false);

    act(() => hook.result.current.dismissSaveError());
    expect(hook.result.current.saveError).toBeNull();
  });

  it('clears the error after the next successful change', async () => {
    const hook = await setup();
    actions.updateStratRowField.mockRejectedValueOnce(new Error('boom'));
    act(() => hook.result.current.setRowField(100, 'job', 'lost'));
    await tick(SAVE_DELAY_MS);
    expect(hook.result.current.saveError).not.toBeNull();

    act(() => hook.result.current.setRowField(100, 'job', 'kept'));
    await tick(SAVE_DELAY_MS);
    expect(hook.result.current.saveError).toBeNull();
  });
});

describe('useStratbook: planner players', () => {
  const row = (hook: Hook, id: number) =>
    strat(hook)?.rows.find(item => item.id === id);

  it('links a row at once and saves the link and the name', async () => {
    const hook = await setup();

    act(() => hook.result.current.setRowPlayer(100, toby));

    expect(row(hook, 100)).toMatchObject({
      playerId: 2,
      who: 'Toby',
      color: 'yellow',
    });
    // the other row is untouched
    expect(row(hook, 101)).toMatchObject({ playerId: null, who: 'Toby' });
    expect(hook.result.current.pendingKeys).toEqual(
      new Set(['row:100:playerId', 'row:100:who'])
    );
    expect(actions.linkStratRow).not.toHaveBeenCalled();

    await tick(SAVE_DELAY_MS);

    expect(actions.linkStratRow).toHaveBeenCalledExactlyOnceWith(100, 2);
    expect(actions.updateStratRowField).toHaveBeenCalledExactlyOnceWith(
      100,
      'who',
      'Toby'
    );
    expect(hook.result.current.pendingKeys.size).toBe(0);
  });

  it('saves the player name instead of the half-typed text that led to it', async () => {
    const hook = await setup();

    act(() => hook.result.current.setRowField(100, 'who', 'tob'));
    act(() => hook.result.current.setRowPlayer(100, toby));
    await tick(SAVE_DELAY_MS);

    expect(actions.updateStratRowField).toHaveBeenCalledExactlyOnceWith(
      100,
      'who',
      'Toby'
    );
  });

  it('unlinks a row but keeps what it showed', async () => {
    const book = makeBook();
    book.strats[0].rows[0] = { ...book.strats[0].rows[0], playerId: 1 };
    const hook = await setup(book);

    act(() => hook.result.current.setRowPlayer(100, null));

    expect(row(hook, 100)).toMatchObject({
      playerId: null,
      who: 'Yush',
      color: 'green',
    });
    await tick(SAVE_DELAY_MS);

    expect(actions.linkStratRow).toHaveBeenCalledExactlyOnceWith(100, null);
    expect(actions.updateStratRowField).not.toHaveBeenCalled();
  });

  it('recolours every row linked to a player, in all strats, and nothing else', async () => {
    const book = makeBook();
    book.strats[0].rows[0] = { ...book.strats[0].rows[0], playerId: 1 };
    book.strats[2].rows = [
      makeStratRow({ id: 110, stratId: 11, playerId: 1, who: 'Yush' }),
      makeStratRow({
        id: 111,
        stratId: 11,
        playerId: 2,
        who: 'Toby',
        color: 'yellow',
      }),
    ];
    const hook = await setup(book);

    act(() => hook.result.current.setPlayerColor(1, 'teal'));

    expect(row(hook, 100)?.color).toBe('teal');
    expect(row(hook, 101)?.color).toBe('yellow'); // free text "Toby"
    expect(strat(hook, 11)?.rows.map(item => item.color)).toEqual([
      'teal',
      'yellow',
    ]);
    expect(
      hook.result.current.book?.players.map(player => player.color)
    ).toEqual(['teal', 'yellow']);
    expect(hook.result.current.pendingKeys).toEqual(
      new Set(['player:1:color'])
    );

    await tick(SAVE_DELAY_MS);

    expect(actions.setPlayerColor).toHaveBeenCalledExactlyOnceWith(1, 'teal');
  });
});

describe('useStratbook: strats', () => {
  it('creates a strat with the planner players as template rows and appends it', async () => {
    const hook = await setup();
    const created = makeStrat({ id: 99, mapId: 1, side: 'CT', name: 'New' });
    actions.createStrat.mockResolvedValue(created);

    let returned: unknown;
    await act(async () => {
      returned = await hook.result.current.addStrat(1, 'CT', 'New');
    });

    expect(actions.createStrat).toHaveBeenCalledExactlyOnceWith(
      1,
      'CT',
      'New',
      [
        {
          kind: 'player',
          playerId: 1,
          who: 'Yush',
          position: '',
          job: '',
          color: 'green',
        },
        {
          kind: 'player',
          playerId: 2,
          who: 'Toby',
          position: '',
          job: '',
          color: 'yellow',
        },
      ]
    );
    expect(returned).toEqual(created);
    expect(stratIds(hook)).toEqual([10, 12, 11, 20, 99]);
  });

  it('reports the failure and adds nothing when creating a strat fails', async () => {
    const hook = await setup();
    actions.createStrat.mockRejectedValue(new Error('boom'));

    let returned: unknown = 'unset';
    await act(async () => {
      returned = await hook.result.current.addStrat(1, 'T', 'New');
    });

    expect(returned).toBeUndefined();
    expect(hook.result.current.saveError).not.toBeNull();
    expect(stratIds(hook)).toEqual([10, 12, 11, 20]);
  });

  it('removes a strat at once and brings it back when the delete fails', async () => {
    const hook = await setup();
    const removal = deferred<void>();
    actions.deleteStrat.mockReturnValueOnce(removal.promise);

    act(() => {
      void hook.result.current.removeStrat(11);
    });
    expect(stratIds(hook)).toEqual([10, 12, 20]);
    expect(actions.deleteStrat).toHaveBeenCalledWith(11);

    await act(async () => {
      removal.reject(new Error('boom'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(stratIds(hook)).toEqual([10, 12, 11, 20]);
    expect(hook.result.current.saveError).not.toBeNull();
  });

  it('sorts the strats of one side and sends the whole map order', async () => {
    const hook = await setup();

    act(() => hook.result.current.sortStrats([11, 10]));
    await tick();

    // 11 and 10 swap places; the CT strat between them and map 2 stay put
    expect(stratIds(hook)).toEqual([11, 12, 10, 20]);
    expect(actions.reorderStrats).toHaveBeenCalledExactlyOnceWith([11, 12, 10]);
  });

  it('ignores an order that is empty or starts with an unknown strat', async () => {
    const hook = await setup();

    act(() => {
      hook.result.current.sortStrats([]);
      hook.result.current.sortStrats([999, 10]);
    });
    await tick();

    expect(actions.reorderStrats).not.toHaveBeenCalled();
    expect(stratIds(hook)).toEqual([10, 12, 11, 20]);
  });
});

describe('useStratbook: rows', () => {
  const rowIds = (hook: Hook) => strat(hook)?.rows.map(row => row.id);

  it('appends the row the server created', async () => {
    const hook = await setup();
    actions.addStratRow.mockResolvedValue(
      makeStratRow({ id: 102, stratId: 10, kind: 'spawn', who: '' })
    );

    await act(async () => {
      await hook.result.current.addRow(10, 'spawn');
    });

    expect(actions.addStratRow).toHaveBeenCalledExactlyOnceWith(10, 'spawn');
    expect(rowIds(hook)).toEqual([100, 101, 102]);
  });

  it('removes a row at once and restores it when the delete fails', async () => {
    const hook = await setup();
    const removal = deferred<void>();
    actions.deleteStratRow.mockReturnValueOnce(removal.promise);

    act(() => {
      void hook.result.current.removeRow(10, 100);
    });
    expect(rowIds(hook)).toEqual([101]);
    expect(actions.deleteStratRow).toHaveBeenCalledWith(100);

    await act(async () => {
      removal.reject(new Error('boom'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(rowIds(hook)).toEqual([100, 101]);
  });

  it('reorders rows locally and on the server', async () => {
    const hook = await setup();

    act(() => hook.result.current.moveRow(10, 101, -1));
    await tick();

    expect(rowIds(hook)).toEqual([101, 100]);
    expect(actions.reorderStratRows).toHaveBeenCalledExactlyOnceWith([
      101, 100,
    ]);
  });

  it('ignores moves past the first or last row and unknown strats', async () => {
    const hook = await setup();

    act(() => {
      hook.result.current.moveRow(10, 100, -1);
      hook.result.current.moveRow(10, 101, 1);
      hook.result.current.moveRow(999, 100, 1);
    });
    await tick();

    expect(actions.reorderStratRows).not.toHaveBeenCalled();
    expect(rowIds(hook)).toEqual([100, 101]);
  });
});

describe('useStratbook: maps', () => {
  const mapNames = (hook: Hook) =>
    hook.result.current.book?.maps.map(map => map.name);

  it('adds the created map', async () => {
    const hook = await setup();
    const created = makeStratMap({ id: 3, slug: 'ancient', name: 'Ancient' });
    actions.createStratMap.mockResolvedValue(created);

    let returned: unknown;
    await act(async () => {
      returned = await hook.result.current.addMap('Ancient');
    });

    expect(actions.createStratMap).toHaveBeenCalledExactlyOnceWith('Ancient');
    expect(returned).toEqual(created);
    expect(mapNames(hook)).toEqual(['Nuke', 'Mirage', 'Ancient']);
  });

  it('replaces a renamed map, including its new slug', async () => {
    const hook = await setup();
    actions.renameStratMap.mockResolvedValue(
      makeStratMap({ id: 1, slug: 'nuke-2', name: 'Nuke 2' })
    );

    await act(async () => {
      await hook.result.current.renameMap(1, 'Nuke 2');
    });

    expect(actions.renameStratMap).toHaveBeenCalledExactlyOnceWith(1, 'Nuke 2');
    expect(hook.result.current.book?.maps[0]).toMatchObject({
      id: 1,
      slug: 'nuke-2',
      name: 'Nuke 2',
    });
    expect(mapNames(hook)).toEqual(['Nuke 2', 'Mirage']);
  });

  it('removes a map together with its strats, and restores both on failure', async () => {
    const hook = await setup();
    const removal = deferred<void>();
    actions.deleteStratMap.mockReturnValueOnce(removal.promise);

    act(() => {
      void hook.result.current.removeMap(1);
    });
    expect(mapNames(hook)).toEqual(['Mirage']);
    expect(stratIds(hook)).toEqual([20]);
    expect(actions.deleteStratMap).toHaveBeenCalledWith(1);

    await act(async () => {
      removal.reject(new Error('boom'));
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(mapNames(hook)).toEqual(['Nuke', 'Mirage']);
    expect(stratIds(hook)).toEqual([10, 12, 11, 20]);
  });

  it('reorders maps locally and on the server, but not past the edges', async () => {
    const hook = await setup();

    act(() => hook.result.current.moveMap(1, -1));
    await tick();
    expect(actions.reorderStratMaps).not.toHaveBeenCalled();

    act(() => hook.result.current.moveMap(2, -1));
    await tick();
    expect(mapNames(hook)).toEqual(['Mirage', 'Nuke']);
    expect(actions.reorderStratMaps).toHaveBeenCalledExactlyOnceWith([2, 1]);
  });
});

describe('useStratbook: pictures', () => {
  const pictureIds = (hook: Hook) =>
    strat(hook)?.pictures.map(picture => picture.id);

  it('appends an uploaded picture', async () => {
    const hook = await setup();
    actions.addStratPicture.mockResolvedValue({ id: 501, title: 'Smoke' });

    await act(async () => {
      await hook.result.current.addPicture(
        10,
        'Smoke',
        'data:image/jpeg;base64,AAAA'
      );
    });

    expect(actions.addStratPicture).toHaveBeenCalledExactlyOnceWith(
      10,
      'Smoke',
      'data:image/jpeg;base64,AAAA'
    );
    expect(pictureIds(hook)).toEqual([500, 501]);
  });

  it('removes a picture at once', async () => {
    const hook = await setup();
    actions.deleteStratPicture.mockReturnValueOnce(deferred<void>().promise);

    act(() => {
      void hook.result.current.removePicture(10, 500);
    });

    expect(pictureIds(hook)).toEqual([]);
    expect(actions.deleteStratPicture).toHaveBeenCalledWith(500);
  });
});
