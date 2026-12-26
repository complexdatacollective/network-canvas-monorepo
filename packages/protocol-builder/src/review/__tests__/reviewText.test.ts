import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';

import { formatLocation, formatLocationLink } from '../reviewText.tsx';

const english = createAppIntl({ locale: 'en' });

const STAGE = {
  kind: 'stage',
  stageId: 'friends',
  label: 'Close friends',
  place: { page: 'stage', stageId: 'friends' },
} as const;

describe('the place of a problem', () => {
  it('names a stage by its name', () => {
    expect(formatLocation(english, STAGE)).toBe('Stage · Close friends');
    expect(formatLocationLink(english, STAGE)).toMatchObject({
      label: 'Open stage',
    });
  });

  it.each([
    ['ego', 'Codebook · Ego'],
    ['interview', 'Codebook · Interview'],
    // A type that is no longer in the codebook.
    ['node', 'Codebook'],
  ] as const)(
    'names the part of the codebook that a problem is in: %s',
    (entity, expected) => {
      expect(
        formatLocation(english, {
          kind: 'codebook',
          entity,
          typeId: null,
          typeName: null,
          place: { page: 'codebook' },
        }),
      ).toBe(expected);
    },
  );
});
