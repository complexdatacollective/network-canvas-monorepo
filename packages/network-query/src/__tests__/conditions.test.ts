import { describe, expect, it } from 'vitest';

import type {
  Condition,
  FilterOperator,
  Functions,
} from '@codaco/protocol-validation';

import { conditionHolds } from '../logicInputs.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import type { LogicSources } from '../sources.ts';
import { describedBy, testId, testVariableId } from './textFixtures.ts';

const NAME = testVariableId('name');
const FIND = testId('find name');
const NUMBER = testId('node number');

const functions: Functions = {
  [FIND]: {
    function: 'findAttribute',
    about: 'node',
    search: { text: 'name' },
  },
  [NUMBER]: { function: 'nodeNumber', about: 'node' },
};

const functionRule = (
  functionId: string,
  operator: FilterOperator,
  value?: number,
): Condition => ({
  rules: [
    {
      type: 'function',
      id: testId(`rule ${functionId} ${operator}`),
      options: {
        function: functionId,
        operator,
        ...(value !== undefined && { value }),
      },
    },
  ],
});

const sources = (
  attributes: Record<string, unknown>,
  extra: Partial<LogicSources> = {},
): LogicSources => ({
  attributes: { node: attributes },
  ...describedBy({ node: { [NAME]: { name: 'name', type: 'text' } } }),
  functions,
  entityIds: { node: 'b' },
  networkIndex: createNetworkIndex([
    { _uid: 'a', type: 'person', attributes: {} },
    { _uid: 'b', type: 'person', attributes: {} },
  ]),
  ...extra,
});

describe('function rules', () => {
  it('asks whether a function has an answer', () => {
    expect(
      conditionHolds(functionRule(FIND, 'EXISTS'), sources({ [NAME]: 'Ada' })),
    ).toBe(true);
    expect(
      conditionHolds(functionRule(FIND, 'EXISTS'), sources({ [NAME]: ' ' })),
    ).toBe(false);
    expect(conditionHolds(functionRule(FIND, 'NOT_EXISTS'), sources({}))).toBe(
      true,
    );
  });

  it('counts an encrypted answer as an answer, even before it is decrypted', () => {
    const locked = sources(
      { [NAME]: [1, 2] },
      { readAttribute: () => ({ kind: 'encrypted' }) },
    );
    expect(conditionHolds(functionRule(FIND, 'EXISTS'), locked)).toBe(true);
    expect(conditionHolds(functionRule(FIND, 'NOT_EXISTS'), locked)).toBe(
      false,
    );
  });

  it('compares a function’s result with a number', () => {
    expect(
      conditionHolds(functionRule(NUMBER, 'GREATER_THAN', 1), sources({})),
    ).toBe(true);
    expect(
      conditionHolds(functionRule(NUMBER, 'EXACTLY', 1), sources({})),
    ).toBe(false);
    expect(
      conditionHolds(functionRule(NUMBER, 'EXACTLY', 2), sources({})),
    ).toBe(true);
  });

  it('finds a function that is not declared to have no answer', () => {
    expect(
      conditionHolds(functionRule(testId('undeclared'), 'EXISTS'), sources({})),
    ).toBe(false);
  });
});
