import { describe, expect, it } from 'vitest';

import { loadCatalog } from '@codaco/app-i18n/locales';
import {
  createAppIntl,
  FIRST_STRONG_ISOLATE as FSI,
  POP_DIRECTIONAL_ISOLATE as PDI,
  RIGHT_TO_LEFT_ISOLATE as RLI,
} from '@codaco/app-i18n/messages';
import {
  testId,
  testTypeId,
  testVariableId,
} from '@codaco/protocol-builder-core/testing/testId';
import type { Codebook } from '@codaco/protocol-validation';
import { nodeTypeFixture } from '@codaco/protocol-validation/testing';

import { protocolBuilderCatalogLoaders } from '../../locales/catalogs.ts';
import type { ConditionDraft } from '../../localization/conditionText.ts';
import { enIntl } from '../../testing/i18n.ts';
import { operatorLabel } from '../operators.ts';
import { describeRule } from '../ruleDescription.ts';
import {
  shortConditionSentence,
  shortRuleSentence,
} from '../shortRuleSentence.ts';
import { testCodebook } from './fixtures.ts';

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

describe('shortConditionSentence', () => {
  // An Arabic label that ends in a full stop: outside an isolate, an
  // English sentence draws the full stop after the Arabic words, at their
  // start rather than their end.
  const arabic = {
    type: 'شخص',
    attribute: 'التكرار',
    option: 'شخصيا، كل يوم.',
  };

  it('isolates the protocol’s Arabic names and labels in an English sentence', () => {
    const sentence = shortConditionSentence(enIntl, condition, {
      codebook: codebookIn(arabic),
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

    const sentence = shortConditionSentence(arabicIntl, condition, {
      codebook: codebookIn(english),
    });

    expect(sentence).toContain(`${isolated(english.attribute)} includes`);
    expect(sentence).toContain(`includes ${isolated(english.option)}`);
    expect(sentence).toContain(`${isolated(english.type)} exists`);
  });

  it('isolates an Arabic edge type’s name that is the whole subject of its rule', () => {
    const FRIEND = testTypeId('friend');
    const sentence = shortConditionSentence(
      enIntl,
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
      },
    );

    expect(sentence).toBe(`${isolated('صديق')} exists`);
  });

  it('isolates each Arabic value that a function’s result is compared with', () => {
    const INITIALS = testId('function/initials');
    const sentence = shortConditionSentence(
      enIntl,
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
        functions: {
          label: (id) => (id === INITIALS ? 'Initials' : undefined),
          kind: (id) => (id === INITIALS ? 'initials' : undefined),
        },
      },
    );

    expect(sentence).toBe(`Initials is ${isolated(arabic.option)}`);
  });

  // The words of `describeRule`, which a short sentence falls back on: the
  // short comparisons have no Arabic translation yet.
  it('can join a function rule, as the rule list writes it, from right to left in an Arabic sentence', async () => {
    const NUMBER_OF_EDGES = testId('function/numberOfEdges');
    const arabicIntl = createAppIntl({
      locale: 'ar',
      messages: await loadCatalog('ar', protocolBuilderCatalogLoaders),
    });
    const functions = {
      label: (id: string) =>
        id === NUMBER_OF_EDGES ? 'عدد الروابط' : undefined,
      kind: (id: string) =>
        id === NUMBER_OF_EDGES ? ('numberOfEdges' as const) : undefined,
    };
    const existsRule = {
      id: testId('rule/person'),
      type: 'node' as const,
      options: { type: PERSON, operator: 'EXISTS' },
    };
    const sentenceOf = (rules: ConditionDraft['rules']) =>
      arabicIntl.formatList(
        rules.map(
          (rule) =>
            describeRule({
              rule,
              codebook: codebookIn(arabic),
              intl: arabicIntl,
              functions,
            }).text,
        ),
        { type: 'conjunction' },
      );

    const sentence = sentenceOf([
      {
        id: testId('rule/numberOfEdges'),
        type: 'function',
        options: {
          function: NUMBER_OF_EDGES,
          operator: 'GREATER_THAN',
          value: 3,
        },
      },
      existsRule,
    ]);

    // Arabic words a function rule as its function and its comparison, with
    // nothing between them that has a direction of its own, and then the
    // number. A first-strong isolate around such a rule finds no direction
    // in it and shows it left to right, with the number first for someone
    // who reads from the right. Each part, and the whole rule, is isolated
    // right to left instead.
    const comparison = operatorLabel('GREATER_THAN', arabicIntl);
    const functionRule = `${isolated('عدد الروابط')} ${isolated(comparison)} ${RLI}3${PDI}`;
    expect(sentence).toBe(
      `${RLI}${functionRule}${PDI} و${sentenceOf([existsRule])}`,
    );
  });

  it('leaves English names in an English sentence as they are', () => {
    const sentence = shortConditionSentence(enIntl, condition, {
      codebook: codebookIn({
        type: 'Person',
        attribute: 'Frequency',
        option: 'Daily',
      }),
    });

    expect(sentence).toBe(
      'Person where Frequency includes Daily and Person exists',
    );
  });
});

describe('a rule in a few words', () => {
  const AGE = testVariableId('age');
  const EGO_NAME = testVariableId('egoName');
  const FRIEND = testTypeId('friend');
  const CLOSENESS = testVariableId('closeness');
  const reading = { codebook: testCodebook };
  const adult = {
    id: testId('rule/adult'),
    type: 'node' as const,
    options: {
      type: PERSON,
      attribute: AGE,
      operator: 'GREATER_THAN_OR_EQUAL',
      value: 18,
    },
  };
  const named = {
    id: testId('rule/named'),
    type: 'ego' as const,
    options: { attribute: EGO_NAME, operator: 'EXISTS' },
  };

  it('leaves out the entity that the rule is about', () => {
    expect(shortRuleSentence(enIntl, adult, reading)).toBe(
      'Age is at least 18',
    );
  });

  it('is joined with the others of its condition as the condition combines them', () => {
    const rules = [adult, named];
    expect(
      shortConditionSentence(enIntl, { join: 'AND', rules }, reading),
    ).toBe('Age is at least 18 and EgoName has an answer');
    expect(shortConditionSentence(enIntl, { join: 'OR', rules }, reading)).toBe(
      'Age is at least 18 or EgoName has an answer',
    );
    expect(shortConditionSentence(enIntl, { rules: [] }, reading)).toBe('');
  });

  it('names the type of an edge, unless the rule is about the edge that the reader knows', () => {
    const close = {
      id: testId('rule/close'),
      type: 'edge' as const,
      options: {
        type: FRIEND,
        attribute: CLOSENESS,
        operator: 'GREATER_THAN',
        value: 0.5,
      },
    };
    expect(shortRuleSentence(enIntl, close, reading)).toContain('Friend');
    expect(
      shortRuleSentence(enIntl, close, { ...reading, aboutEdge: true }),
    ).toBe('Closeness is greater than 0.5');
  });
});
