import {
  type Player,
  type AvailabilityStatus,
  type StratMap,
  type StratRow,
} from '@/lib/db/schema';
import { type PlayerAvailability } from '@/lib/actions';
import { type Stratbook, type StratWithRows } from '@/lib/stratbook';

let nextId = 1;

export function makePlayer(overrides: Partial<Player> = {}): Player {
  const id = overrides.id ?? nextId++;
  return {
    id,
    name: `Player ${id}`,
    role: 'player',
    sortOrder: id,
    isActive: 1,
    color: 'gray',
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

export function makePlayerAvailability(
  player: Partial<Player>,
  availability: Record<string, AvailabilityStatus> = {}
): PlayerAvailability {
  return { player: makePlayer(player), availability };
}

export function makeStratMap(overrides: Partial<StratMap> = {}): StratMap {
  const id = overrides.id ?? nextId++;
  return {
    id,
    slug: `map-${id}`,
    name: `Map ${id}`,
    sortOrder: id,
    createdAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

export function makeStratRow(overrides: Partial<StratRow> = {}): StratRow {
  const id = overrides.id ?? nextId++;
  return {
    id,
    stratId: 1,
    kind: 'player',
    playerId: null,
    who: `Player ${id}`,
    position: '',
    job: '',
    color: 'gray',
    sortOrder: id,
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    ...overrides,
  };
}

export function makeStrat(
  overrides: Partial<StratWithRows> = {}
): StratWithRows {
  const id = overrides.id ?? nextId++;
  return {
    id,
    mapId: 1,
    side: 'T',
    name: `Strat ${id}`,
    note: '',
    isActive: true,
    sortOrder: id,
    updatedAt: new Date('2026-01-01T00:00:00Z'),
    rows: [],
    pictures: [],
    ...overrides,
  };
}

export function makeStratbook(overrides: Partial<Stratbook> = {}): Stratbook {
  return { maps: [], strats: [], players: [], ...overrides };
}
