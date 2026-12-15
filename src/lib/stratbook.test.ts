import { describe, it, expect } from 'vitest';
import { makeStrat, makeStratRow, makeStratbook } from '@/test-utils/factories';
import {
  colorForWho,
  getRoster,
  getStratType,
  isMyRow,
  isPictureMimeType,
  isStratColor,
  isStratField,
  isStratRowField,
  isStratRowKind,
  isStratSide,
  linkLabel,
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
  it('matches the name regardless of case and whitespace', () => {
    expect(isMyRow({ kind: 'player', who: 'Dimi' }, ' dimi ')).toBe(true);
  });

  it('matches any of several slash-separated names', () => {
    const row = { kind: 'player', who: 'dimi / Toby' } as const;
    expect(isMyRow(row, 'Toby')).toBe(true);
    expect(isMyRow(row, 'dimi')).toBe(true);
    expect(isMyRow(row, 'Yush')).toBe(false);
  });

  it('does not match on a partial name', () => {
    expect(isMyRow({ kind: 'player', who: 'IronTony' }, 'Tony')).toBe(false);
  });

  it('is never true for spawn rows or when nobody is picked', () => {
    expect(isMyRow({ kind: 'spawn', who: 'dimi' }, 'dimi')).toBe(false);
    expect(isMyRow({ kind: 'player', who: 'dimi' }, null)).toBe(false);
    expect(isMyRow({ kind: 'player', who: 'dimi' }, '')).toBe(false);
  });
});

describe('getRoster', () => {
  it('lists players most used first and ignores spawn rows', () => {
    const book = makeStratbook({
      strats: [
        makeStrat({
          rows: [
            makeStratRow({ who: 'Toby', color: 'yellow' }),
            makeStratRow({ who: 'Yush', color: 'green' }),
            makeStratRow({ kind: 'spawn', who: '1st spawn', color: 'red' }),
          ],
        }),
        makeStrat({
          rows: [
            makeStratRow({ who: 'yush', color: 'green' }),
            makeStratRow({ who: '  ', color: 'pink' }),
          ],
        }),
      ],
    });

    expect(getRoster(book)).toEqual([
      { name: 'Yush', color: 'green' },
      { name: 'Toby', color: 'yellow' },
    ]);
  });

  it('counts both names of a shared row but does not let it set a colour', () => {
    const book = makeStratbook({
      strats: [
        makeStrat({
          rows: [
            makeStratRow({ who: 'dimi / Toby', color: 'orange' }),
            makeStratRow({ who: 'Toby', color: 'yellow' }),
          ],
        }),
      ],
    });

    expect(getRoster(book)).toEqual([
      { name: 'Toby', color: 'yellow' },
      { name: 'dimi', color: 'gray' },
    ]);
  });

  it('keeps the first real colour a player had', () => {
    const book = makeStratbook({
      strats: [
        makeStrat({
          rows: [
            makeStratRow({ who: 'Yush', color: 'green' }),
            makeStratRow({ who: 'Yush', color: 'red' }),
          ],
        }),
      ],
    });

    expect(getRoster(book)).toEqual([{ name: 'Yush', color: 'green' }]);
  });
});

describe('colorForWho', () => {
  const roster = [
    { name: 'Yush', color: 'green' },
    { name: 'Daniel', color: 'gray' },
  ] as const;

  it('returns the colour of a known player, case-insensitively', () => {
    expect(colorForWho([...roster], 'yush')).toBe('green');
  });

  it('uses the first name of a shared row', () => {
    expect(colorForWho([...roster], 'Yush / Daniel')).toBe('green');
  });

  it('is null for unknown names, uncoloured players and empty input', () => {
    expect(colorForWho([...roster], 'Nobody')).toBeNull();
    expect(colorForWho([...roster], 'Daniel')).toBeNull();
    expect(colorForWho([...roster], ' ')).toBeNull();
  });
});

describe('templateRows', () => {
  it('builds empty fixed-player rows for the five most used players', () => {
    const roster = ['A', 'B', 'C', 'D', 'E', 'F'].map(name => ({
      name,
      color: 'blue' as const,
    }));

    const rows = templateRows(roster);

    expect(rows.map(row => row.who)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(rows[0]).toEqual({
      kind: 'player',
      who: 'A',
      position: '',
      job: '',
      color: 'blue',
    });
  });

  it('is empty for an empty book', () => {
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
