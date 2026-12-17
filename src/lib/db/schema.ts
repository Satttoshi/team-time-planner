import {
  pgTable,
  serial,
  text,
  timestamp,
  jsonb,
  integer,
  boolean,
} from 'drizzle-orm/pg-core';

// Marker colours are stored as keys; the values live in globals.css
// (`--color-marker-*`) so each has a light and a dark variant.
export const STRAT_COLORS = [
  'gray',
  'green',
  'yellow',
  'orange',
  'purple',
  'blue',
  'pink',
  'red',
  'teal',
] as const;
export type StratColor = (typeof STRAT_COLORS)[number];

export const players = pgTable('players', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  role: text('role', { enum: ['player', 'coach'] })
    .notNull()
    .default('player'),
  sortOrder: integer('sort_order').notNull().default(1),
  isActive: integer('is_active').notNull().default(1),
  // marker colour in the stratbook (rows linked to this player show it)
  color: text('color', { enum: STRAT_COLORS }).notNull().default('gray'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const availability = pgTable('availability', {
  id: serial('id').primaryKey(),
  playerId: integer('player_id')
    .notNull()
    .references(() => players.id, { onDelete: 'cascade' }),
  date: text('date').notNull(), // Format: YYYY-MM-DD
  hours: jsonb('hours')
    .notNull()
    .default('{}')
    .$type<Record<string, AvailabilityStatus>>(), // { "19": "ready", "20": "uncertain", "21": "unready", "22": "ready", "23": "uncertain" }
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export type Player = typeof players.$inferSelect;

export type Availability = typeof availability.$inferSelect;

export type AvailabilityStatus = 'ready' | 'uncertain' | 'unready' | 'unknown';

// ---------- Stratbook ----------

export const STRAT_SIDES = ['T', 'CT'] as const;
export type StratSide = (typeof STRAT_SIDES)[number];

export const STRAT_ROW_KINDS = ['player', 'spawn'] as const;
// 'player' = a fixed player takes the row, 'spawn' = whoever gets the spawn
export type StratRowKind = (typeof STRAT_ROW_KINDS)[number];

export const stratMaps = pgTable('strat_maps', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  sortOrder: integer('sort_order').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const strats = pgTable('strats', {
  id: serial('id').primaryKey(),
  mapId: integer('map_id')
    .notNull()
    .references(() => stratMaps.id, { onDelete: 'cascade' }),
  side: text('side', { enum: STRAT_SIDES }).notNull(),
  name: text('name').notNull(),
  note: text('note').notNull().default(''),
  // false = parked: kept with everything in it, but out of the map's numbered
  // list (a strat the team no longer plays, or one that is not ready yet)
  isActive: boolean('is_active').notNull().default(true),
  sortOrder: integer('sort_order').notNull().default(1),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// One row per player/spawn slot. Rows are their own table (instead of a jsonb
// array on `strats`) so that editing one cell is a single-column UPDATE: two
// people editing different cells of the same strat never erase each other.
export const stratRows = pgTable('strat_rows', {
  id: serial('id').primaryKey(),
  stratId: integer('strat_id')
    .notNull()
    .references(() => strats.id, { onDelete: 'cascade' }),
  kind: text('kind', { enum: STRAT_ROW_KINDS }).notNull().default('player'),
  // A fixed-player row normally points at a planner player; `who` and
  // `color` are then read from that player. null = free text (spawn slots,
  // "A / B" rows, people who are not in the planner).
  playerId: integer('player_id').references(() => players.id, {
    onDelete: 'set null',
  }),
  who: text('who').notNull().default(''),
  position: text('position').notNull().default(''),
  job: text('job').notNull().default(''),
  color: text('color', { enum: STRAT_COLORS }).notNull().default('gray'),
  sortOrder: integer('sort_order').notNull().default(1),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Pictures are stored inline (base64) and served by
// src/app/stratbook/pictures/[id]/route.ts; the client downsizes them first.
export const stratPictures = pgTable('strat_pictures', {
  id: serial('id').primaryKey(),
  stratId: integer('strat_id')
    .notNull()
    .references(() => strats.id, { onDelete: 'cascade' }),
  title: text('title').notNull().default(''),
  mimeType: text('mime_type').notNull(),
  data: text('data').notNull(), // base64, without the data: prefix
  sortOrder: integer('sort_order').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export type StratMap = typeof stratMaps.$inferSelect;
export type Strat = typeof strats.$inferSelect;
export type StratRow = typeof stratRows.$inferSelect;
export type StratPicture = typeof stratPictures.$inferSelect;
