/**
 * Links free-text stratbook rows to planner players.
 *
 *   npx tsx scripts/link-stratbook-players.ts Nick=PlannerName [Nick2=Name2 …]
 *
 * Every fixed-player row whose "who" is exactly `Nick` (case ignored) is
 * linked to the planner player called `PlannerName`; the row then shows that
 * player's name. A player whose colour is still gray takes the colour their
 * rows had. Rows that name two people ("A / B") are left as free text.
 * Safe to run again: rows that are already linked are skipped.
 *
 * Writes to the database in .env.local.
 */
import { config } from 'dotenv';
import { and, eq, isNull, sql } from 'drizzle-orm';

config({ path: '.env.local' });

async function main() {
  const pairs = process.argv.slice(2).map(arg => arg.split('='));
  if (pairs.length === 0 || pairs.some(pair => pair.length !== 2)) {
    console.error('Usage: link-stratbook-players.ts Nick=PlannerName …');
    process.exit(1);
  }

  const { db, players, stratRows } = await import('../src/lib/db');
  const { findPlayerByName } = await import('../src/lib/stratbook');
  const all = await db.select().from(players);

  for (const [nick, name] of pairs) {
    const player = findPlayerByName(all, name);
    if (!player) {
      console.error(`No planner player called "${name}", skipped ${nick}`);
      continue;
    }
    const matches = and(
      eq(stratRows.kind, 'player'),
      isNull(stratRows.playerId),
      sql`lower(trim(${stratRows.who})) = ${nick.trim().toLowerCase()}`
    );
    const found = await db
      .select({ color: stratRows.color })
      .from(stratRows)
      .where(matches);
    if (player.color === 'gray') {
      const color = found.find(row => row.color !== 'gray')?.color;
      if (color) {
        await db
          .update(players)
          .set({ color })
          .where(eq(players.id, player.id));
      }
    }
    await db
      .update(stratRows)
      .set({ playerId: player.id, who: player.name })
      .where(matches);
    console.log(`${nick} → ${player.name}: ${found.length} rows linked`);
  }
}

void main();
