import { expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';

import { formatLocation } from '../reviewText';

const intl = createAppIntl({ locale: 'en', messages: {} });

it.each([
  ['ego', 'Codebook · Ego'],
  ['interview', 'Codebook · Interview'],
  // A type that is no longer in the codebook.
  ['node', 'Codebook'],
] as const)(
  'names the part of the codebook that a problem is in: %s',
  (entity, expected) => {
    expect(
      formatLocation(intl, {
        kind: 'codebook',
        entity,
        typeId: null,
        typeName: null,
        href: '/protocol/codebook',
      }),
    ).toBe(expected);
  },
);
