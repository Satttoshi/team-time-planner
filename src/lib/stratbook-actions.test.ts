import { describe, it, expect, vi, beforeEach, type Mock } from 'vitest';
import { chain, type ChainCall } from '@/test-utils/mockDb';
import { type Strat, type StratColor } from '@/lib/db/schema';
import {
  makePlayer,
  makeStrat,
  makeStratMap,
  makeStratRow,
} from '@/test-utils/factories';

const db = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  execute: vi.fn(),
}));

vi.mock('@/lib/db', async () => {
  const schema =
    await vi.importActual<typeof import('@/lib/db/schema')>('@/lib/db/schema');
  return { ...schema, db };
});

import {
  getStratbook,
  pollStratbook,
  createStratMap,
  renameStratMap,
  deleteStratMap,
  reorderStratMaps,
  createStrat,
  updateStratField,
  setStratActive,
  deleteStrat,
  reorderStrats,
  addStratRow,
  updateStratRowField,
  deleteStratRow,
  reorderStratRows,
  linkStratRow,
  setPlayerColor,
  addStratPicture,
  renameStratPicture,
  deleteStratPicture,
} from './stratbook-actions';
import {
  MAX_PICTURE_BASE64_LENGTH,
  MAX_PICTURES_PER_STRAT,
  MAX_ROWS_PER_STRAT,
  type NewStratRow,
} from './stratbook';

/** Queues `result` for the next call of a db method and records its chain. */
function next(method: Mock, result: unknown = []): ChainCall[] {
  const calls: ChainCall[] = [];
  method.mockReturnValueOnce(chain(result, calls));
  return calls;
}

/** The single argument of the first `.name(...)` call on a chain. */
function arg(calls: ChainCall[], name: string): unknown {
  return calls.find(call => call.method === name)?.args[0];
}

/** A strat as the strats table returns it, without rows and pictures. */
function stratRecord(overrides: Partial<Strat>): Strat {
  const strat = makeStrat(overrides);
  return {
    id: strat.id,
    mapId: strat.mapId,
    side: strat.side,
    name: strat.name,
    note: strat.note,
    isActive: strat.isActive,
    sortOrder: strat.sortOrder,
    updatedAt: strat.updatedAt,
  };
}

const PNG = 'data:image/png;base64,AAAA';

beforeEach(() => {
  vi.clearAllMocks();
  db.select.mockReset().mockImplementation(() => chain([]));
  db.insert.mockReset().mockImplementation(() => chain([]));
  db.update.mockReset().mockImplementation(() => chain([]));
  db.delete.mockReset().mockImplementation(() => chain([]));
  db.execute.mockReset().mockResolvedValue({ rows: [{ version: 'v1' }] });
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getStratbook', () => {
  it('attaches rows and pictures to their strat', async () => {
    const map = makeStratMap({ id: 1 });
    const first = stratRecord({ id: 10 });
    const second = stratRecord({ id: 11 });
    const rowA = makeStratRow({ id: 1, stratId: 10 });
    const rowB = makeStratRow({ id: 2, stratId: 11 });
    const rowC = makeStratRow({ id: 3, stratId: 10 });
    next(db.select, [map]);
    next(db.select, [first, second]);
    next(db.select, [rowA, rowB, rowC]);
    next(db.select, [
      { id: 7, stratId: 11, title: 'Spawns' },
      { id: 8, stratId: 11, title: 'Smoke' },
    ]);

    const book = await getStratbook();

    expect(book.maps).toEqual([map]);
    expect(book.players).toEqual([]);
    expect(book.strats).toEqual([
      { ...first, rows: [rowA, rowC], pictures: [] },
      {
        ...second,
        rows: [rowB],
        pictures: [
          { id: 7, title: 'Spawns' },
          { id: 8, title: 'Smoke' },
        ],
      },
    ]);
  });

  it('returns the planner players and shows their name and colour on linked rows', async () => {
    const anna = makePlayer({ id: 5, name: 'Anna', color: 'teal' });
    const benched = makePlayer({ id: 6, name: 'Benched', isActive: 0 });
    const linked = makeStratRow({
      id: 1,
      stratId: 10,
      playerId: 5,
      who: 'old name',
      color: 'gray',
    });
    const free = makeStratRow({ id: 2, stratId: 10, who: 'Anna / Ben' });
    const orphan = makeStratRow({
      id: 3,
      stratId: 10,
      playerId: 99,
      who: 'Gone',
    });
    next(db.select, []);
    next(db.select, [stratRecord({ id: 10 })]);
    next(db.select, [linked, free, orphan]);
    next(db.select, []);
    next(db.select, [anna, benched]);

    const book = await getStratbook();

    expect(book.players).toEqual([anna, benched]);
    expect(book.strats[0].rows).toEqual([
      { ...linked, who: 'Anna', color: 'teal' },
      free,
      orphan,
    ]);
  });

  it('never selects the picture data while polling', async () => {
    await getStratbook();

    const projections = db.select.mock.calls
      .map(call => call[0])
      .filter(projection => projection !== undefined);
    expect(projections).toHaveLength(1);
    expect(Object.keys(projections[0])).toEqual(['id', 'stratId', 'title']);
  });

  it('wraps database errors', async () => {
    db.select.mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(getStratbook()).rejects.toThrow(
      'Failed to load the stratbook'
    );
    expect(console.error).toHaveBeenCalled();
  });
});

describe('pollStratbook', () => {
  it('answers null after the version check alone when nothing changed', async () => {
    await expect(pollStratbook('v1')).resolves.toBeNull();

    expect(db.execute).toHaveBeenCalledTimes(1);
    expect(db.select).not.toHaveBeenCalled();
  });

  it.each([null, 'v0'])(
    'brings the book and its version to a client that has %s',
    async known => {
      const map = makeStratMap({ id: 1 });
      next(db.select, [map]);

      await expect(pollStratbook(known)).resolves.toEqual({
        version: 'v1',
        data: { maps: [map], strats: [], players: [] },
      });
    }
  );

  it('wraps database errors', async () => {
    db.execute.mockRejectedValue(new Error('boom'));

    await expect(pollStratbook('v1')).rejects.toThrow(
      'Failed to load the stratbook'
    );
  });
});

describe('createStratMap', () => {
  it('appends the map with a unique slug', async () => {
    const created = makeStratMap({ name: 'Nuke', slug: 'nuke-2' });
    next(db.select, [
      { slug: 'nuke', sortOrder: 1 },
      { slug: 'ancient', sortOrder: 4 },
    ]);
    const calls = next(db.insert, [created]);

    await expect(createStratMap('  Nuke ')).resolves.toEqual(created);
    expect(arg(calls, 'values')).toEqual({
      name: 'Nuke',
      slug: 'nuke-2',
      sortOrder: 5,
    });
  });

  it('starts at sort order 1 in an empty book', async () => {
    next(db.select, []);
    const calls = next(db.insert, [makeStratMap()]);

    await createStratMap('Mirage');
    expect(arg(calls, 'values')).toMatchObject({
      slug: 'mirage',
      sortOrder: 1,
    });
  });

  it('rejects a blank name without touching the database', async () => {
    await expect(createStratMap('   ')).rejects.toThrow('Map name is required');
    expect(db.select).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('cuts overlong names', async () => {
    next(db.select, []);
    const calls = next(db.insert, [makeStratMap()]);

    await createStratMap('x'.repeat(200));
    expect(arg(calls, 'values')).toMatchObject({ name: 'x'.repeat(60) });
  });
});

describe('renameStratMap', () => {
  it('keeps its own slug available when the name barely changes', async () => {
    const renamed = makeStratMap({ id: 1, name: 'NUKE', slug: 'nuke' });
    next(db.select, [
      { id: 1, slug: 'nuke' },
      { id: 2, slug: 'ancient' },
    ]);
    const calls = next(db.update, [renamed]);

    await expect(renameStratMap(1, 'NUKE')).resolves.toEqual(renamed);
    expect(arg(calls, 'set')).toEqual({ name: 'NUKE', slug: 'nuke' });
  });

  it('avoids the slug of another map', async () => {
    next(db.select, [
      { id: 1, slug: 'nuke' },
      { id: 2, slug: 'ancient' },
    ]);
    const calls = next(db.update, [makeStratMap()]);

    await renameStratMap(1, 'Ancient');
    expect(arg(calls, 'set')).toEqual({ name: 'Ancient', slug: 'ancient-2' });
  });

  it('fails when the map no longer exists', async () => {
    next(db.select, []);
    next(db.update, []);

    await expect(renameStratMap(99, 'Gone')).rejects.toThrow(
      'Failed to rename the map'
    );
  });

  it('rejects a blank name', async () => {
    await expect(renameStratMap(1, '')).rejects.toThrow('Map name is required');
    expect(db.update).not.toHaveBeenCalled();
  });
});

describe('deleting', () => {
  it.each([
    ['map', deleteStratMap, 'Failed to delete the map'],
    ['strat', deleteStrat, 'Failed to delete the strat'],
    ['row', deleteStratRow, 'Failed to delete the row'],
    ['picture', deleteStratPicture, 'Failed to delete the picture'],
  ])('deletes one %s and wraps failures', async (_what, action, message) => {
    const calls = next(db.delete);
    await action(5);
    expect(db.delete).toHaveBeenCalledTimes(1);
    expect(calls.map(call => call.method)).toEqual(['where']);

    db.delete.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    await expect(action(5)).rejects.toThrow(message);
  });
});

describe('reordering', () => {
  it.each([
    ['maps', reorderStratMaps, 'Failed to reorder the maps'],
    ['strats', reorderStrats, 'Failed to reorder the strats'],
    ['rows', reorderStratRows, 'Failed to reorder the rows'],
  ])('numbers the %s in the given order', async (_what, action, message) => {
    const chains = [next(db.update), next(db.update), next(db.update)];

    await action([30, 10, 20]);

    expect(chains.map(calls => arg(calls, 'set'))).toEqual([
      { sortOrder: 1 },
      { sortOrder: 2 },
      { sortOrder: 3 },
    ]);

    db.update.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    await expect(action([1])).rejects.toThrow(message);
  });
});

describe('createStrat', () => {
  const record = stratRecord({ id: 42, mapId: 3, side: 'CT', name: 'Tower' });

  it('appends an empty strat after the last one of the map', async () => {
    next(db.select, [{ value: 6 }]);
    const calls = next(db.insert, [record]);

    const strat = await createStrat(3, 'CT', ' Tower ');

    expect(arg(calls, 'values')).toEqual({
      mapId: 3,
      side: 'CT',
      name: 'Tower',
      sortOrder: 7,
    });
    expect(strat).toEqual({ ...record, rows: [], pictures: [] });
    expect(db.insert).toHaveBeenCalledTimes(1);
  });

  it('is the first strat when the map has none', async () => {
    next(db.select, [{ value: null }]);
    const calls = next(db.insert, [record]);

    await createStrat(3, 'T', 'Default');
    expect(arg(calls, 'values')).toMatchObject({ sortOrder: 1 });
  });

  it('inserts the template rows in order and returns them sorted', async () => {
    const template: NewStratRow[] = [
      {
        kind: 'player',
        playerId: 7,
        who: 'Yush',
        position: '',
        job: '',
        color: 'green',
      },
      { kind: 'spawn', who: '1st', position: 'A', job: 'go', color: 'gray' },
    ];
    const second = makeStratRow({ id: 2, stratId: 42, sortOrder: 2 });
    const first = makeStratRow({ id: 1, stratId: 42, sortOrder: 1 });
    next(db.select, [{ value: 0 }]);
    next(db.insert, [record]);
    const rowCalls = next(db.insert, [second, first]);

    const strat = await createStrat(3, 'CT', 'Tower', template);

    expect(arg(rowCalls, 'values')).toEqual([
      { ...template[0], stratId: 42, sortOrder: 1 },
      // a row without a player is stored as free text
      { ...template[1], playerId: null, stratId: 42, sortOrder: 2 },
    ]);
    expect(strat.rows).toEqual([first, second]);
  });

  it('caps the number of template rows', async () => {
    const template: NewStratRow[] = Array.from({ length: 25 }, (_, index) => ({
      kind: 'player',
      who: `P${index}`,
      position: '',
      job: '',
      color: 'gray',
    }));
    next(db.select, [{ value: 0 }]);
    next(db.insert, [record]);
    const rowCalls = next(db.insert, []);

    await createStrat(3, 'CT', 'Tower', template);

    expect(arg(rowCalls, 'values')).toHaveLength(MAX_ROWS_PER_STRAT);
  });

  it('rejects a blank name and wraps database errors', async () => {
    await expect(createStrat(3, 'T', ' ')).rejects.toThrow(
      'Strat name is required'
    );
    expect(db.insert).not.toHaveBeenCalled();

    db.select.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    await expect(createStrat(3, 'T', 'Default')).rejects.toThrow(
      'Failed to create the strat'
    );
  });
});

describe('setStratActive', () => {
  it.each([false, true])('writes only the active flag (%s)', async isActive => {
    const calls = next(db.update);

    await setStratActive(7, isActive);

    expect(db.update).toHaveBeenCalledTimes(1);
    expect(arg(calls, 'set')).toEqual({
      isActive,
      updatedAt: expect.any(Date),
    });
  });

  it('reports a failed write with a stable message', async () => {
    db.update.mockImplementationOnce(() => {
      throw new Error('boom');
    });

    await expect(setStratActive(7, false)).rejects.toThrow(
      'Failed to save the strat'
    );
  });
});

describe('updateStratField', () => {
  it.each([
    ['name', 'Betboom', { name: 'Betboom' }],
    ['note', 'open windows', { note: 'open windows' }],
    ['side', 'CT', { side: 'CT' }],
  ])('writes only the %s column', async (field, value, expected) => {
    const calls = next(db.update);

    await updateStratField(7, field, value);

    expect(db.update).toHaveBeenCalledTimes(1);
    expect(arg(calls, 'set')).toEqual({
      ...expected,
      updatedAt: expect.any(Date),
    });
  });

  it('rejects fields that are not editable', async () => {
    await expect(updateStratField(7, 'mapId', '2')).rejects.toThrow(
      'Unknown strat field'
    );
    await expect(updateStratField(7, 'sortOrder', '2')).rejects.toThrow(
      'Unknown strat field'
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('refuses an unknown side', async () => {
    await expect(updateStratField(7, 'side', 'Spectator')).rejects.toThrow(
      'Failed to save the strat'
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('cuts an overlong note', async () => {
    const calls = next(db.update);

    await updateStratField(7, 'note', 'n'.repeat(5000));
    expect(arg(calls, 'set')).toMatchObject({ note: 'n'.repeat(2000) });
  });
});

describe('addStratRow', () => {
  it('appends a row of the requested kind', async () => {
    const row = makeStratRow({ kind: 'spawn' });
    next(db.select, [{ sortOrder: 1 }, { sortOrder: 4 }]);
    const calls = next(db.insert, [row]);

    await expect(addStratRow(9, 'spawn')).resolves.toEqual(row);
    expect(arg(calls, 'values')).toEqual({
      stratId: 9,
      kind: 'spawn',
      sortOrder: 5,
    });
  });

  it('refuses to grow a strat past the row limit', async () => {
    next(
      db.select,
      Array.from({ length: MAX_ROWS_PER_STRAT }, (_, index) => ({
        sortOrder: index + 1,
      }))
    );

    await expect(addStratRow(9, 'player')).rejects.toThrow(
      'Failed to add the row'
    );
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe('updateStratRowField', () => {
  it.each([
    ['who', 'Yush', { who: 'Yush' }],
    ['position', 'Silo', { position: 'Silo' }],
    ['job', 'smoke cross', { job: 'smoke cross' }],
    ['kind', 'spawn', { kind: 'spawn' }],
    ['color', 'teal', { color: 'teal' }],
  ])('writes only the %s cell', async (field, value, expected) => {
    const calls = next(db.update);

    await updateStratRowField(3, field, value);

    expect(db.update).toHaveBeenCalledTimes(1);
    expect(arg(calls, 'set')).toEqual({
      ...expected,
      updatedAt: expect.any(Date),
    });
  });

  it('rejects fields that are not editable', async () => {
    await expect(updateStratRowField(3, 'stratId', '1')).rejects.toThrow(
      'Unknown row field'
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('refuses an unknown kind or colour', async () => {
    await expect(updateStratRowField(3, 'kind', 'bot')).rejects.toThrow(
      'Failed to save the row'
    );
    await expect(updateStratRowField(3, 'color', '#ff0000')).rejects.toThrow(
      'Failed to save the row'
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('wraps database errors', async () => {
    db.update.mockImplementationOnce(() => {
      throw new Error('boom');
    });

    await expect(updateStratRowField(3, 'job', 'x')).rejects.toThrow(
      'Failed to save the row'
    );
  });
});

describe('linkStratRow', () => {
  it('writes only the player of the row', async () => {
    const calls = next(db.update);

    await linkStratRow(3, 7);

    expect(db.update).toHaveBeenCalledTimes(1);
    expect(arg(calls, 'set')).toEqual({
      playerId: 7,
      updatedAt: expect.any(Date),
    });
  });

  it('unlinks with null', async () => {
    const calls = next(db.update);

    await linkStratRow(3, null);

    expect(arg(calls, 'set')).toEqual({
      playerId: null,
      updatedAt: expect.any(Date),
    });
  });

  it('refuses a player id that is not a whole number', async () => {
    await expect(linkStratRow(3, 1.5)).rejects.toThrow('Unknown player');
    await expect(linkStratRow(3, Number.NaN)).rejects.toThrow('Unknown player');
    expect(db.update).not.toHaveBeenCalled();
  });

  it('wraps database errors', async () => {
    db.update.mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(linkStratRow(3, 7)).rejects.toThrow(
      'Failed to save the change'
    );
  });
});

describe('setPlayerColor', () => {
  it('writes only the colour of the player', async () => {
    const calls = next(db.update);

    await setPlayerColor(7, 'teal');

    expect(db.update).toHaveBeenCalledTimes(1);
    expect(arg(calls, 'set')).toEqual({ color: 'teal' });
  });

  it('refuses a colour that is not a known key', async () => {
    // what an untrusted client could send past the type
    const untrusted: StratColor = JSON.parse('"#ff0000"');

    await expect(setPlayerColor(7, untrusted)).rejects.toThrow(
      'Unknown colour'
    );
    expect(db.update).not.toHaveBeenCalled();
  });

  it('wraps database errors', async () => {
    db.update.mockImplementation(() => {
      throw new Error('boom');
    });

    await expect(setPlayerColor(7, 'teal')).rejects.toThrow(
      'Failed to save the colour'
    );
  });
});

describe('addStratPicture', () => {
  it('stores the decoded parts of the data URL', async () => {
    next(db.select, [{ sortOrder: 2 }]);
    const calls = next(db.insert, [{ id: 5, title: 'Spawns' }]);

    await expect(addStratPicture(4, '  Spawns ', PNG)).resolves.toEqual({
      id: 5,
      title: 'Spawns',
    });
    expect(arg(calls, 'values')).toEqual({
      stratId: 4,
      title: 'Spawns',
      mimeType: 'image/png',
      data: 'AAAA',
      sortOrder: 3,
    });
  });

  it.each([
    ['something that is not a data URL', 'https://example.com/a.png'],
    ['an unsupported image type', 'data:image/gif;base64,AAAA'],
    ['a script disguised as a picture', 'data:text/html;base64,AAAA'],
    ['data that is not base64', 'data:image/png;base64,<svg onload=x>'],
  ])('rejects %s', async (_what, dataUrl) => {
    await expect(addStratPicture(4, 'x', dataUrl)).rejects.toThrow(
      'Unsupported picture format'
    );
    expect(db.insert).not.toHaveBeenCalled();
  });

  it('rejects a picture above the size limit', async () => {
    const tooLarge = `data:image/jpeg;base64,${'A'.repeat(MAX_PICTURE_BASE64_LENGTH + 1)}`;

    await expect(addStratPicture(4, 'x', tooLarge)).rejects.toThrow(
      'Picture is too large'
    );
    expect(db.select).not.toHaveBeenCalled();
  });

  it('refuses more pictures than a strat may hold', async () => {
    next(
      db.select,
      Array.from({ length: MAX_PICTURES_PER_STRAT }, (_, index) => ({
        sortOrder: index + 1,
      }))
    );

    await expect(addStratPicture(4, 'x', PNG)).rejects.toThrow(
      'Failed to add the picture'
    );
    expect(db.insert).not.toHaveBeenCalled();
  });
});

describe('renameStratPicture', () => {
  it('saves the trimmed title', async () => {
    const calls = next(db.update);

    await renameStratPicture(5, '  Smoke – Inside Cave ');
    expect(arg(calls, 'set')).toEqual({ title: 'Smoke – Inside Cave' });
  });

  it('wraps database errors', async () => {
    db.update.mockImplementationOnce(() => {
      throw new Error('boom');
    });

    await expect(renameStratPicture(5, 'x')).rejects.toThrow(
      'Failed to rename the picture'
    );
  });
});
