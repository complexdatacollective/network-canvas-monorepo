import { describe, expect, it } from 'vitest';

import { withDirection } from '../edgeTypeDraft.ts';

describe('withDirection', () => {
  it('merges only complete rows when a type is made undirected', () => {
    const { draft, merged } = withDirection(
      {
        directed: true,
        endpointRules: [
          { sourceType: '', targetType: '' },
          { sourceType: 'person', targetType: 'place' },
          { sourceType: '', targetType: '' },
          { sourceType: '', targetType: 'person' },
          { sourceType: 'place', targetType: 'person' },
          { sourceType: 'person', targetType: '' },
        ],
      },
      false,
    );

    expect(merged).toBe(1);
    expect(draft).toEqual({
      endpointRules: [
        { sourceType: '', targetType: '' },
        { sourceType: 'person', targetType: 'place' },
        { sourceType: '', targetType: '' },
        { sourceType: '', targetType: 'person' },
        { sourceType: 'person', targetType: '' },
      ],
    });
  });
});
