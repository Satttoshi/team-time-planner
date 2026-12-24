'use server';

import { asc, eq, max } from 'drizzle-orm';
import {
  db,
  players,
  stratMaps,
  strats,
  stratRows,
  stratPictures,
  type StratMap,
  type StratColor,
  type StratRow,
  type StratRowKind,
  type StratSide,
} from './db';
import { getStratbookVersion, readIfChanged, type Poll } from './db/versions';
import {
  MAX_PICTURE_BASE64_LENGTH,
  MAX_PICTURES_PER_STRAT,
  MAX_ROWS_PER_STRAT,
  isPictureMimeType,
  isStratColor,
  isStratField,
  isStratRowField,
  isStratRowKind,
  isStratSide,
  resolveRows,
  uniqueSlug,
  type NewStratRow,
  type Stratbook,
  type StratPictureMeta,
  type StratWithRows,
} from './stratbook';

const MAX_TEXT_LENGTH = 2000;
const MAX_NAME_LENGTH = 60;

function cleanName(value: string, what: string): string {
  const name = value.trim().slice(0, MAX_NAME_LENGTH);
  if (!name) {
    throw new Error(`${what} name is required`);
  }
  return name;
}

/** Runs a mutation and turns unexpected failures into one stable message. */
async function guarded<T>(message: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.error(`${message}:`, error);
    throw new Error(message, { cause: error });
  }
}

// ---------- read ----------

export async function getStratbook(): Promise<Stratbook> {
  return guarded('Failed to load the stratbook', async () => {
    const [maps, stratList, rowList, pictureList, playerList] =
      await Promise.all([
        db
          .select()
          .from(stratMaps)
          .orderBy(asc(stratMaps.sortOrder), asc(stratMaps.id)),
        db.select().from(strats).orderBy(asc(strats.sortOrder), asc(strats.id)),
        db
          .select()
          .from(stratRows)
          .orderBy(asc(stratRows.sortOrder), asc(stratRows.id)),
        // never the picture data: that is served by the pictures route
        db
          .select({
            id: stratPictures.id,
            stratId: stratPictures.stratId,
            title: stratPictures.title,
          })
          .from(stratPictures)
          .orderBy(asc(stratPictures.sortOrder), asc(stratPictures.id)),
        db
          .select()
          .from(players)
          .orderBy(asc(players.sortOrder), asc(players.id)),
      ]);

    const rowsByStrat = new Map<number, StratRow[]>();
    // linked rows show the planner player's current name and colour
    for (const row of resolveRows(rowList, playerList)) {
      const list = rowsByStrat.get(row.stratId) ?? [];
      list.push(row);
      rowsByStrat.set(row.stratId, list);
    }
    const picturesByStrat = new Map<number, StratPictureMeta[]>();
    for (const picture of pictureList) {
      const list = picturesByStrat.get(picture.stratId) ?? [];
      list.push({ id: picture.id, title: picture.title });
      picturesByStrat.set(picture.stratId, list);
    }

    return {
      players: playerList,
      maps,
      strats: stratList.map(strat => ({
        ...strat,
        rows: rowsByStrat.get(strat.id) ?? [],
        pictures: picturesByStrat.get(strat.id) ?? [],
      })),
    };
  });
}

/** The stratbook's poll: the book, or null when it is still `knownVersion`. */
export async function pollStratbook(
  knownVersion: string | null
): Promise<Poll<Stratbook>> {
  return guarded('Failed to load the stratbook', () =>
    readIfChanged(knownVersion, getStratbookVersion, getStratbook)
  );
}

// ---------- maps ----------

export async function createStratMap(name: string): Promise<StratMap> {
  const cleaned = cleanName(name, 'Map');
  return guarded('Failed to create the map', async () => {
    const existing = await db
      .select({ slug: stratMaps.slug, sortOrder: stratMaps.sortOrder })
      .from(stratMaps);
    const [map] = await db
      .insert(stratMaps)
      .values({
        name: cleaned,
        slug: uniqueSlug(
          cleaned,
          existing.map(item => item.slug)
        ),
        sortOrder: Math.max(0, ...existing.map(item => item.sortOrder)) + 1,
      })
      .returning();
    return map;
  });
}

/** Renaming also moves the map to the slug of its new name. */
export async function renameStratMap(
  mapId: number,
  name: string
): Promise<StratMap> {
  const cleaned = cleanName(name, 'Map');
  return guarded('Failed to rename the map', async () => {
    const existing = await db
      .select({ id: stratMaps.id, slug: stratMaps.slug })
      .from(stratMaps);
    const [map] = await db
      .update(stratMaps)
      .set({
        name: cleaned,
        slug: uniqueSlug(
          cleaned,
          existing.filter(item => item.id !== mapId).map(item => item.slug)
        ),
      })
      .where(eq(stratMaps.id, mapId))
      .returning();
    if (!map) {
      throw new Error('Map not found');
    }
    return map;
  });
}

/** Deletes the map with all its strats, rows and pictures (cascade). */
export async function deleteStratMap(mapId: number): Promise<void> {
  await guarded('Failed to delete the map', async () => {
    await db.delete(stratMaps).where(eq(stratMaps.id, mapId));
  });
}

export async function reorderStratMaps(mapIds: number[]): Promise<void> {
  await guarded('Failed to reorder the maps', async () => {
    // Neon's HTTP driver has no transactions; one small UPDATE per map
    await Promise.all(
      mapIds.map((id, index) =>
        db
          .update(stratMaps)
          .set({ sortOrder: index + 1 })
          .where(eq(stratMaps.id, id))
      )
    );
  });
}

// ---------- strats ----------

function cleanRow(row: NewStratRow): NewStratRow {
  return {
    kind: isStratRowKind(row.kind) ? row.kind : 'player',
    playerId: Number.isInteger(row.playerId) ? row.playerId : null,
    who: String(row.who).slice(0, MAX_TEXT_LENGTH),
    position: String(row.position).slice(0, MAX_TEXT_LENGTH),
    job: String(row.job).slice(0, MAX_TEXT_LENGTH),
    color: isStratColor(row.color) ? row.color : 'gray',
  };
}

export async function createStrat(
  mapId: number,
  side: StratSide,
  name: string,
  rows: NewStratRow[] = []
): Promise<StratWithRows> {
  if (!isStratSide(side)) {
    throw new Error('Unknown side');
  }
  const cleaned = cleanName(name, 'Strat');
  return guarded('Failed to create the strat', async () => {
    const [last] = await db
      .select({ value: max(strats.sortOrder) })
      .from(strats)
      .where(eq(strats.mapId, mapId));
    const [strat] = await db
      .insert(strats)
      .values({
        mapId,
        side,
        name: cleaned,
        sortOrder: (last?.value ?? 0) + 1,
      })
      .returning();

    const newRows = rows.slice(0, MAX_ROWS_PER_STRAT).map(cleanRow);
    const inserted =
      newRows.length > 0
        ? await db
            .insert(stratRows)
            .values(
              newRows.map((row, index) => ({
                ...row,
                stratId: strat.id,
                sortOrder: index + 1,
              }))
            )
            .returning()
        : [];

    return {
      ...strat,
      rows: [...inserted].sort((a, b) => a.sortOrder - b.sortOrder),
      pictures: [],
    };
  });
}

/**
 * Changes exactly one column of a strat, so two people editing the name and
 * the note at the same time both keep their change.
 */
export async function updateStratField(
  stratId: number,
  field: string,
  value: string
): Promise<void> {
  if (!isStratField(field)) {
    throw new Error('Unknown strat field');
  }
  if (typeof value !== 'string') {
    throw new Error('Invalid value');
  }
  await guarded('Failed to save the strat', async () => {
    const updatedAt = new Date();
    if (field === 'side') {
      if (!isStratSide(value)) {
        throw new Error('Unknown side');
      }
      await db
        .update(strats)
        .set({ side: value, updatedAt })
        .where(eq(strats.id, stratId));
    } else if (field === 'name') {
      await db
        .update(strats)
        .set({ name: value.slice(0, MAX_NAME_LENGTH), updatedAt })
        .where(eq(strats.id, stratId));
    } else {
      await db
        .update(strats)
        .set({ note: value.slice(0, MAX_TEXT_LENGTH), updatedAt })
        .where(eq(strats.id, stratId));
    }
  });
}

/**
 * Parks a strat (inactive) or puts it back in play. One column per write,
 * like `updateStratField`.
 */
export async function setStratActive(
  stratId: number,
  isActive: boolean
): Promise<void> {
  if (typeof isActive !== 'boolean') {
    throw new Error('Invalid value');
  }
  await guarded('Failed to save the strat', async () => {
    await db
      .update(strats)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(strats.id, stratId));
  });
}

export async function deleteStrat(stratId: number): Promise<void> {
  await guarded('Failed to delete the strat', async () => {
    await db.delete(strats).where(eq(strats.id, stratId));
  });
}

export async function reorderStrats(stratIds: number[]): Promise<void> {
  await guarded('Failed to reorder the strats', async () => {
    await Promise.all(
      stratIds.map((id, index) =>
        db
          .update(strats)
          .set({ sortOrder: index + 1 })
          .where(eq(strats.id, id))
      )
    );
  });
}

// ---------- rows ----------

export async function addStratRow(
  stratId: number,
  kind: StratRowKind
): Promise<StratRow> {
  if (!isStratRowKind(kind)) {
    throw new Error('Unknown row kind');
  }
  return guarded('Failed to add the row', async () => {
    const existing = await db
      .select({ sortOrder: stratRows.sortOrder })
      .from(stratRows)
      .where(eq(stratRows.stratId, stratId));
    if (existing.length >= MAX_ROWS_PER_STRAT) {
      throw new Error(`A strat has at most ${MAX_ROWS_PER_STRAT} rows`);
    }
    const [row] = await db
      .insert(stratRows)
      .values({
        stratId,
        kind,
        sortOrder: Math.max(0, ...existing.map(item => item.sortOrder)) + 1,
      })
      .returning();
    return row;
  });
}

/**
 * Changes exactly one cell (one column of one row). This is the stratbook's
 * counterpart of the planner's `jsonb_set`: concurrent edits to different
 * cells of the same strat never overwrite each other.
 */
export async function updateStratRowField(
  rowId: number,
  field: string,
  value: string
): Promise<void> {
  if (!isStratRowField(field)) {
    throw new Error('Unknown row field');
  }
  if (typeof value !== 'string') {
    throw new Error('Invalid value');
  }
  await guarded('Failed to save the row', async () => {
    const updatedAt = new Date();
    const where = eq(stratRows.id, rowId);
    if (field === 'kind') {
      if (!isStratRowKind(value)) {
        throw new Error('Unknown row kind');
      }
      await db.update(stratRows).set({ kind: value, updatedAt }).where(where);
    } else if (field === 'color') {
      if (!isStratColor(value)) {
        throw new Error('Unknown colour');
      }
      await db.update(stratRows).set({ color: value, updatedAt }).where(where);
    } else {
      const text = value.slice(0, MAX_TEXT_LENGTH);
      const patch =
        field === 'who'
          ? { who: text }
          : field === 'position'
            ? { position: text }
            : { job: text };
      await db
        .update(stratRows)
        .set({ ...patch, updatedAt })
        .where(where);
    }
  });
}

export async function deleteStratRow(rowId: number): Promise<void> {
  await guarded('Failed to delete the row', async () => {
    await db.delete(stratRows).where(eq(stratRows.id, rowId));
  });
}

export async function reorderStratRows(rowIds: number[]): Promise<void> {
  await guarded('Failed to reorder the rows', async () => {
    await Promise.all(
      rowIds.map((id, index) =>
        db
          .update(stratRows)
          .set({ sortOrder: index + 1 })
          .where(eq(stratRows.id, id))
      )
    );
  });
}

// ---------- players ----------

/**
 * Links a row to a planner player (it then shows that player's name and
 * colour) or, with null, turns it back into a free-text row. One column per
 * write, like `updateStratRowField`.
 */
export async function linkStratRow(
  rowId: number,
  playerId: number | null
): Promise<void> {
  if (playerId !== null && !Number.isInteger(playerId)) {
    throw new Error('Unknown player');
  }
  await guarded('Failed to save the change', async () => {
    await db
      .update(stratRows)
      .set({ playerId, updatedAt: new Date() })
      .where(eq(stratRows.id, rowId));
  });
}

/**
 * A planner player's marker colour. Every row linked to the player shows it,
 * so this recolours them in all strats at once.
 */
export async function setPlayerColor(
  playerId: number,
  color: StratColor
): Promise<void> {
  if (!isStratColor(color)) {
    throw new Error('Unknown colour');
  }
  await guarded('Failed to save the colour', async () => {
    await db.update(players).set({ color }).where(eq(players.id, playerId));
  });
}

// ---------- pictures ----------

/** `dataUrl` is a `data:image/…;base64,…` URL, already downsized by the client. */
export async function addStratPicture(
  stratId: number,
  title: string,
  dataUrl: string
): Promise<StratPictureMeta> {
  const match = /^data:([a-z/]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  const mimeType = match?.[1];
  const data = match?.[2];
  if (!data || !isPictureMimeType(mimeType)) {
    throw new Error('Unsupported picture format');
  }
  if (data.length > MAX_PICTURE_BASE64_LENGTH) {
    throw new Error('Picture is too large');
  }
  return guarded('Failed to add the picture', async () => {
    const existing = await db
      .select({ sortOrder: stratPictures.sortOrder })
      .from(stratPictures)
      .where(eq(stratPictures.stratId, stratId));
    if (existing.length >= MAX_PICTURES_PER_STRAT) {
      throw new Error(`A strat has at most ${MAX_PICTURES_PER_STRAT} pictures`);
    }
    const [picture] = await db
      .insert(stratPictures)
      .values({
        stratId,
        title: title.trim().slice(0, MAX_NAME_LENGTH),
        mimeType,
        data,
        sortOrder: Math.max(0, ...existing.map(item => item.sortOrder)) + 1,
      })
      .returning({ id: stratPictures.id, title: stratPictures.title });
    return picture;
  });
}

export async function renameStratPicture(
  pictureId: number,
  title: string
): Promise<void> {
  await guarded('Failed to rename the picture', async () => {
    await db
      .update(stratPictures)
      .set({ title: title.trim().slice(0, MAX_NAME_LENGTH) })
      .where(eq(stratPictures.id, pictureId));
  });
}

export async function deleteStratPicture(pictureId: number): Promise<void> {
  await guarded('Failed to delete the picture', async () => {
    await db.delete(stratPictures).where(eq(stratPictures.id, pictureId));
  });
}
