import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { fixtureProtocol } from '../../../testing/protocolFixture.ts';
import { describePlace } from '../textPlaces.ts';

const english = createAppIntl({ locale: 'en' });

describe('describePlace', () => {
  // The message about a refused save and the heading of the rows name the
  // ego's group with the same word, so the researcher can find the
  // rows that the message is about.
  it('names the ego the same way in the heading and in a refused save', () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the ego's place reads only the codebook
    const protocol = { codebook: { ego: {} } } as unknown as CurrentProtocol;
    const place = describePlace(english, protocol, { kind: 'ego' });

    expect(place.heading.place).toBe('Codebook');
    expect(place.heading.name?.text).toBe('Ego');
    expect(place.kind).toBe('Ego');
    expect(place.name).toBeNull();
  });

  it('says that a stage is one, without a number', () => {
    const protocol = fixtureProtocol();
    const place = describePlace(english, protocol, {
      kind: 'stage',
      stageId: protocol.stages[0]?.id ?? '',
    });

    expect(place.heading.place).toBe('Stage');
    expect(place.kind).toBe('Stage');
  });
});
