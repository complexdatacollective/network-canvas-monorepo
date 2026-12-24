import { describe, expect, it, vi } from 'vitest';

import { createEntityTypeId } from '@codaco/protocol-validation';

vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }));
vi.mock('~/lib/cache', () => ({ safeCacheTag: vi.fn() }));

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock('~/lib/db', () => ({ prisma: { protocol: { findMany } } }));

import { getInterviewFilterOptions } from '../interviews';

describe('getInterviewFilterOptions', () => {
  // The options only narrow the interviews list. A codebook that does not
  // parse offers no types of its own rather than failing the whole dashboard,
  // and never offers types read out of data that did not parse.
  it('offers the types of every codebook it can read, and none from one it cannot', async () => {
    const friend = createEntityTypeId();
    findMany.mockResolvedValue([
      {
        id: 'readable',
        name: 'Readable',
        importedAt: new Date(0),
        codebook: {
          edge: { [friend]: { name: 'Friend' } },
        },
      },
      {
        id: 'damaged',
        name: 'Damaged',
        importedAt: new Date(0),
        codebook: { edge: { [createEntityTypeId()]: 'not an entity type' } },
      },
      {
        id: 'missing',
        name: 'Missing',
        codebook: null,
        importedAt: new Date(0),
      },
    ]);

    const options = await getInterviewFilterOptions();

    expect(options.protocols).toEqual([
      { value: 'damaged', label: 'Damaged' },
      { value: 'missing', label: 'Missing' },
      { value: 'readable', label: 'Readable' },
    ]);
    expect(options.edgeTypes).toEqual([{ value: friend, label: 'Friend' }]);
    expect(options.nodeTypes).toEqual([]);
  });
});
