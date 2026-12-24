// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { type SQL } from 'drizzle-orm';
import { PgDialect } from 'drizzle-orm/pg-core';

const db = vi.hoisted(() => ({ execute: vi.fn<(query: SQL) => unknown>() }));

vi.mock('@/lib/db', async () => {
  const schema =
    await vi.importActual<typeof import('@/lib/db/schema')>('@/lib/db/schema');
  return { ...schema, db };
});

import {
  getAvailabilityVersion,
  getStratbookVersion,
  readIfChanged,
} from './versions';

/** The statement as it is sent to Postgres. */
const sent = () => new PgDialect().sqlToQuery(db.execute.mock.calls[0][0]);

beforeEach(() => {
  vi.clearAllMocks();
  db.execute.mockResolvedValue({ rows: [{ version: 'abc' }] });
});

describe('readIfChanged', () => {
  it('answers null without reading the data when the version is known', async () => {
    const readData = vi.fn();

    await expect(
      readIfChanged('v1', async () => 'v1', readData)
    ).resolves.toBeNull();
    expect(readData).not.toHaveBeenCalled();
  });

  it.each([null, 'v0'])(
    'reads the data when the client has %s',
    async known => {
      await expect(
        readIfChanged(
          known,
          async () => 'v1',
          async () => 'data'
        )
      ).resolves.toEqual({ version: 'v1', data: 'data' });
    }
  );

  it('never pairs a new version with older data', async () => {
    let server = 'old';
    const result = await readIfChanged(
      null,
      async () => server,
      async () => {
        const data = server;
        server = 'new'; // a teammate saves while the data is being read
        return data;
      }
    );

    // the version must not be 'new', or the teammate's change would be missed
    expect(result).toEqual({ version: 'old', data: 'old' });
  });
});

describe('versions', () => {
  it('covers the players and the visible dates of the planner', async () => {
    await expect(
      getAvailabilityVersion(['2026-12-24', '2026-12-25'])
    ).resolves.toBe('abc');

    const { sql, params } = sent();
    expect(sql).toMatch(/^select md5\(/);
    expect(sql).toContain('from "players"');
    expect(sql).toContain('from "availability" where');
    expect(params).toEqual(['2026-12-24', '2026-12-25']);
  });

  it('covers every stratbook table but never touches the picture data', async () => {
    await expect(getStratbookVersion()).resolves.toBe('abc');

    const { sql } = sent();
    for (const table of [
      'players',
      'strat_maps',
      'strats',
      'strat_rows',
      'strat_pictures',
    ]) {
      expect(sql).toContain(`from "${table}"`);
    }
    expect(sql).not.toContain('"strat_pictures"::text');
    expect(sql).not.toContain('"data"');
  });
});
