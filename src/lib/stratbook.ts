import {
  STRAT_COLORS,
  STRAT_ROW_KINDS,
  STRAT_SIDES,
  type Player,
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
  /** The planner's players (all of them, in planner order). */
  players: Player[];
}

/** A row as the client sends it when creating a strat. */
export interface NewStratRow {
  kind: StratRowKind;
  /** Planner player the row belongs to; omitted or null = free text. */
  playerId?: number | null;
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

/**
 * Is this row taken by `me`? A row linked to the planner player is, and so is
 * a free-text player row that names them ("Yush / Daniel").
 */
export function isMyRow(
  row: Pick<StratRow, 'kind' | 'who' | 'playerId'>,
  me: Pick<Player, 'id' | 'name'> | null
): boolean {
  if (!me || row.kind !== 'player') return false;
  if (row.playerId !== null) return row.playerId === me.id;
  return whoNames(row.who).includes(me.name.trim().toLowerCase());
}

/**
 * The players offered in the stratbook ("I am", name suggestions, the rows of
 * a new strat): the planner's active players, in planner order.
 */
export function getRoster(book: Pick<Stratbook, 'players'>): Player[] {
  return book.players.filter(player => player.isActive === 1);
}

/** The planner player with exactly this name (case and spaces ignored). */
export function findPlayerByName(
  players: Player[],
  name: string
): Player | undefined {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return undefined;
  return players.find(player => player.name.trim().toLowerCase() === wanted);
}

/** `book` with every linked row showing its player's current name and colour. */
export function resolveBook(book: Stratbook): Stratbook {
  return {
    ...book,
    strats: book.strats.map(strat => ({
      ...strat,
      rows: resolveRows(strat.rows, book.players),
    })),
  };
}

/**
 * Rows as they are shown: a row linked to a planner player takes that
 * player's current name and colour, so renaming someone in the planner
 * renames them in every strat. Unlinked rows keep their own text and colour.
 */
export function resolveRows<
  T extends Pick<StratRow, 'playerId' | 'who' | 'color'>,
>(rows: T[], players: Player[]): T[] {
  const byId = new Map(players.map(player => [player.id, player]));
  return rows.map(row => {
    const player = row.playerId === null ? undefined : byId.get(row.playerId);
    return player ? { ...row, who: player.name, color: player.color } : row;
  });
}

/** Rows a brand-new strat starts with: the first five active players. */
export function templateRows(roster: Player[]): NewStratRow[] {
  return roster
    .filter(player => player.role === 'player')
    .slice(0, 5)
    .map(player => ({
      kind: 'player',
      playerId: player.id,
      who: player.name,
      position: '',
      job: '',
      color: player.color,
    }));
}

/**
 * The strats of one map and side that are in play: the numbered list. Pass
 * `active: false` for the parked ones instead.
 */
export function stratsFor(
  book: Stratbook,
  mapId: number,
  side: StratSide,
  active = true
): StratWithRows[] {
  return book.strats.filter(
    strat =>
      strat.mapId === mapId && strat.side === side && strat.isActive === active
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

// ---------- overview view options (kept per device) ----------

export const STRAT_DENSITIES = ['expanded', 'compact'] as const;
export type StratDensity = (typeof STRAT_DENSITIES)[number];

export const isStratDensity = (value: unknown): value is StratDensity =>
  includes(STRAT_DENSITIES, value);

/**
 * The rows that tell `me` what to do, for the overview's "only me" option:
 * the rows I take. Without one, my job depends on the spawn, so the spawn
 * rows are shown. Nobody picked = every row.
 */
export function rowsForMe<
  T extends Pick<StratRow, 'kind' | 'who' | 'playerId'>,
>(rows: T[], me: Pick<Player, 'id' | 'name'> | null): T[] {
  if (!me) return rows;
  const mine = rows.filter(row => isMyRow(row, me));
  return mine.length > 0 ? mine : rows.filter(row => row.kind === 'spawn');
}

/** "3,11" → {3, 11}; anything that is not a positive whole number is dropped. */
export function parseIdSet(value: string | null): Set<number> {
  const ids = new Set<number>();
  for (const part of (value ?? '').split(',')) {
    const id = Number(part);
    if (part.trim() !== '' && Number.isInteger(id) && id > 0) ids.add(id);
  }
  return ids;
}

/** The reverse of `parseIdSet`; null for an empty set (nothing to store). */
export function serializeIdSet(ids: Iterable<number>): string | null {
  const list = [...ids];
  return list.length > 0 ? list.join(',') : null;
}

/** How many columns of at least `minWidth` fit into `width` (never fewer than one). */
export function columnCount(
  width: number,
  minWidth: number,
  gap: number
): number {
  return Math.max(1, Math.floor((width + gap) / (minWidth + gap)));
}

/**
 * Deals `items` into `count` columns, left to right, so the first row still
 * reads 1, 2, 3 while every column stacks its own cards without gaps. Each
 * entry keeps the item's place in the original list.
 */
export function dealIntoColumns<T>(
  items: T[],
  count: number
): { item: T; index: number }[][] {
  const columns: { item: T; index: number }[][] = Array.from(
    { length: Math.max(1, count) },
    () => []
  );
  items.forEach((item, index) => {
    columns[index % columns.length].push({ item, index });
  });
  return columns;
}
