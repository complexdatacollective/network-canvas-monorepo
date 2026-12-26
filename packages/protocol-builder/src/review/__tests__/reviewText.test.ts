import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';

import { formatLocation, formatLocationLink } from '../reviewText.tsx';

const english = createAppIntl({ locale: 'en' });

const STAGE = {
  kind: 'stage',
  stageId: 'friends',
  position: 4,
  label: 'Close friends',
  place: { page: 'stage', stageId: 'friends' },
} as const;

describe('the place of a problem', () => {
  it.each([
    [true, 'Stage 4 · Close friends', 'Open stage 4'],
    [false, 'Stage · Close friends', 'Open stage'],
  ])(
    'names a stage as the app does, with numbers: %s',
    (numbersStages, location, link) => {
      expect(formatLocation(english, STAGE, { numbersStages })).toBe(location);
      expect(
        formatLocationLink(english, STAGE, { numbersStages }),
      ).toMatchObject({ label: link });
    },
  );

  it.each([
    ['ego', 'Codebook · Ego'],
    ['interview', 'Codebook · Interview'],
    // A type that is no longer in the codebook.
    ['node', 'Codebook'],
  ] as const)(
    'names the part of the codebook that a problem is in: %s',
    (entity, expected) => {
      expect(
        formatLocation(
          english,
          {
            kind: 'codebook',
            entity,
            typeId: null,
            typeName: null,
            place: { page: 'codebook' },
          },
          { numbersStages: true },
        ),
      ).toBe(expected);
    },
  );
});
