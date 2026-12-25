import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Condition,
  type FilterOperator,
  type FilterRule,
  type Functions,
} from '@codaco/protocol-validation';
import type { NcEdge, NcNode } from '@codaco/shared-consts';

import { buildConnectivityIndex } from '../connectivity.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import type { LogicSources } from '../sources.ts';
import { holds } from './helpers.ts';
import {
  describedBy,
  testId,
  testTypeId,
  testVariableId,
} from './textFixtures.ts';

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
      holds(functionRule(FIND, 'EXISTS'), sources({ [NAME]: 'Ada' })),
    ).toBe(true);
    expect(holds(functionRule(FIND, 'EXISTS'), sources({ [NAME]: ' ' }))).toBe(
      false,
    );
    expect(holds(functionRule(FIND, 'NOT_EXISTS'), sources({}))).toBe(true);
  });

  it('counts an encrypted answer as an answer, even before it is decrypted', () => {
    const locked = sources(
      { [NAME]: [1, 2] },
      { readAttribute: () => ({ kind: 'encrypted' }) },
    );
    expect(holds(functionRule(FIND, 'EXISTS'), locked)).toBe(true);
    expect(holds(functionRule(FIND, 'NOT_EXISTS'), locked)).toBe(false);
  });

  it('compares a function’s result with a number', () => {
    expect(holds(functionRule(NUMBER, 'GREATER_THAN', 1), sources({}))).toBe(
      true,
    );
    expect(holds(functionRule(NUMBER, 'EXACTLY', 1), sources({}))).toBe(false);
    expect(holds(functionRule(NUMBER, 'EXACTLY', 2), sources({}))).toBe(true);
  });

  it('finds a function that is not declared to have no answer', () => {
    expect(
      holds(functionRule(testId('undeclared'), 'EXISTS'), sources({})),
    ).toBe(false);
  });
});

describe('rules about the entities on screen and their edges', () => {
  const PERSON = testTypeId('person');
  const PET = testTypeId('pet');
  const KNOWS = testTypeId('knows');
  const LIKES = testTypeId('likes');
  const AGE = testVariableId('age');
  const CLOSE = testVariableId('close');
  const YEARS = testVariableId('years');

  const nodeOf = (id: string, type = PERSON): NcNode => ({
    _uid: id,
    type,
    attributes: {},
  });
  const edgeOf = (
    id: string,
    from: string,
    to: string,
    type = KNOWS,
    attributes: NcEdge['attributes'] = {},
  ): NcEdge => ({ _uid: id, type, from, to, attributes });

  const connectivity = buildConnectivityIndex(
    [nodeOf('a'), nodeOf('b'), nodeOf('c')],
    [
      edgeOf('1', 'a', 'b', KNOWS, { [YEARS]: 12 }),
      edgeOf('2', 'a', 'c', LIKES),
    ],
  );

  /** A rule that an attribute of a "knows" edge is greater than `value`. */
  const knownFor = (value: number): FilterRule => ({
    type: 'edge',
    id: testId(`rule known for ${value}`),
    options: {
      type: KNOWS,
      attribute: asEntityAttributeReference(YEARS),
      operator: 'GREATER_THAN',
      value,
    },
  });
  const popular = (about: 'node' | 'dyadSource'): Condition => ({
    about,
    rules: [
      { type: 'edge', id: testId('rule popular'), options: { count: 'MOST' } },
    ],
  });

  it('compares the participant’s answer', () => {
    const adult: Condition = {
      rules: [
        {
          type: 'ego',
          id: testId('rule adult'),
          options: {
            attribute: asEntityAttributeReference(AGE),
            operator: 'GREATER_THAN_OR_EQUAL',
            value: 18,
          },
        },
      ],
    };
    const isAdult = (ego: Record<string, unknown>) =>
      holds(adult, { attributes: { ego } });
    expect(isAdult({ [AGE]: 30 })).toBe(true);
    expect(isAdult({ [AGE]: 12 })).toBe(false);
    expect(isAdult({})).toBe(false);
  });

  it('asks of the node its condition is about, and of that node’s edges', () => {
    const closeAndKnown: Condition = {
      about: 'dyadTarget',
      join: 'AND',
      rules: [
        {
          type: 'node',
          id: testId('rule close'),
          options: {
            type: PERSON,
            attribute: asEntityAttributeReference(CLOSE),
            operator: 'EXACTLY',
            value: true,
          },
        },
        {
          type: 'edge',
          id: testId('rule known'),
          options: { type: KNOWS, operator: 'EXISTS' },
        },
      ],
    };
    const isMet = (id: string, close: boolean) =>
      holds(closeAndKnown, {
        attributes: { dyadTarget: { [CLOSE]: close } },
        entityIds: { dyadTarget: id },
        connectivity,
      });
    expect(isMet('b', true)).toBe(true);
    expect(isMet('b', false)).toBe(false);
    // c is close, but no "knows" edge joins it to anyone.
    expect(isMet('c', true)).toBe(false);
  });

  it('compares an attribute of an edge that joins the node to another', () => {
    const oldFriend: Condition = { about: 'node', rules: [knownFor(10)] };
    const isMet = (id: string) =>
      holds(oldFriend, {
        attributes: { node: {} },
        entityIds: { node: id },
        connectivity,
      });
    expect(isMet('b')).toBe(true);
    expect(isMet('c')).toBe(false);
    // Nothing that the condition is about is on screen.
    expect(holds(oldFriend, { attributes: {}, connectivity })).toBe(false);
  });

  it('counts a node’s edges against the other nodes of its type', () => {
    const isMet = (id: string | undefined) =>
      holds(popular('node'), {
        attributes: { node: {} },
        entityIds: id === undefined ? {} : { node: id },
        types: { node: PERSON },
        connectivity,
      });
    expect(isMet('a')).toBe(true);
    expect(isMet('b')).toBe(false);
    // A node a form is adding is not in the network, and has no edges.
    expect(isMet(undefined)).toBe(false);
  });

  it('compares a node that is not in the network yet with the nodes of its own type', () => {
    const fewest: Condition = {
      about: 'node',
      rules: [
        {
          type: 'edge',
          id: testId('rule fewest'),
          options: { count: 'FEWEST' },
        },
      ],
    };
    const isMet = (type: string) =>
      holds(fewest, {
        attributes: { node: {} },
        types: { node: type },
        connectivity: buildConnectivityIndex(
          [nodeOf('a'), nodeOf('b'), nodeOf('c'), nodeOf('p', PET)],
          [edgeOf('1', 'a', 'b')],
        ),
      });
    expect(isMet(PERSON)).toBe(true);
    // The only pet has as many edges as any other, so none stands out.
    expect(isMet(PET)).toBe(false);
  });

  it('counts a census node’s edges against its own type where the stage shows several types', () => {
    // The pet r has the most edges of any node, q the most among people.
    const mixed = buildConnectivityIndex(
      [nodeOf('p'), nodeOf('q'), nodeOf('r', PET), nodeOf('s', PET)],
      [
        edgeOf('1', 'q', 'r'),
        edgeOf('2', 'q', 'p'),
        edgeOf('3', 'r', 'r'),
        edgeOf('4', 'r', 's'),
      ],
    );
    const isMet = (id: string) =>
      holds(popular('dyadSource'), {
        attributes: { dyadSource: {} },
        entityIds: { dyadSource: id },
        connectivity: mixed,
      });
    expect(isMet('q')).toBe(true);
    expect(isMet('p')).toBe(false);
    expect(isMet('r')).toBe(true);
    expect(isMet('s')).toBe(false);
  });

  it('compares the edge itself where the condition is about an edge', () => {
    const strongTie: Condition = { about: 'edge', rules: [knownFor(5)] };
    const isMet = (years: number) =>
      holds(strongTie, {
        attributes: { edge: { [YEARS]: years } },
        connectivity,
      });
    expect(isMet(12)).toBe(true);
    expect(isMet(2)).toBe(false);
  });
});
