import { describe, expect, it } from 'vitest';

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
      value: 'mood',
      answerKeys: ['happy', 'sad'],
    };
    const { meta, keys } = inlineLogicOf(state, 'en');
    expect(keys).toEqual(['happy', 'sad', 'missing', 'otherwise']);
    expect(inlineLogicStateOf(meta, keys)).toEqual(state);
  });

  it('gives a number a version for each plural form of the language being edited', () => {
    const state: LogicBlockState = {
      option: 'number',
      conditionVersions: [],
      value: 'age',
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
    const otherwise = [words('Off '), value('now')];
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
              value('now'),
              { type: 'span', content: [value('now'), words('!')] },
              value('name'),
            ],
          },
          { key: 'otherwise', label: 'Otherwise', content: otherwise },
        ],
      },
      'if',
      'now',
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
