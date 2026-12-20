import { describe, expect, it } from 'vitest';

import {
  createAppIntl,
  FIRST_STRONG_ISOLATE as FSI,
  POP_DIRECTIONAL_ISOLATE as PDI,
} from '@codaco/app-i18n/messages';
import type { Codebook } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { enIntl } from '../../testing/i18n.ts';
import { testId, testTypeId, testVariableId } from '../../testing/testId.ts';
import { conditionSentence } from '../conditionText.ts';

const PERSON = testTypeId('person');
const FREQUENCY = testVariableId('frequency');
const DAILY = 'daily';

const isolated = (words: string) => `${FSI}${words}${PDI}`;

/** A codebook whose names and labels are written in `words`' language. */
const codebookIn = (words: {
  type: string;
  attribute: string;
  option: string;
}): Readonly<Codebook> => ({
  node: {
    [PERSON]: nodeTypeFixture({
      name: words.type,
      color: 'node-color-seq-2',
      shape: { default: 'square' },
      variables: {
        [FREQUENCY]: {
          name: words.attribute,
          type: 'categorical',
          options: [
            {
              id: testId('option/frequency/daily'),
              label: { ar: words.option },
              value: DAILY,
            },
          ],
        },
      },
    }),
  },
});

const condition = {
  join: 'AND',
  rules: [
    {
      id: testId('rule/frequency'),
      type: 'node' as const,
      options: {
        type: PERSON,
        attribute: FREQUENCY,
        operator: 'INCLUDES',
        value: [DAILY],
      },
    },
    {
      id: testId('rule/person'),
      type: 'node' as const,
      options: { type: PERSON, operator: 'EXISTS' },
    },
  ],
};

describe('conditionSentence', () => {
  // An Arabic label that ends in a full stop: outside an isolate, an
  // English sentence draws the full stop after the Arabic words, at their
  // start rather than their end.
  const arabic = {
    type: 'شخص',
    attribute: 'التكرار',
    option: 'شخصيا، كل يوم.',
  };

  it('isolates the protocol’s Arabic names and labels in an English sentence', () => {
    const sentence = conditionSentence(condition, {
      codebook: codebookIn(arabic),
      intl: enIntl,
    });

    expect(sentence).toBe(
      `${isolated(arabic.type)} where ${isolated(arabic.attribute)} includes ${isolated(arabic.option)} and ${isolated(arabic.type)} exists`,
    );
  });

  it('isolates the protocol’s English names and labels in an Arabic sentence', () => {
    const english = {
      type: 'Person',
      attribute: 'Frequency',
      option: 'In person, every day.',
    };
    // Arabic without its catalog: the English words of the interface, in a
    // right-to-left sentence, which is where every value has to be isolated.
    const arabicIntl = createAppIntl({ locale: 'ar' });

    const sentence = conditionSentence(condition, {
      codebook: codebookIn(english),
      intl: arabicIntl,
    });

    expect(sentence).toContain(`${isolated(english.attribute)} includes`);
    expect(sentence).toContain(`includes ${isolated(english.option)}`);
    expect(sentence).toContain(`${isolated(english.type)} exists`);
  });

  it('isolates an Arabic edge type’s name that is the whole subject of its rule', () => {
    const FRIEND = testTypeId('friend');
    const sentence = conditionSentence(
      {
        join: 'AND',
        rules: [
          {
            id: testId('rule/friend'),
            type: 'edge',
            options: { type: FRIEND, operator: 'EXISTS' },
          },
        ],
      },
      {
        codebook: {
          edge: { [FRIEND]: { name: 'صديق', color: 'edge-color-seq-1' } },
        },
        intl: enIntl,
      },
    );

    expect(sentence).toBe(`${isolated('صديق')} exists`);
  });

  it('isolates each Arabic value that a function’s result is compared with', () => {
    const INITIALS = testId('function/initials');
    const sentence = conditionSentence(
      {
        join: 'AND',
        rules: [
          {
            id: testId('rule/initials'),
            type: 'function',
            options: {
              function: INITIALS,
              operator: 'EXACTLY',
              value: arabic.option,
            },
          },
        ],
      },
      {
        codebook: {},
        intl: enIntl,
        functions: {
          label: (id) => (id === INITIALS ? 'Initials' : undefined),
          resultType: (id) => (id === INITIALS ? 'text' : undefined),
        },
      },
    );

    expect(sentence).toBe(`Initials is exactly ${isolated(arabic.option)}`);
  });

  it('leaves English names in an English sentence as they are', () => {
    const sentence = conditionSentence(condition, {
      codebook: codebookIn({
        type: 'Person',
        attribute: 'Frequency',
        option: 'Daily',
      }),
      intl: enIntl,
    });

    expect(sentence).toBe(
      'Person where Frequency includes Daily and Person exists',
    );
  });
});
