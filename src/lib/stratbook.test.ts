import { describe, it, expect } from 'vitest';
import {
  makePlayer,
  makeStrat,
  makeStratRow,
  makeStratbook,
} from '@/test-utils/factories';
import {
  columnCount,
  dealIntoColumns,
  findPlayerByName,
  getRoster,
  getStratType,
  isMyRow,
  isPictureMimeType,
  isStratColor,
  isStratField,
  isStratRowField,
  isStratRowKind,
  isStratDensity,
  isStratSide,
  parseIdSet,
  rowsForMe,
  serializeIdSet,
  linkLabel,
  resolveBook,
  resolveRows,
  slugify,
  splitLinks,
  stratsFor,
  templateRows,
  uniqueSlug,
} from './stratbook';

describe('slugify', () => {
  it('lowercases and joins words with dashes', () => {
    expect(slugify('Dust 2')).toBe('dust-2');
    expect(slugify('  de_Train!! ')).toBe('de-train');
  });

  it('strips diacritics instead of dropping the letter', () => {
    expect(slugify('Überführung')).toBe('uberfuhrung');
  });

  it('returns an empty string when nothing usable is left', () => {
    expect(slugify('???')).toBe('');
  });
});

describe('uniqueSlug', () => {
  it('uses the plain slug when it is free', () => {
    expect(uniqueSlug('Nuke', ['ancient'])).toBe('nuke');
  });

  it('appends the first free number when the slug is taken', () => {
    expect(uniqueSlug('Nuke', ['nuke'])).toBe('nuke-2');
    expect(uniqueSlug('Nuke', ['nuke', 'nuke-2'])).toBe('nuke-3');
  });

  it('never hands out a slug that would shadow the pictures route', () => {
    expect(uniqueSlug('Pictures', [])).toBe('pictures-2');
  });

  it('falls back to "map" for a name without usable characters', () => {
    expect(uniqueSlug('!!!', [])).toBe('map');
    expect(uniqueSlug('!!!', ['map'])).toBe('map-2');
  });
});

describe('getStratType', () => {
  it('is null for a strat without rows', () => {
    expect(getStratType([])).toBeNull();
  });

  it('labels by who takes the rows', () => {
    expect(getStratType([{ kind: 'player' }, { kind: 'player' }])).toBe(
      'Fixed roles'
    );
    expect(getStratType([{ kind: 'spawn' }])).toBe('Spawn based');
    expect(getStratType([{ kind: 'spawn' }, { kind: 'player' }])).toBe('Mixed');
  });
});

describe('isMyRow', () => {
  const dimi = makePlayer({ id: 7, name: 'Dimi' });
  const free = (who: string, kind: 'player' | 'spawn' = 'player') => ({
    kind,
    who,
    playerId: null,
  });

  it('matches a row linked to the player, whatever its text says', () => {
    expect(
      isMyRow({ kind: 'player', who: 'old nick', playerId: 7 }, dimi)
    ).toBe(true);
  });

  it('does not match a row linked to someone else, even with my name on it', () => {
    expect(isMyRow({ kind: 'player', who: 'Dimi', playerId: 8 }, dimi)).toBe(
      false
    );
  });

  it('matches a free-text row by name regardless of case and whitespace', () => {
    expect(isMyRow(free(' dimi '), dimi)).toBe(true);
    expect(isMyRow(free('Dimi'), makePlayer({ name: ' dimi ' }))).toBe(true);
  });

  it('matches any of several slash-separated names', () => {
    const row = free('dimi / Tobi');
    expect(isMyRow(row, makePlayer({ name: 'Tobi' }))).toBe(true);
    expect(isMyRow(row, dimi)).toBe(true);
    expect(isMyRow(row, makePlayer({ name: 'Yuna' }))).toBe(false);
  });

  it('does not match on a partial name', () => {
    expect(isMyRow(free('IronDimi'), dimi)).toBe(false);
  });

  it('is never true for spawn rows or when nobody is picked', () => {
    expect(isMyRow(free('dimi', 'spawn'), dimi)).toBe(false);
    expect(isMyRow({ kind: 'spawn', who: 'x', playerId: 7 }, dimi)).toBe(false);
    expect(isMyRow(free('dimi'), null)).toBe(false);
  });
});

describe('getRoster', () => {
  it('lists the active planner players in planner order', () => {
    const anna = makePlayer({ name: 'Anna' });
    const gone = makePlayer({ name: 'Gone', isActive: 0 });
    const coach = makePlayer({ name: 'Coach', role: 'coach' });

    expect(getRoster({ players: [anna, gone, coach] })).toEqual([anna, coach]);
  });

  it('does not depend on the names typed on rows', () => {
    const book = makeStratbook({
      strats: [makeStrat({ rows: [makeStratRow({ who: 'Typed' })] })],
    });

    expect(getRoster(book)).toEqual([]);
  });
});

describe('findPlayerByName', () => {
  const players = [makePlayer({ name: 'Anna' }), makePlayer({ name: 'Ben' })];

  it('finds the player with that name, ignoring case and outer spaces', () => {
    expect(findPlayerByName(players, '  aNNa ')).toBe(players[0]);
  });

  it('is undefined for partial names, unknown names and empty input', () => {
    expect(findPlayerByName(players, 'Ann')).toBeUndefined();
    expect(findPlayerByName(players, 'Anna / Ben')).toBeUndefined();
    expect(findPlayerByName(players, '  ')).toBeUndefined();
  });
});

describe('resolveRows', () => {
  const anna = makePlayer({ id: 3, name: 'Anna', color: 'teal' });

  it('gives a linked row the current name and colour of its player', () => {
    const row = makeStratRow({
      playerId: 3,
      who: 'old name',
      color: 'gray',
      job: 'entry',
    });

    expect(resolveRows([row], [anna])).toEqual([
      { ...row, who: 'Anna', color: 'teal' },
    ]);
  });

  it('leaves free-text rows untouched', () => {
    const row = makeStratRow({ who: 'Anna / Ben', color: 'pink' });

    expect(resolveRows([row], [anna])[0]).toBe(row);
  });

  it('keeps the stored text of a row whose player is not known', () => {
    const row = makeStratRow({ playerId: 99, who: 'Leftover', color: 'red' });

    expect(resolveRows([row], [anna])[0]).toBe(row);
  });
});

describe('resolveBook', () => {
  it('resolves the rows of every strat with the players of the book', () => {
    const anna = makePlayer({ id: 3, name: 'Anna', color: 'teal' });
    const book = makeStratbook({
      players: [anna],
      strats: [
        makeStrat({ rows: [makeStratRow({ playerId: 3, who: 'x' })] }),
        makeStrat({ rows: [makeStratRow({ who: 'free', color: 'red' })] }),
      ],
    });

    const resolved = resolveBook(book);

    expect(resolved.strats[0].rows[0]).toMatchObject({
      who: 'Anna',
      color: 'teal',
    });
    expect(resolved.strats[1].rows[0]).toMatchObject({
      who: 'free',
      color: 'red',
    });
    expect(resolved.players).toBe(book.players);
  });
});

describe('templateRows', () => {
  it('builds empty linked rows for the first five players, skipping coaches', () => {
    const coach = makePlayer({ name: 'Coach', role: 'coach' });
    const players = ['A', 'B', 'C', 'D', 'E', 'F'].map(name =>
      makePlayer({ name, color: 'blue' })
    );

    const rows = templateRows([coach, ...players]);

    expect(rows.map(row => row.who)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(rows[0]).toEqual({
      kind: 'player',
      playerId: players[0].id,
      who: 'A',
      position: '',
      job: '',
      color: 'blue',
    });
  });

  it('is empty when the planner has no players', () => {
    expect(templateRows([])).toEqual([]);
  });
});

describe('stratsFor', () => {
  it('returns only the strats of that map and side, in book order', () => {
    const book = makeStratbook({
      strats: [
        makeStrat({ id: 1, mapId: 1, side: 'T' }),
        makeStrat({ id: 2, mapId: 1, side: 'CT' }),
        makeStrat({ id: 3, mapId: 2, side: 'T' }),
        makeStrat({ id: 4, mapId: 1, side: 'T' }),
      ],
    });

    expect(stratsFor(book, 1, 'T').map(strat => strat.id)).toEqual([1, 4]);
    expect(stratsFor(book, 3, 'T')).toEqual([]);
  });

  it('leaves inactive strats out, and returns only those on request', () => {
    const book = makeStratbook({
      strats: [
        makeStrat({ id: 1, mapId: 1, side: 'T' }),
        makeStrat({ id: 2, mapId: 1, side: 'T', isActive: false }),
        makeStrat({ id: 3, mapId: 1, side: 'CT', isActive: false }),
      ],
    });

    expect(stratsFor(book, 1, 'T').map(strat => strat.id)).toEqual([1]);
    expect(stratsFor(book, 1, 'T', false).map(strat => strat.id)).toEqual([2]);
  });
});

describe('splitLinks', () => {
  it('returns plain text untouched', () => {
    expect(splitLinks('open windows')).toEqual([
      { type: 'text', value: 'open windows' },
    ]);
    expect(splitLinks('')).toEqual([]);
  });

  it('leaves trailing punctuation outside the link', () => {
    expect(splitLinks('Watch https://youtu.be/abc?t=1, then play.')).toEqual([
      { type: 'text', value: 'Watch ' },
      { type: 'link', value: 'https://youtu.be/abc?t=1' },
      { type: 'text', value: ', then play.' },
    ]);
  });

  it('splits several links, including one at the very start', () => {
    expect(splitLinks('https://a.example/x\nhttp://b.example/y')).toEqual([
      { type: 'link', value: 'https://a.example/x' },
      { type: 'text', value: '\n' },
      { type: 'link', value: 'http://b.example/y' },
    ]);
  });
});

describe('linkLabel', () => {
  it('shows the host without www', () => {
    expect(linkLabel('https://www.youtube.com/watch?v=x')).toBe('youtube.com');
  });

  it('falls back to the raw text for something that is not a URL', () => {
    expect(linkLabel('not a url')).toBe('not a url');
  });
});

describe('type guards', () => {
  it('accept known values and reject everything else', () => {
    expect(isStratSide('CT')).toBe(true);
    expect(isStratSide('ct')).toBe(false);
    expect(isStratRowKind('spawn')).toBe(true);
    expect(isStratRowKind('bot')).toBe(false);
    expect(isStratColor('teal')).toBe(true);
    expect(isStratColor('#fff')).toBe(false);
    expect(isStratField('note')).toBe(true);
    expect(isStratField('mapId')).toBe(false);
    expect(isStratRowField('job')).toBe(true);
    expect(isStratRowField('stratId')).toBe(false);
    expect(isPictureMimeType('image/webp')).toBe(true);
    expect(isPictureMimeType('image/svg+xml')).toBe(false);
    expect(isStratSide(undefined)).toBe(false);
    expect(isStratColor(3)).toBe(false);
  });
});

describe('isStratDensity', () => {
  it('knows the two card sizes and nothing else', () => {
    expect(isStratDensity('compact')).toBe(true);
    expect(isStratDensity('expanded')).toBe(true);
    expect(isStratDensity('tiny')).toBe(false);
    expect(isStratDensity(null)).toBe(false);
  });
});

describe('rowsForMe', () => {
  const dimi = makePlayer({ id: 1, name: 'Dimi' });
  const mine = makeStratRow({ playerId: 1, who: 'Dimi' });
  const shared = makeStratRow({ who: 'dimi / Toby' });
  const other = makeStratRow({ who: 'Yush' });
  const spawn = makeStratRow({ kind: 'spawn', who: '1st spawn' });

  it('keeps only my rows, linked or named', () => {
    expect(rowsForMe([other, mine, spawn, shared], dimi)).toEqual([
      mine,
      shared,
    ]);
  });

  it('falls back to the spawn rows when none is mine', () => {
    expect(rowsForMe([other, spawn], dimi)).toEqual([spawn]);
  });

  it('is empty when the strat has nothing for me', () => {
    expect(rowsForMe([other], dimi)).toEqual([]);
  });

  it('keeps every row while nobody is picked', () => {
    expect(rowsForMe([other, spawn], null)).toEqual([other, spawn]);
  });
});

describe('parseIdSet / serializeIdSet', () => {
  it('round-trips a set of ids', () => {
    const ids = parseIdSet('3,11');
    expect([...ids]).toEqual([3, 11]);
    expect(serializeIdSet(ids)).toBe('3,11');
  });

  it('drops whatever is not a positive whole number', () => {
    expect([...parseIdSet('4,,x, ,1.5,-2,0,7')]).toEqual([4, 7]);
  });

  it('treats nothing stored as an empty set, and stores nothing for one', () => {
    expect(parseIdSet(null).size).toBe(0);
    expect(serializeIdSet(new Set())).toBeNull();
  });
});

describe('columnCount', () => {
  it('fits as many columns of the minimum width as there is room for', () => {
    expect(columnCount(420, 420, 16)).toBe(1);
    expect(columnCount(855, 420, 16)).toBe(1);
    expect(columnCount(856, 420, 16)).toBe(2);
    expect(columnCount(1300, 300, 10)).toBe(4);
  });

  it('is one column on a narrow or not yet measured element', () => {
    expect(columnCount(0, 420, 16)).toBe(1);
    expect(columnCount(200, 420, 16)).toBe(1);
  });
});

describe('dealIntoColumns', () => {
  it('deals left to right, so the top row keeps the reading order', () => {
    const columns = dealIntoColumns(['a', 'b', 'c', 'd', 'e'], 3);

    expect(columns.map(column => column.map(entry => entry.item))).toEqual([
      ['a', 'd'],
      ['b', 'e'],
      ['c'],
    ]);
    // every item remembers its place in the list (the card number)
    expect(columns[1]).toEqual([
      { item: 'b', index: 1 },
      { item: 'e', index: 4 },
    ]);
  });

  it('keeps empty columns, and treats a count below one as one', () => {
    expect(dealIntoColumns(['a'], 3).map(column => column.length)).toEqual([
      1, 0, 0,
    ]);
    expect(dealIntoColumns(['a', 'b'], 0)).toHaveLength(1);
  });
});
