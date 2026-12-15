// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { chain, type ChainCall } from '@/test-utils/mockDb';

const db = vi.hoisted(() => ({
  select: vi.fn(),
  insert: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

vi.mock('@/lib/db', async () => {
  const schema =
    await vi.importActual<typeof import('@/lib/db/schema')>('@/lib/db/schema');
  return { ...schema, db };
});

import { GET } from './route';

const get = (id: string) =>
  GET(new Request(`http://localhost:3000/stratbook/pictures/${id}`), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  db.select.mockImplementation(() => chain([]));
});

describe('GET /stratbook/pictures/[id]', () => {
  it.each(['abc', '0', '-3', '1.5', ''])(
    'answers 404 for the invalid id "%s" without querying',
    async id => {
      const response = await get(id);

      expect(response.status).toBe(404);
      expect(db.select).not.toHaveBeenCalled();
    }
  );

  it('answers 404 when no picture has this id', async () => {
    const response = await get('12');

    expect(response.status).toBe(404);
    expect(db.select).toHaveBeenCalledTimes(1);
  });

  it('serves the stored bytes with their type and a long-lived private cache', async () => {
    const bytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const calls: ChainCall[] = [];
    db.select.mockReturnValueOnce(
      chain([{ mimeType: 'image/jpeg', data: bytes.toString('base64') }], calls)
    );

    const response = await get('12');

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('image/jpeg');
    expect(response.headers.get('Cache-Control')).toBe(
      'private, max-age=31536000, immutable'
    );
    expect(Buffer.from(await response.arrayBuffer())).toEqual(bytes);
    expect(calls.map(call => call.method)).toEqual(['from', 'where']);
  });
});
