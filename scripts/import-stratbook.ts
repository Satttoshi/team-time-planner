/**
 * One-off import of the old Google-Sheets stratbook (CSV exports) into the
 * database named in .env.local.
 *
 *   npx tsx scripts/import-stratbook.ts [dir=.dump] [--replace] [--list]
 *
 * A map that already has strats is skipped unless --replace is given, which
 * deletes that map's strats first. --list only prints what is in the database.
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';
import { asc, eq } from 'drizzle-orm';
import { slugify, uniqueSlug } from '../src/lib/stratbook';
import { mapNameFromFile, parseStratSheet } from '../src/lib/stratbookImport';

config({ path: '.env.local', quiet: true });

async function main() {
  const args = process.argv.slice(2);
  const replace = args.includes('--replace');
  const list = args.includes('--list');
  const dir = args.find(arg => !arg.startsWith('--')) ?? '.dump';

  // imported after dotenv ran: the module throws without DATABASE_URL
  const { db, stratMaps, strats, stratRows } = await import('../src/lib/db');

  if (list) {
    const maps = await db
      .select()
      .from(stratMaps)
      .orderBy(asc(stratMaps.sortOrder));
    for (const map of maps) {
      const mapStrats = await db
        .select()
        .from(strats)
        .where(eq(strats.mapId, map.id))
        .orderBy(asc(strats.side), asc(strats.sortOrder));
      console.log(`${map.name} (/${map.slug}): ${mapStrats.length} strats`);
      for (const strat of mapStrats) {
        const rows = await db
          .select()
          .from(stratRows)
          .where(eq(stratRows.stratId, strat.id))
          .orderBy(asc(stratRows.sortOrder));
        console.log(
          `  ${strat.side.padEnd(2)} ${strat.name} — ${rows.length} rows` +
            (strat.note ? ', note' : '')
        );
        if (args.includes('--rows')) {
          for (const row of rows) {
            console.log(
              `       [${row.kind}/${row.color}] ${row.who} | ${row.position} | ${row.job}`
            );
          }
          if (strat.note) console.log(`       note: ${strat.note}`);
        }
      }
    }
    return;
  }

  const files = readdirSync(dir)
    .filter(file => file.toLowerCase().endsWith('.csv'))
    .sort((a, b) => mapNameFromFile(a).localeCompare(mapNameFromFile(b), 'en'));
  if (files.length === 0) {
    console.log(`No CSV files in ${dir}`);
    return;
  }

  for (const file of files) {
    const name = mapNameFromFile(file);
    const imported = parseStratSheet(
      name,
      readFileSync(path.join(dir, file), 'utf8')
    );

    const maps = await db.select().from(stratMaps);
    let map = maps.find(item => item.slug === slugify(name));
    if (!map) {
      [map] = await db
        .insert(stratMaps)
        .values({
          name,
          slug: uniqueSlug(
            name,
            maps.map(item => item.slug)
          ),
          sortOrder: Math.max(0, ...maps.map(item => item.sortOrder)) + 1,
        })
        .returning();
    }

    const existing = await db
      .select({ id: strats.id })
      .from(strats)
      .where(eq(strats.mapId, map.id));
    if (existing.length > 0) {
      if (!replace) {
        console.log(
          `${name}: skipped, already has ${existing.length} strats (use --replace)`
        );
        continue;
      }
      await db.delete(strats).where(eq(strats.mapId, map.id));
    }

    let rowCount = 0;
    for (const [index, strat] of imported.entries()) {
      const [created] = await db
        .insert(strats)
        .values({
          mapId: map.id,
          side: strat.side,
          name: strat.name,
          note: strat.note,
          sortOrder: index + 1,
        })
        .returning({ id: strats.id });
      if (strat.rows.length > 0) {
        await db.insert(stratRows).values(
          strat.rows.map((row, rowIndex) => ({
            ...row,
            stratId: created.id,
            sortOrder: rowIndex + 1,
          }))
        );
        rowCount += strat.rows.length;
      }
    }

    const t = imported.filter(strat => strat.side === 'T').length;
    console.log(
      `${name}: ${imported.length} strats (${t} T, ${imported.length - t} CT), ${rowCount} rows`
    );
  }
}

main().catch(error => {
  console.error(
    'Import failed:',
    error instanceof Error ? error.message : error
  );
  process.exitCode = 1;
});
