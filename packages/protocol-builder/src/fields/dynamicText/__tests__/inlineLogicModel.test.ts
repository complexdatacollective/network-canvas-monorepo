import { describe, expect, it } from 'vitest';

import { dynamicValueNameFor } from '@codaco/protocol-validation';

import type { DynamicValueChoice } from '../../../localization/dynamicValueCatalog.ts';
import {
  conditionVersionKey,
  type InlineLogicLabels,
} from '../../../localization/messageDocument.ts';
import {
  inlineLogicChange,
  inlineLogicOf,
  inlineLogicStateOf,
  versionWithoutValue,
} from '../inlineLogicModel.ts';
import type { LogicBlockState } from '../logicBlockModel.ts';
import { numberChoices } from '../logicOptions.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

/** An attribute of the node, which the interview may not know. */
const MOOD = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: '33333333-3333-4333-8333-333333333333',
});
const AGE = dynamicValueNameFor({
  kind: 'attribute',
  role: 'node',
  variableId: '44444444-4444-4444-8444-444444444444',
});

const labels: InlineLogicLabels = {
  logicLabel: (meta) => `Logic ${meta.kind}`,
  versionLabel: (_meta, key) => `Case ${key}`,
};

describe('the settings of inline logic', () => {
  it('reads an “If not” with an “Else if” from what its element records, and gives it back', () => {
    const meta = {
      kind: 'conditions' as const,
      conditionVersions: [
        { conditionId: A, when: 'notMet' as const },
        { conditionId: B, when: 'met' as const },
      ],
    };
    const keys = [conditionVersionKey(A), conditionVersionKey(B), 'otherwise'];
    const state = inlineLogicStateOf(meta, keys);
    expect(state.option).toBe('ifNot');
    expect(inlineLogicOf(state, 'en')).toEqual({ meta, keys });
  });

  it('gives answers a version for each chosen answer, then no answer, then any other answer', () => {
    const state: LogicBlockState = {
      option: 'answers',
      conditionVersions: [],
      value: MOOD,
      answerKeys: ['happy', 'sad'],
    };
    const { meta, keys } = inlineLogicOf(state, 'en');
    expect(keys).toEqual(['happy', 'sad', 'missing', 'otherwise']);
    expect(inlineLogicStateOf(meta, keys)).toEqual(state);
  });

  /**
   * Built-in wording's contextual attributes are always supplied where it is
   * shown, so logic on one has no version for when it is not known.
   */
  it('gives logic on a contextual attribute no version for when it is not known', () => {
    const answers: LogicBlockState = {
      option: 'answers',
      conditionVersions: [],
      value: 'isYou',
      answerKeys: ['true'],
    };
    expect(inlineLogicOf(answers, 'en').keys).toEqual(['true', 'otherwise']);
    const number: LogicBlockState = {
      option: 'number',
      conditionVersions: [],
      value: 'count',
      answerKeys: [],
    };
    expect(inlineLogicOf(number, 'en').keys).toEqual(['one', 'other']);
  });

  it('gives a number a version for each plural form of the language being edited', () => {
    const state: LogicBlockState = {
      option: 'number',
      conditionVersions: [],
      value: AGE,
      answerKeys: [],
    };
    expect(inlineLogicOf(state, 'en').keys).toEqual([
      'one',
      'other',
      'missing',
    ]);
    expect(inlineLogicOf(state, 'ar').keys).toEqual([
      'zero',
      'one',
      'two',
      'few',
      'many',
      'other',
      'missing',
    ]);
  });

  it('names the logic and each version in the change that it makes', () => {
    expect(
      inlineLogicChange(
        {
          option: 'if',
          conditionVersions: [{ conditionId: A, when: 'met' }],
          value: undefined,
          answerKeys: [],
        },
        'en',
        labels,
      ),
    ).toEqual({
      meta: {
        kind: 'conditions',
        conditionVersions: [{ conditionId: A, when: 'met' }],
      },
      label: 'Logic conditions',
      versions: [
        {
          key: conditionVersionKey(A),
          label: `Case ${conditionVersionKey(A)}`,
        },
        { key: 'otherwise', label: 'Case otherwise' },
      ],
    });
  });
});

describe('the numbers that logic can choose by', () => {
  const choice = (
    kind: DynamicValueChoice['kind'],
    numeric: boolean,
  ): DynamicValueChoice => ({
    name: `${kind}-${String(numeric)}`,
    kind,
    role: undefined,
    variableId: '',
    variableName: undefined,
    variableType: numeric ? 'number' : 'text',
    optional: true,
    numeric,
    options: [],
    unshowable: undefined,
  });

  it('are number attributes and functions whose result is a number', () => {
    expect(
      numberChoices([
        choice('attribute', true),
        choice('attribute', false),
        choice('function', true),
        choice('function', false),
        choice('intrinsic', true),
      ]).map(({ name }) => name),
    ).toEqual(['attribute-true', 'function-true']);
  });
});

describe('removing a value from one version of inline logic', () => {
  const value = (id: string) => ({ type: 'inlineValue', attrs: { id } });
  const words = (text: string) => ({ type: 'text', text });

  it('takes every use of the value out of that version, inside marks too, and leaves the other versions', () => {
    const otherwise = [words('Off '), value('interviewId')];
    const change = versionWithoutValue(
      {
        label: 'Logic',
        meta: null,
        versions: [
          {
            key: 'if',
            label: 'If',
            content: [
              words('On '),
              value('interviewId'),
              { type: 'span', content: [value('interviewId'), words('!')] },
              value('name'),
            ],
          },
          { key: 'otherwise', label: 'Otherwise', content: otherwise },
        ],
      },
      'if',
      'interviewId',
    );
    expect(change.versions).toEqual([
      {
        key: 'if',
        label: 'If',
        content: [
          words('On '),
          { type: 'span', content: [words('!')] },
          value('name'),
        ],
      },
      { key: 'otherwise', label: 'Otherwise', content: otherwise },
    ]);
  });
});
