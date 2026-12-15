import {
  STRAT_COLORS,
  STRAT_ROW_KINDS,
  STRAT_SIDES,
  type Strat,
  type StratColor,
  type StratMap,
  type StratRow,
  type StratRowKind,
  type StratSide,
} from './db/schema';

export interface StratPictureMeta {
  id: number;
  title: string;
}

export interface StratWithRows extends Strat {
  rows: StratRow[];
  pictures: StratPictureMeta[];
}

export interface Stratbook {
  maps: StratMap[];
  strats: StratWithRows[];
}

/** A row as the client sends it when creating a strat. */
export interface NewStratRow {
  kind: StratRowKind;
  who: string;
  position: string;
  job: string;
  color: StratColor;
}

export const STRAT_FIELDS = ['name', 'note', 'side'] as const;
export type StratField = (typeof STRAT_FIELDS)[number];

export const STRAT_ROW_FIELDS = [
  'who',
  'position',
  'job',
  'kind',
  'color',
] as const;
export type StratRowField = (typeof STRAT_ROW_FIELDS)[number];

/** Room for sub-strats and extra spawn slots beyond the five players. */
export const MAX_ROWS_PER_STRAT = 10;
export const MAX_PICTURES_PER_STRAT = 12;
/** Upper bound for one stored picture (base64 characters, ~900 kB). */
export const MAX_PICTURE_BASE64_LENGTH = 1_200_000;
export const PICTURE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export type PictureMimeType = (typeof PICTURE_MIME_TYPES)[number];

/** Slugs that would shadow a route below /stratbook. */
const RESERVED_SLUGS = new Set(['pictures']);

function includes<T extends string>(
  list: readonly T[],
  value: unknown
): value is T {
  return typeof value === 'string' && list.some(item => item === value);
}

export const isStratSide = (value: unknown): value is StratSide =>
  includes(STRAT_SIDES, value);
export const isStratRowKind = (value: unknown): value is StratRowKind =>
  includes(STRAT_ROW_KINDS, value);
export const isStratColor = (value: unknown): value is StratColor =>
  includes(STRAT_COLORS, value);
export const isStratField = (value: unknown): value is StratField =>
  includes(STRAT_FIELDS, value);
export const isStratRowField = (value: unknown): value is StratRowField =>
  includes(STRAT_ROW_FIELDS, value);
export const isPictureMimeType = (value: unknown): value is PictureMimeType =>
  includes(PICTURE_MIME_TYPES, value);

/** "Dust 2" → "dust-2", "Überführung" → "uberfuhrung". */
export function slugify(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** A slug for `name` that is not in `taken` (appends -2, -3, …). */
export function uniqueSlug(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  const base = slugify(name) || 'map';
  let candidate = base;
  for (let n = 2; used.has(candidate) || RESERVED_SLUGS.has(candidate); n++) {
    candidate = `${base}-${n}`;
  }
  return candidate;
}

export type StratType = 'Fixed roles' | 'Spawn based' | 'Mixed';

/** Label for a strat, derived from who takes its rows. null = no rows yet. */
export function getStratType(rows: Pick<StratRow, 'kind'>[]): StratType | null {
  if (rows.length === 0) return null;
  const hasPlayer = rows.some(row => row.kind === 'player');
  const hasSpawn = rows.some(row => row.kind === 'spawn');
  if (hasPlayer && hasSpawn) return 'Mixed';
  return hasSpawn ? 'Spawn based' : 'Fixed roles';
}

/** "Yush / Daniel" → ["yush", "daniel"] */
function whoNames(who: string): string[] {
  return who
    .split('/')
    .map(part => part.trim().toLowerCase())
    .filter(Boolean);
}

/** Is this row taken by `me`? Only fixed-player rows can be "mine". */
export function isMyRow(
  row: Pick<StratRow, 'kind' | 'who'>,
  me: string | null
): boolean {
  if (!me || row.kind !== 'player') return false;
  return whoNames(row.who).includes(me.trim().toLowerCase());
}

export interface RosterEntry {
  name: string;
  color: StratColor;
}

/**
 * The players the book knows about: every single name used on a fixed-player
 * row, most used first, with the colour it most recently had. Feeds the
 * "I am" picker, the name suggestions and the rows of a new strat.
 */
export function getRoster(book: Stratbook): RosterEntry[] {
  const seen = new Map<string, { entry: RosterEntry; count: number }>();
  for (const strat of book.strats) {
    for (const row of strat.rows) {
      if (row.kind !== 'player') continue;
      const names = row.who
        .split('/')
        .map(part => part.trim())
        .filter(Boolean);
      // "dimi / Toby" names two players but carries one colour: count the
      // names, but only let single-name rows decide a player's colour
      for (const name of names) {
        const key = name.toLowerCase();
        const known = seen.get(key);
        if (known) {
          known.count++;
          if (names.length === 1 && known.entry.color === 'gray') {
            known.entry.color = row.color;
          }
        } else {
          seen.set(key, {
            entry: { name, color: names.length === 1 ? row.color : 'gray' },
            count: 1,
          });
        }
      }
    }
  }
  return [...seen.values()]
    .sort((a, b) => b.count - a.count)
    .map(item => item.entry);
}

/** The colour a known player usually has, or null for an unknown name. */
export function colorForWho(
  roster: RosterEntry[],
  who: string
): StratColor | null {
  const [first] = whoNames(who);
  if (!first) return null;
  const match = roster.find(entry => entry.name.toLowerCase() === first);
  return match && match.color !== 'gray' ? match.color : null;
}

/** Rows a brand-new strat starts with: the five most used players. */
export function templateRows(roster: RosterEntry[]): NewStratRow[] {
  return roster.slice(0, 5).map(entry => ({
    kind: 'player',
    who: entry.name,
    position: '',
    job: '',
    color: entry.color,
  }));
}

export function stratsFor(
  book: Stratbook,
  mapId: number,
  side: StratSide
): StratWithRows[] {
  return book.strats.filter(
    strat => strat.mapId === mapId && strat.side === side
  );
}

export type TextPart =
  { type: 'text'; value: string } | { type: 'link'; value: string };

/** Splits a note into plain text and http(s) links so links can be rendered. */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const pattern = /https?:\/\/[^\s<>"']+/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    // trailing punctuation belongs to the sentence, not the URL
    const url = match[0].replace(/[.,;:!?)\]]+$/, '');
    if (match.index > last) {
      parts.push({ type: 'text', value: text.slice(last, match.index) });
    }
    parts.push({ type: 'link', value: url });
    last = match.index + url.length;
  }
  if (last < text.length) {
    parts.push({ type: 'text', value: text.slice(last) });
  }
  return parts;
}

/** "https://www.youtube.com/watch?v=x" → "youtube.com" */
export function linkLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}
