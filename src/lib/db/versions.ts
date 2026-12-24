import { inArray, sql, type SQL } from 'drizzle-orm';
import {
  availability,
  db,
  players,
  stratMaps,
  stratPictures,
  stratRows,
  strats,
} from '@/lib/db';

/**
 * The answer to a poll: the data and its version, or null when nothing has
 * changed since the version the client already has.
 */
export type Poll<T> = { version: string; data: T } | null;

/**
 * Reads the data only if its version differs from `knownVersion`. The version
 * is read first on purpose: a change that lands between the two reads then
 * makes the next poll load again, instead of being missed.
 */
export async function readIfChanged<T>(
  knownVersion: string | null,
  readVersion: () => Promise<string>,
  readData: () => Promise<T>
): Promise<Poll<T>> {
  const version = await readVersion();
  if (version === knownVersion) return null;
  return { version, data: await readData() };
}

/**
 * One md5 over the given text aggregates. Postgres does the hashing, so a poll
 * without news transfers 32 characters instead of whole tables. It is computed
 * from the rows themselves, so no write (scripts and Drizzle Studio included)
 * has to remember to announce itself.
 */
async function fingerprint(parts: SQL[]): Promise<string> {
  const texts = parts.map(part => sql`coalesce((${part}), '')`);
  const { rows } = await db.execute<{ version: string }>(
    sql`select md5(concat_ws('#', ${sql.join(texts, sql`, `)})) as version`
  );
  return rows[0].version;
}

const allPlayers = sql`select string_agg(${players}::text, '|' order by ${players.id}) from ${players}`;

/** Version of what the planner shows for `dates`. */
export function getAvailabilityVersion(dates: string[]): Promise<string> {
  return fingerprint([
    allPlayers,
    sql`select string_agg(${availability}::text, '|' order by ${availability.id}) from ${availability} where ${inArray(availability.date, dates)}`,
  ]);
}

/** Version of the whole stratbook. */
export function getStratbookVersion(): Promise<string> {
  return fingerprint([
    allPlayers,
    sql`select string_agg(${stratMaps}::text, '|' order by ${stratMaps.id}) from ${stratMaps}`,
    sql`select string_agg(${strats}::text, '|' order by ${strats.id}) from ${strats}`,
    sql`select string_agg(${stratRows}::text, '|' order by ${stratRows.id}) from ${stratRows}`,
    // never the picture data: it is large, and it never changes once stored
    sql`select string_agg(concat_ws(',', ${stratPictures.id}, ${stratPictures.stratId}, ${stratPictures.sortOrder}, ${stratPictures.title}), '|' order by ${stratPictures.id}) from ${stratPictures}`,
  ]);
}
