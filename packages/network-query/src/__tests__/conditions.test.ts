import { describe, expect, it } from 'vitest';

import type {
  Condition,
  FilterOperator,
  Functions,
} from '@codaco/protocol-validation';

import { conditionReads, conditionReadsNetwork } from '../conditions.ts';
import { conditionHolds } from '../logicInputs.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import type { LogicSources } from '../sources.ts';
import { testId, testVariableId } from './textFixtures.ts';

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

const participantRule = (is: boolean): Condition => ({
  about: 'node',
  rules: [
    { type: 'participant', id: testId(`participant ${is}`), options: { is } },
  ],
});

const sources = (
  attributes: Record<string, unknown>,
  extra: Partial<LogicSources> = {},
): LogicSources => ({
  attributes: { node: attributes },
  variablesFor: () => ({ [NAME]: { name: 'name', type: 'text' } }),
  functions,
  entityIds: { node: 'b' },
  network: createNetworkIndex([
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
    expect(
      conditionHolds(
        functionRule(FIND, 'EXISTS'),
        sources(
          { [NAME]: [1, 2] },
          { readAttribute: () => ({ kind: 'encrypted' }) },
        ),
      ),
    ).toBe(true);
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

  it('says which rules on functions read the order of the network’s nodes', () => {
    expect(conditionReads(functionRule(NUMBER, 'EXISTS'), functions)).toEqual({
      edges: false,
      nodeOrder: true,
      counts: false,
    });
    expect(conditionReads(functionRule(FIND, 'EXISTS'), functions)).toEqual({
      edges: false,
      nodeOrder: false,
      counts: false,
    });
  });

  it('counts any rule on a function as reading the network where the functions are not known', () => {
    expect(conditionReadsNetwork(functionRule(FIND, 'EXISTS'))).toBe(true);
  });
});

describe('participant rules', () => {
  it('asks whether the node is the participant, where the interview says', () => {
    const yes = sources({}, { participants: { node: true } });
    const no = sources({}, { participants: { node: false } });
    expect(conditionHolds(participantRule(true), yes)).toBe(true);
    expect(conditionHolds(participantRule(false), yes)).toBe(false);
    expect(conditionHolds(participantRule(true), no)).toBe(false);
    expect(conditionHolds(participantRule(false), no)).toBe(true);
  });

  it('reads a node on screen as someone else where the interview does not say', () => {
    expect(conditionHolds(participantRule(true), sources({}))).toBe(false);
    expect(conditionHolds(participantRule(false), sources({}))).toBe(true);
  });

  it('is false either way of a node that is not on screen', () => {
    const offScreen: LogicSources = { ...sources({}), attributes: {} };
    expect(conditionHolds(participantRule(true), offScreen)).toBe(false);
    expect(conditionHolds(participantRule(false), offScreen)).toBe(false);
  });
});
