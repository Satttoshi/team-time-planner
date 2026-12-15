import { type StratColor, type StratSide } from './db/schema';
import { type NewStratRow } from './stratbook';

/**
 * Turns one sheet of the team's old Google-Sheets stratbook (CSV export) into
 * strats. The sheets were laid out by hand, so this is a set of heuristics:
 * a T block on the left, a CT block further right, one strat per named group
 * of rows, each row "who | position | job".
 */

export interface ImportedStrat {
  side: StratSide;
  name: string;
  note: string;
  rows: NewStratRow[];
}

/** Canonical spelling and marker colour of the players the sheets mention. */
const ROSTER: { name: string; color: StratColor }[] = [
  { name: 'Yush', color: 'green' },
  { name: 'Toby', color: 'yellow' },
  { name: 'dimi', color: 'orange' },
  { name: 'IronTony', color: 'purple' },
  { name: 'Sparkje', color: 'blue' },
  { name: 'Daniel', color: 'pink' },
];

const LONG_CELL = 25;
/** The CT block never starts left of this column. */
const MIN_CT_COLUMN = 5;

/** RFC-4180-ish parser: quoted fields, doubled quotes, newlines in quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** "Stratbook TactX - ANCIENT.csv" → "Ancient" */
export function mapNameFromFile(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.csv$/i, '');
  const name = base.slice(base.lastIndexOf(' - ') + 1).replace(/^[-\s]+/, '');
  const lower = name.trim().toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

/** Trims a cell and flattens line breaks inside it. */
function clean(value: string | undefined): string {
  return (value ?? '')
    .split(/\r?\n/)
    .map(part => part.trim())
    .filter(Boolean)
    .join('; ');
}

/** "_Sparkje" → "Sparkje", ".ts 1" → "ts 1" */
function stripMarker(value: string): string {
  return value.replace(/^[._\s]+/, '').trim();
}

function rosterEntry(name: string) {
  const key = stripMarker(name).toLowerCase();
  return ROSTER.find(entry => entry.name.toLowerCase() === key);
}

/** All roster players named by a who-cell, or null if any name is unknown. */
function rosterPlayers(who: string) {
  const names = who
    .split('/')
    .map(part => part.trim())
    .filter(Boolean);
  if (names.length === 0) return null;
  const entries = [];
  for (const name of names) {
    const entry = rosterEntry(name);
    if (!entry) return null;
    entries.push(entry);
  }
  return entries;
}

function isLong(value: string): boolean {
  return value.length > LONG_CELL || value.includes(',');
}

/** The column holding the CT block's "who" cells, or null without a CT block. */
function findCtWhoColumn(rows: string[][]): number | null {
  const header = rows[0] ?? [];
  for (let col = 2; col < header.length; col++) {
    if (/(^|\s)CT$/i.test(header[col].trim())) return col;
  }
  const width = Math.max(0, ...rows.map(row => row.length));
  for (let col = MIN_CT_COLUMN; col < width; col++) {
    const hits = rows.filter(row => rosterEntry(clean(row[col]))).length;
    if (hits >= 3) return col;
  }
  return null;
}

function hasHeaderRow(rows: string[][], ctWho: number | null): boolean {
  const header = rows[0] ?? [];
  const isSide = (value: string | undefined) =>
    /(^|\s)C?T$/i.test((value ?? '').trim());
  return isSide(header[1]) || (ctWho !== null && isSide(header[ctWho]));
}

interface RawEntry {
  who: string;
  position: string;
  job: string;
}

interface RawStrat {
  name: string;
  entries: RawEntry[];
  notes: string[];
}

interface Block {
  side: StratSide;
  /** Column of the strat name; who/position/job follow it. */
  nameCol: number;
  /** Extra columns right of "job": [from, to). Their text goes to the note. */
  extras: [number, number];
}

function readBlock(rows: string[][], block: Block): RawStrat[] {
  const result: RawStrat[] = [];
  let current: RawStrat | null = null;

  for (const row of rows) {
    const name = block.nameCol >= 0 ? clean(row[block.nameCol]) : '';
    const entry: RawEntry = {
      who: clean(row[block.nameCol + 1]),
      position: clean(row[block.nameCol + 2]),
      job: clean(row[block.nameCol + 3]),
    };
    const extras = row
      .slice(block.extras[0], block.extras[1])
      .map(clean)
      .filter(Boolean);

    if (name) {
      current = { name, entries: [], notes: [] };
      result.push(current);
    }
    const isEmpty =
      !entry.who && !entry.position && !entry.job && extras.length === 0;
    if (isEmpty) continue;

    if (!current) {
      // rows before the first named strat (or a block without any names)
      current = { name: 'Default', entries: [], notes: [] };
      result.push(current);
    }
    if (entry.who || entry.position || entry.job) {
      current.entries.push(entry);
    }
    current.notes.push(...extras);
  }
  return result;
}

function toStrat(side: StratSide, raw: RawStrat): ImportedStrat | null {
  const rows: NewStratRow[] = [];
  const notes: string[] = [];

  // Some strats only have "who | job": no job cell anywhere, long text in
  // the position column. Read that column as the job then.
  const jobInPosition =
    raw.entries.every(entry => !entry.job) &&
    raw.entries.some(entry => entry.who && isLong(entry.position));

  for (const entry of raw.entries) {
    if (!entry.who) {
      if (entry.position && entry.job) {
        // a role instead of a name: "Support | Heaven molly"
        rows.push({
          kind: 'spawn',
          who: stripMarker(entry.position),
          position: '',
          job: entry.job,
          color: 'gray',
        });
      } else {
        // a lone remark or link under the rows
        notes.push(entry.position || entry.job);
      }
      continue;
    }

    const position = jobInPosition ? '' : entry.position;
    const job = jobInPosition ? entry.position : entry.job;
    const players = rosterPlayers(entry.who);
    if (players) {
      rows.push({
        kind: 'player',
        who: players.map(player => player.name).join(' / '),
        position,
        job,
        color: players[0].color,
      });
    } else if (position || job) {
      rows.push({
        kind: 'spawn',
        who: stripMarker(entry.who),
        position,
        job,
        color: 'gray',
      });
    }
    // an unknown who with nothing else is a stray label: dropped
  }

  notes.push(...raw.notes);
  const note = notes.filter(Boolean).join('\n');
  if (rows.length === 0 && !note) return null;
  return { side, name: raw.name, note, rows };
}

export function parseStratSheet(
  _mapName: string,
  csv: string
): ImportedStrat[] {
  const all = parseCsv(csv);
  const ctWho = findCtWhoColumn(all);
  const rows = hasHeaderRow(all, ctWho) ? all.slice(1) : all;
  const width = Math.max(0, ...all.map(row => row.length));

  const blocks: Block[] = [
    { side: 'T', nameCol: 0, extras: [4, ctWho === null ? width : ctWho - 1] },
  ];
  if (ctWho !== null) {
    blocks.push({ side: 'CT', nameCol: ctWho - 1, extras: [ctWho + 3, width] });
  }

  const strats: ImportedStrat[] = [];
  for (const block of blocks) {
    for (const raw of readBlock(rows, block)) {
      const strat = toStrat(block.side, raw);
      if (strat) strats.push(strat);
    }
  }
  return strats;
}
