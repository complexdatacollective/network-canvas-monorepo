import { describe, expect, it } from 'vitest';

import { createAppIntl } from '@codaco/app-i18n/messages';
import type { CurrentProtocol } from '@codaco/protocol-validation';

import { describePlace } from '../textPlaces.ts';

const english = createAppIntl({ locale: 'en' });

describe('describePlace', () => {
  // The message about a refused save and the heading of the rows name the
  // participant's group with the same word, so the researcher can find the
  // rows that the message is about.
  it('names the participant the same way in the heading and in a refused save', () => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the participant's place reads only the codebook
    const protocol = { codebook: { ego: {} } } as unknown as CurrentProtocol;
    const place = describePlace(english, protocol, { kind: 'ego' }, true);

    expect(place.heading.place).toBe('Codebook');
    expect(place.heading.name?.text).toBe('Participant');
    expect(place.kind).toBe('Participant');
    expect(place.name).toBeNull();
  });

  it.each([
    [true, 'Stage 2'],
    [false, 'Stage'],
  ])('names a stage with its number: %s', (stageNumbers, expected) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a stage's place reads only the stages
    const protocol = {
      stages: [
        { id: 'first', type: 'Information', label: 'Welcome' },
        { id: 'second', type: 'Information', label: 'Consent' },
      ],
    } as unknown as CurrentProtocol;
    const place = describePlace(
      english,
      protocol,
      { kind: 'stage', stageId: 'second' },
      stageNumbers,
    );

    expect(place.kind).toBe(expected);
    expect(place.heading.place).toBe(expected);
    expect(place.name?.text).toBe('Consent');
  });
});
