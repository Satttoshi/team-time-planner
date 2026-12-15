import { describe, it, expect } from 'vitest';
import { mapNameFromFile, parseCsv, parseStratSheet } from './stratbookImport';

// All sheets below are invented; they only mirror the layout quirks of the
// real exports (which stay out of the repo).

describe('parseCsv', () => {
  it('splits rows and cells', () => {
    expect(parseCsv('a,b,c\n1,,3')).toEqual([
      ['a', 'b', 'c'],
      ['1', '', '3'],
    ]);
  });

  it('keeps commas, line breaks and doubled quotes inside quoted cells', () => {
    expect(parseCsv('x,"one, two","line 1\nline 2","say ""go"""\r\ny')).toEqual(
      [['x', 'one, two', 'line 1\nline 2', 'say "go"'], ['y']]
    );
  });

  it('ignores a trailing line break but keeps empty trailing cells', () => {
    expect(parseCsv('a,\n')).toEqual([['a', '']]);
    expect(parseCsv('')).toEqual([]);
  });
});

describe('mapNameFromFile', () => {
  it('takes the sheet name after the last " - " and normalises the case', () => {
    expect(mapNameFromFile('Stratbook TactX - ANCIENT.csv')).toBe('Ancient');
    expect(mapNameFromFile('Stratbook TactX - DUST2.csv')).toBe('Dust2');
    expect(mapNameFromFile('.dump/Stratbook TactX - Mirage.csv')).toBe(
      'Mirage'
    );
  });

  it('falls back to the whole file name', () => {
    expect(mapNameFromFile('TRAIN.CSV')).toBe('Train');
  });
});

describe('parseStratSheet', () => {
  it('reads a T block and a CT block under a header row', () => {
    const csv = [
      ',Train T,,,,,,,,Train CT,,',
      'Rush,Yush,Ivy,smoke connector,,,,,Hold,Toby,A site,molly main',
      ',_Sparkje,Pop,,,,,,,dimi,B site,',
    ].join('\n');

    expect(parseStratSheet('Train', csv)).toEqual([
      {
        side: 'T',
        name: 'Rush',
        note: '',
        rows: [
          {
            kind: 'player',
            who: 'Yush',
            position: 'Ivy',
            job: 'smoke connector',
            color: 'green',
          },
          {
            kind: 'player',
            who: 'Sparkje',
            position: 'Pop',
            job: '',
            color: 'blue',
          },
        ],
      },
      {
        side: 'CT',
        name: 'Hold',
        note: '',
        rows: [
          {
            kind: 'player',
            who: 'Toby',
            position: 'A site',
            job: 'molly main',
            color: 'yellow',
          },
          {
            kind: 'player',
            who: 'dimi',
            position: 'B site',
            job: '',
            color: 'orange',
          },
        ],
      },
    ]);
  });

  it('finds a header-less CT block by its column of roster names and calls an unnamed strat "Default"', () => {
    const csv = [
      ',,,,,,,,,,',
      'Exec,yush,Main,flash,,,,,,Yush,Heaven',
      ',TOBY,Main,,,,,,,Toby,Ramp',
      ',irontony,Lurk,,,,,,,IronTony,Site',
    ].join('\n');

    const strats = parseStratSheet('Vertigo', csv);
    expect(strats.map(s => [s.side, s.name])).toEqual([
      ['T', 'Exec'],
      ['CT', 'Default'],
    ]);
    // case-insensitive match, canonical spelling out
    expect(strats[0].rows.map(r => r.who)).toEqual([
      'Yush',
      'Toby',
      'IronTony',
    ]);
    expect(strats[1].rows.map(r => r.position)).toEqual([
      'Heaven',
      'Ramp',
      'Site',
    ]);
  });

  it('reads a sheet without any CT block', () => {
    const strats = parseStratSheet('Office', 'Rush,Yush,Long,flash\n');
    expect(strats).toHaveLength(1);
    expect(strats[0].side).toBe('T');
  });

  it('turns non-roster rows into spawn rows and strips the sheet markers', () => {
    const csv = ['Pop,.ts 2,Stairs,smoke top', ',1st spawn,,molly close'].join(
      '\n'
    );

    expect(parseStratSheet('Train', csv)[0].rows).toEqual([
      {
        kind: 'spawn',
        who: 'ts 2',
        position: 'Stairs',
        job: 'smoke top',
        color: 'gray',
      },
      {
        kind: 'spawn',
        who: '1st spawn',
        position: '',
        job: 'molly close',
        color: 'gray',
      },
    ]);
  });

  it('keeps two players on one row and colours it by the first', () => {
    const [strat] = parseStratSheet('Train', 'Hold,Dimi/Toby,A,\n');
    expect(strat.rows[0]).toMatchObject({
      kind: 'player',
      who: 'dimi / Toby',
      color: 'orange',
    });
  });

  it('treats a mixed known/unknown pair as a spawn row', () => {
    const [strat] = parseStratSheet('Train', 'Hold,Yush/Somebody,A,hold\n');
    expect(strat.rows[0]).toMatchObject({ kind: 'spawn', color: 'gray' });
  });

  it('uses the position as the who of a row without a name', () => {
    const csv = ['Split,,Support,flash over roof', ',Yush,Main,'].join('\n');
    expect(parseStratSheet('Train', csv)[0].rows[0]).toEqual({
      kind: 'spawn',
      who: 'Support',
      position: '',
      job: 'flash over roof',
      color: 'gray',
    });
  });

  it('collects lone remarks, links and extra columns in the note', () => {
    const csv = [
      ',T,,,,,,,,CT,,',
      'Exec,Yush,Main,flash,,,go at 1:30,,,,,',
      ',,bad spawn: wait,,,,,,,,,',
      ',,,watch the demo,,,,,,,,',
      ',,https://example.com/demo,,,,,,,,,',
    ].join('\n');

    const [strat] = parseStratSheet('Train', csv);
    expect(strat.rows).toHaveLength(1);
    expect(strat.note).toBe(
      'bad spawn: wait\nwatch the demo\nhttps://example.com/demo\ngo at 1:30'
    );
  });

  it('reads the position column as the job when a strat has no job cells but long text', () => {
    const csv = [
      'Exec,.ts 1,"instant smoke, then flash twice"',
      ',.ts 2,go b',
    ].join('\n');

    expect(parseStratSheet('Train', csv)[0].rows).toEqual([
      {
        kind: 'spawn',
        who: 'ts 1',
        position: '',
        job: 'instant smoke, then flash twice',
        color: 'gray',
      },
      { kind: 'spawn', who: 'ts 2', position: '', job: 'go b', color: 'gray' },
    ]);
  });

  it('keeps short position-only cells as positions', () => {
    const csv = ['Afterplant,1,Apps', ',2,Pit'].join('\n');
    expect(
      parseStratSheet('Train', csv)[0].rows.map(r => [r.position, r.job])
    ).toEqual([
      ['Apps', ''],
      ['Pit', ''],
    ]);
  });

  it('flattens line breaks inside cells', () => {
    const [strat] = parseStratSheet(
      'Train',
      'Exec,Toby,Rush,"run in\n1st spawn: molly"\n'
    );
    expect(strat.rows[0].job).toBe('run in; 1st spawn: molly');
  });

  it('keeps empty roster rows but drops stray labels and empty strats', () => {
    const csv = [
      'Wrap,Yush,,',
      ',Toby,,',
      ',WALLS,,',
      'Just a heading,,,',
      'Another heading,,,',
    ].join('\n');

    const strats = parseStratSheet('Train', csv);
    expect(strats).toHaveLength(1);
    expect(strats[0].rows.map(r => r.who)).toEqual(['Yush', 'Toby']);
  });

  it('continues a strat across blank lines until the next name', () => {
    const csv = ['Rush,Spawn 1,,smoke', ',,,', ',Worst spawn,,lurk'].join('\n');
    const strats = parseStratSheet('Train', csv);
    expect(strats).toHaveLength(1);
    expect(strats[0].rows.map(r => r.who)).toEqual(['Spawn 1', 'Worst spawn']);
  });

  it('puts rows before the first named strat into "Default"', () => {
    const strats = parseStratSheet('Train', ',Yush,,\n,Toby,,\n');
    expect(strats).toEqual([
      expect.objectContaining({ side: 'T', name: 'Default' }),
    ]);
    expect(strats[0].rows).toHaveLength(2);
  });
});
