import { describe, expect, it } from 'vitest';

import { distinctReadings } from '../distinct-readings.ts';

describe('distinctReadings', () => {
  it('keeps the first of the items that read the same, in the order given', () => {
    expect(
      distinctReadings(
        ['happy', 'sad', 'calm', 'well', 'well'],
        (word) => word,
      ),
    ).toEqual(['happy', 'sad', 'calm', 'well']);
    expect(
      distinctReadings(
        [
          { key: 'a', words: 'friend' },
          { key: 'b', words: 'partner' },
          { key: 'c', words: 'friend' },
        ],
        ({ words }) => words,
      ).map(({ key }) => key),
    ).toEqual(['a', 'b']);
  });

  it('leaves out an item that reads as nothing', () => {
    expect(distinctReadings(['', 'their', '', 'her'], (word) => word)).toEqual([
      'their',
      'her',
    ]);
  });
});
