import { describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  type CodebookDynamicAttribute,
  type Condition,
  type DynamicValueName,
  dynamicValueNameFor,
  type FilterOperator,
  optionCaseKey,
  type ValuesCodebook,
  type ValuesOwner,
} from '@codaco/protocol-validation';
import {
  attributeName,
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
} from '@codaco/protocol-validation/testing';

import { buildConnectivityIndex } from '../connectivity.ts';
import { resolveTextParts } from '../entityText.ts';
import {
  conditionHolds,
  evaluateFunction,
  logicInputsFor,
  readDynamicValue,
} from '../logicInputs.ts';
import { createNetworkIndex } from '../networkIndex.ts';
import type { DynamicValueReading, LogicSources } from '../sources.ts';
import { createValueCache } from '../valueCache.ts';
import {
  formattersIn,
  testId,
  testTypeId,
  testVariableId,
} from './textFixtures.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');
const OTHER_TIE = testTypeId('other tie');

const NAME = testVariableId('name');
const NICKNAME = testVariableId('nickname');
const SECRET = testVariableId('secret');
const AGE = testVariableId('age');
const BORN = testVariableId('born');
const SINCE = testVariableId('since');
const EGO_NAME = testVariableId('ego name');

const VARIABLES = {
  [NAME]: { name: 'name', type: 'text' },
  [NICKNAME]: { name: 'nickname', type: 'text' },
  [SECRET]: { name: 'secret', type: 'text', encrypted: true },
  [AGE]: { name: 'age', type: 'number' },
  [BORN]: { name: 'born', type: 'datetime' },
} as const satisfies ValuesOwner['variables'];

const RESULT = testId('dynamic result');
const OTHER = testId('dynamic other');
const HAS_NICKNAME = testId('condition has a nickname');
const HAS_NAME = testId('condition has a name');

const nodeRule = (attribute: string, operator: FilterOperator): Condition => ({
  about: 'node',
  rules: [
    {
      type: 'node',
      id: testId(`rule ${attribute} ${operator}`),
      options: {
        type: PERSON,
        attribute: asEntityAttributeReference(attribute),
        operator,
      },
    },
  ],
});

const conditions = {
  [HAS_NAME]: nodeRule(NAME, 'EXISTS'),
  [HAS_NICKNAME]: nodeRule(NICKNAME, 'EXISTS'),
};

const NODES = [
  { _uid: 'a', type: PERSON, attributes: {} },
  { _uid: 'b', type: PERSON, attributes: {} },
  { _uid: 'c', type: PLACE, attributes: {} },
];

/** A codebook whose person type has `dynamicAttributes` and anything in `extra`. */
const codebookWith = (
  dynamicAttributes: Record<string, CodebookDynamicAttribute>,
  extra: ValuesOwner = {},
  others: Omit<ValuesCodebook, 'node'> = {},
): ValuesCodebook => ({
  node: {
    [PERSON]: { variables: VARIABLES, conditions, dynamicAttributes, ...extra },
  },
  ...others,
});

/** The sources of a stage with node `a` on screen, whose answers are `attributes`. */
const onScreen = (
  codebook: ValuesCodebook,
  attributes: Record<string, unknown>,
  extra: Partial<LogicSources> = {},
): LogicSources => ({
  attributes: { node: attributes },
  entityIds: { node: 'a' },
  types: { node: PERSON },
  codebook,
  networkIndex: createNetworkIndex(NODES),
  today: '2026-12-24',
  ...extra,
});

const valueOf = (reading: DynamicValueReading) =>
  reading.missing ? undefined : reading.value;

/** The value of `definition`, a dynamic attribute of node `a`. */
const valueIn = (
  definition: CodebookDynamicAttribute,
  attributes: Record<string, unknown>,
  extra?: ValuesOwner,
) =>
  valueOf(
    readDynamicValue(
      { kind: 'dynamicAttribute', role: 'node', id: RESULT },
      onScreen(codebookWith({ [RESULT]: definition }, extra), attributes),
    ),
  );

const named = (value: DynamicValueName) => ({ value });
const nodeName = named(attributeName('node', NAME));
const nodeNickname = named(attributeName('node', NICKNAME));
const nodeAge = named(attributeName('node', AGE));

describe('the value of a dynamic attribute', () => {
  it('is the answer that a Text, a Number or a Date names', () => {
    expect(
      valueIn({ name: 'x', type: 'text', value: nodeName }, { [NAME]: 'Ada' }),
    ).toBe('Ada');
    expect(
      valueIn({ name: 'x', type: 'number', value: nodeAge }, { [AGE]: 0 }),
    ).toBe(0);
    expect(
      valueIn(
        {
          name: 'x',
          type: 'datetime',
          value: named(attributeName('node', BORN)),
        },
        { [BORN]: '1990-06' },
      ),
    ).toBe('1990-06');
  });

  it('is the fixed number or date', () => {
    expect(
      valueIn({ name: 'x', type: 'number', value: { number: -2.5 } }, {}),
    ).toBe(-2.5);
    expect(
      valueIn(
        { name: 'x', type: 'datetime', value: { date: '2020-02-29' } },
        {},
      ),
    ).toBe('2020-02-29');
  });

  it('is true or false for a Boolean, never missing', () => {
    const definition = {
      name: 'x',
      type: 'boolean',
      conditionId: HAS_NAME,
    } as const;
    expect(valueIn(definition, { [NAME]: 'Ada' })).toBe(true);
    expect(valueIn(definition, {})).toBe(false);
    expect(
      valueIn({ ...definition, conditionId: testId('undeclared') }, {}),
    ).toBe(false);
  });

  it('is the value of one option in a list for a Categorical', () => {
    const SMALL = testId('option small');
    const LARGE = testId('option large');
    const definition = (otherwise?: { option: string }) =>
      ({
        name: 'x',
        type: 'categorical',
        options: [
          { id: SMALL, value: 'small', label: { en: 'Small' } },
          { id: LARGE, value: 2, label: { en: 'Large' } },
        ],
        value: {
          cases: [
            { conditionId: HAS_NAME, when: 'met', value: { option: LARGE } },
          ],
          ...(otherwise !== undefined && { otherwise }),
        },
      }) satisfies CodebookDynamicAttribute;
    const otherwise = { option: SMALL };
    expect(valueIn(definition(otherwise), { [NAME]: 'Ada' })).toEqual([2]);
    expect(valueIn(definition(otherwise), {})).toEqual(['small']);
    // No value otherwise, and an option that is not there.
    expect(valueIn(definition(), {})).toBeUndefined();
    expect(
      valueIn(definition({ option: testId('option gone') }), {}),
    ).toBeUndefined();
  });

  it('is that of the first case that applies, else the value otherwise', () => {
    const read = (
      attributes: Record<string, unknown>,
      otherwise: { otherwise?: { number: number } } = {
        otherwise: { number: 3 },
      },
    ) =>
      valueIn(
        {
          name: 'x',
          type: 'number',
          value: {
            cases: [
              { conditionId: HAS_NAME, when: 'met', value: { number: 1 } },
              {
                conditionId: HAS_NICKNAME,
                when: 'notMet',
                value: { number: 2 },
              },
            ],
            ...otherwise,
          },
        },
        attributes,
      );
    // Both cases apply.
    expect(read({ [NAME]: 'Ada' })).toBe(1);
    expect(read({})).toBe(2);
    expect(read({ [NICKNAME]: 'Ace' })).toBe(3);
    expect(read({ [NICKNAME]: 'Ace' }, {})).toBeUndefined();
  });

  it('is missing where the case that applies has no value, though a later case has one', () => {
    expect(
      valueIn(
        {
          name: 'x',
          type: 'text',
          value: {
            cases: [
              { conditionId: HAS_NAME, when: 'notMet', value: nodeName },
              { conditionId: HAS_NICKNAME, when: 'met', value: nodeNickname },
            ],
            otherwise: nodeNickname,
          },
        },
        { [NICKNAME]: 'Ace' },
      ),
    ).toBeUndefined();
  });

  it('is missing where the value is not of its type', () => {
    expect(
      valueIn({ name: 'x', type: 'number', value: nodeName }, { [NAME]: '12' }),
    ).toBeUndefined();
    expect(
      valueIn({ name: 'x', type: 'text', value: nodeAge }, { [AGE]: 12 }),
    ).toBeUndefined();
    expect(
      valueIn(
        { name: 'x', type: 'datetime', value: nodeName },
        { [NAME]: '2024-02-31' },
      ),
    ).toBeUndefined();
    expect(
      valueIn({ name: 'x', type: 'text', value: nodeName }, { [NAME]: '  ' }),
    ).toBeUndefined();
  });

  it('is missing for a dynamic attribute that is not declared, and for a node whose text shows only its label', () => {
    const codebook = codebookWith({
      [RESULT]: { name: 'x', type: 'text', value: nodeName },
    });
    const path = { kind: 'dynamicAttribute', role: 'node' } as const;
    const sources = onScreen(codebook, { [NAME]: 'Ada' });
    expect(valueOf(readDynamicValue({ ...path, id: RESULT }, sources))).toBe(
      'Ada',
    );
    expect(readDynamicValue({ ...path, id: OTHER }, sources).missing).toBe(
      true,
    );
    expect(
      readDynamicValue(
        { ...path, id: RESULT },
        { ...sources, labelOnlyRoles: new Set(['node'] as const) },
      ).missing,
    ).toBe(true);
  });
});

describe('what a dynamic attribute can read', () => {
  const COUNT = testId('function count');
  const TOTAL = testId('function total');
  const NETWORK_SIZE = testId('dynamic network size');
  const interview: ValuesOwner = {
    functions: {
      [COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
    },
    dynamicAttributes: {
      [NETWORK_SIZE]: {
        name: 'network size',
        type: 'number',
        value: named(functionName(COUNT)),
      },
    },
  };

  it('is the interview’s dynamic attributes, through its own functions', () => {
    const codebook = codebookWith(
      {
        [RESULT]: {
          name: 'x',
          type: 'number',
          value: named(functionName(TOTAL)),
        },
      },
      {
        functions: {
          [TOTAL]: {
            function: 'add',
            values: [
              named(interviewDynamicAttributeName(NETWORK_SIZE)),
              nodeAge,
            ],
          },
        },
      },
      { interview },
    );
    expect(
      valueOf(
        readDynamicValue(
          { kind: 'dynamicAttribute', role: 'node', id: RESULT },
          onScreen(codebook, { [AGE]: 40 }),
        ),
      ),
    ).toBe(42);
    // The interview's own is read with no entity on screen.
    expect(
      valueOf(
        readDynamicValue(
          { kind: 'interviewDynamicAttribute', id: NETWORK_SIZE },
          {
            attributes: {},
            codebook,
            networkIndex: createNetworkIndex(NODES),
          },
        ),
      ),
    ).toBe(2);
  });

  it('is its own entity, and not the participant, another node, the stage’s label or an interview attribute', () => {
    const protocolName = dynamicValueNameFor({
      kind: 'intrinsic',
      name: 'protocolName',
    });
    const read = (value: DynamicValueName) => {
      const codebook = codebookWith(
        { [RESULT]: { name: 'x', type: 'text', value: { value } } },
        {},
        {
          ego: { variables: { [EGO_NAME]: { name: 'name', type: 'text' } } },
        },
      );
      return valueOf(
        readDynamicValue(
          { kind: 'dynamicAttribute', role: 'dyadTarget', id: RESULT },
          {
            attributes: {
              ego: { [EGO_NAME]: 'Participant' },
              dyadSource: { [NAME]: 'First' },
              dyadTarget: { [NAME]: 'Second' },
            },
            types: { dyadSource: PERSON, dyadTarget: PERSON },
            labelOverrides: { dyadTarget: 'You' },
            intrinsics: { protocolName: 'Study' },
            codebook,
          },
        ),
      );
    };
    expect(read(attributeName('node', NAME))).toBe('Second');
    expect(read(attributeName('ego', EGO_NAME))).toBeUndefined();
    expect(read(attributeName('dyadSource', NAME))).toBeUndefined();
    expect(read(attributeName('dyadTarget', NAME))).toBeUndefined();
    expect(read(protocolName)).toBeUndefined();
    expect(
      read(dynamicValueNameFor({ kind: 'label', role: 'node' })),
    ).toBeUndefined();
  });

  it('is the edges of its node', () => {
    const IS_TIED = testId('condition is tied');
    const codebook = codebookWith(
      { [RESULT]: { name: 'x', type: 'boolean', conditionId: IS_TIED } },
      {
        conditions: {
          [IS_TIED]: {
            about: 'node',
            rules: [
              {
                type: 'edge',
                id: testId('rule tied'),
                options: { type: KNOWS, operator: 'EXISTS' },
              },
            ],
          },
        },
      },
    );
    const connectivity = buildConnectivityIndex(NODES, [
      { _uid: 'e', type: KNOWS, from: 'b', to: 'c', attributes: {} },
    ]);
    const tied = (node: string) =>
      valueOf(
        readDynamicValue(
          { kind: 'dynamicAttribute', role: 'node', id: RESULT },
          onScreen(codebook, {}, { connectivity, entityIds: { node } }),
        ),
      );
    expect(tied('b')).toBe(true);
    expect(tied('a')).toBe(false);
  });

  it('compares a node that is not in the network yet with the nodes of its type', () => {
    const FEWEST = testId('condition has the fewest ties');
    const codebook = codebookWith(
      { [RESULT]: { name: 'x', type: 'boolean', conditionId: FEWEST } },
      {
        conditions: {
          [FEWEST]: {
            about: 'node',
            rules: [
              {
                type: 'edge',
                id: testId('rule fewest'),
                options: { count: 'FEWEST' },
              },
            ],
          },
        },
      },
    );
    // Person b has a tie and person a has none.
    const connectivity = buildConnectivityIndex(NODES, [
      { _uid: 'e', type: KNOWS, from: 'b', to: 'c', attributes: {} },
    ]);
    expect(
      valueOf(
        readDynamicValue(
          { kind: 'dynamicAttribute', role: 'node', id: RESULT },
          onScreen(codebook, {}, { connectivity, entityIds: {} }),
        ),
      ),
    ).toBe(true);
  });

  it('is its node’s number, whether the host or the network gives it', () => {
    const NUMBER = testId('function number');
    const codebook = codebookWith(
      {
        [RESULT]: {
          name: 'x',
          type: 'number',
          value: named(functionName(NUMBER)),
        },
      },
      { functions: { [NUMBER]: { function: 'nodeNumber', about: 'node' } } },
    );
    const path = {
      kind: 'dynamicAttribute',
      role: 'dyadTarget',
      id: RESULT,
    } as const;
    const sources: LogicSources = {
      attributes: { dyadTarget: {} },
      types: { dyadTarget: PERSON },
      codebook,
      networkIndex: createNetworkIndex(NODES),
    };
    expect(
      valueOf(
        readDynamicValue(path, { ...sources, entityIds: { dyadTarget: 'b' } }),
      ),
    ).toBe(2);
    expect(
      valueOf(
        readDynamicValue(path, { ...sources, nodeNumbers: { dyadTarget: 9 } }),
      ),
    ).toBe(9);
  });
});

describe('rules about dynamic attributes', () => {
  const ADULT = testId('dynamic adult');
  const NAMED_ADULT = testId('condition is an adult');
  const LONG = testId('dynamic long');
  const IS_LONG = testId('condition is long');
  const YEARS = testId('dynamic years');
  const EGO_ADULT = testId('dynamic ego adult');
  const EGO_NAMED = testId('condition ego has a name');
  const SIZE = testId('dynamic size');
  const HAS_AGE = testId('condition has an adult age');

  const codebook: ValuesCodebook = {
    node: {
      [PERSON]: {
        variables: VARIABLES,
        conditions: {
          [HAS_AGE]: {
            about: 'node',
            rules: [
              {
                type: 'node',
                id: testId('rule age'),
                options: {
                  type: PERSON,
                  attribute: asEntityAttributeReference(AGE),
                  operator: 'GREATER_THAN_OR_EQUAL',
                  value: 18,
                },
              },
            ],
          },
          [NAMED_ADULT]: nodeRule(ADULT, 'EXISTS'),
        },
        dynamicAttributes: {
          [ADULT]: { name: 'adult', type: 'boolean', conditionId: HAS_AGE },
        },
      },
    },
    edge: {
      [KNOWS]: {
        variables: { [SINCE]: { name: 'since', type: 'number' } },
        conditions: {
          [IS_LONG]: {
            about: 'edge',
            rules: [
              {
                type: 'edge',
                id: testId('rule since'),
                options: {
                  type: KNOWS,
                  attribute: asEntityAttributeReference(SINCE),
                  operator: 'GREATER_THAN',
                  value: 10,
                },
              },
            ],
          },
        },
        dynamicAttributes: {
          [LONG]: { name: 'long', type: 'boolean', conditionId: IS_LONG },
          [YEARS]: {
            name: 'years',
            type: 'number',
            value: named(attributeName('edge', SINCE)),
          },
        },
      },
    },
    ego: {
      variables: { [EGO_NAME]: { name: 'name', type: 'text' } },
      conditions: {
        [EGO_NAMED]: {
          rules: [
            {
              type: 'ego',
              id: testId('rule ego name'),
              options: {
                attribute: asEntityAttributeReference(EGO_NAME),
                operator: 'EXISTS',
              },
            },
          ],
        },
      },
      dynamicAttributes: {
        [EGO_ADULT]: {
          name: 'named',
          type: 'boolean',
          conditionId: EGO_NAMED,
        },
      },
    },
    interview: {
      dynamicAttributes: {
        [SIZE]: { name: 'size', type: 'number', value: { number: 7 } },
      },
    },
  };

  const is = (
    type: 'node' | 'edge' | 'ego',
    attribute: string,
    value: boolean,
    about?: 'node' | 'edge',
  ): Condition => ({
    ...(about !== undefined && { about }),
    rules: [
      {
        type,
        id: testId(`rule ${type} ${attribute}`),
        options: {
          ...(type !== 'ego' && { type: type === 'node' ? PERSON : KNOWS }),
          attribute: asEntityAttributeReference(attribute),
          operator: 'EXACTLY',
          value,
        },
      },
    ],
  });

  it('compares that of a node and of the participant', () => {
    const isAdult = is('node', ADULT, true, 'node');
    expect(conditionHolds(isAdult, onScreen(codebook, { [AGE]: 18 }))).toBe(
      true,
    );
    expect(conditionHolds(isAdult, onScreen(codebook, { [AGE]: 17 }))).toBe(
      false,
    );
    const withEgo = (name: string): LogicSources => ({
      attributes: { ego: { [EGO_NAME]: name } },
      codebook,
    });
    const isNamed = is('ego', EGO_ADULT, true);
    expect(conditionHolds(isNamed, withEgo('Ada'))).toBe(true);
    expect(conditionHolds(isNamed, withEgo(''))).toBe(false);
  });

  it('compares that of the edge that a form is about, and that of each edge that joins the node', () => {
    const isLong = (about: 'node' | 'edge') => is('edge', LONG, true, about);
    const onEdge = (since: number): LogicSources => ({
      attributes: { edge: { [SINCE]: since } },
      types: { edge: KNOWS },
      codebook,
    });
    expect(conditionHolds(isLong('edge'), onEdge(11))).toBe(true);
    expect(conditionHolds(isLong('edge'), onEdge(10))).toBe(false);

    const joinedByType = (type: string, ...since: number[]) =>
      onScreen(
        codebook,
        {},
        {
          connectivity: buildConnectivityIndex(
            NODES,
            since.map((years, index) => ({
              _uid: `e${index}`,
              type,
              from: 'a',
              to: 'b',
              attributes: { [SINCE]: years },
            })),
          ),
          // The host reads the attributes of the node on screen, not those of
          // an edge that joins it.
          readAttribute: () => ({ kind: 'value', value: 1 }),
        },
      );
    const joinedBy = (...since: number[]) => joinedByType(KNOWS, ...since);
    expect(conditionHolds(isLong('node'), joinedBy(3, 20))).toBe(true);
    expect(conditionHolds(isLong('node'), joinedBy(3, 4))).toBe(false);
    expect(conditionHolds(isLong('node'), joinedBy())).toBe(false);

    const years = (operator: FilterOperator, value?: number): Condition => ({
      about: 'node',
      rules: [
        {
          type: 'edge',
          id: testId(`rule years ${operator}`),
          options: {
            type: KNOWS,
            attribute: asEntityAttributeReference(YEARS),
            operator,
            ...(value !== undefined && { value }),
          },
        },
      ],
    });
    expect(conditionHolds(years('EXACTLY', 20), joinedBy(3, 20))).toBe(true);
    expect(conditionHolds(years('EXACTLY', 1), joinedBy(3, 20))).toBe(false);
    // An edge of another type has no such attribute, and is not asked.
    expect(
      conditionHolds(years('NOT_EXISTS'), joinedByType(OTHER_TIE, 3)),
    ).toBe(false);
  });

  it('compares that of the interview', () => {
    const size = (value: number): Condition => ({
      rules: [
        {
          type: 'interview',
          id: testId(`rule size ${value}`),
          options: {
            attribute: asEntityAttributeReference(SIZE),
            operator: 'EXACTLY',
            value,
          },
        },
      ],
    });
    expect(conditionHolds(size(7), { attributes: {}, codebook })).toBe(true);
    expect(conditionHolds(size(8), { attributes: {}, codebook })).toBe(false);
  });

  it('finds a Boolean to have an answer even when it is false', () => {
    expect(
      conditionHolds(nodeRule(ADULT, 'EXISTS'), onScreen(codebook, {})),
    ).toBe(true);
  });
});

describe('dynamic attributes that read themselves', () => {
  const missingIn = (
    dynamicAttributes: Record<string, CodebookDynamicAttribute>,
    extra?: ValuesOwner,
  ) =>
    readDynamicValue(
      { kind: 'dynamicAttribute', role: 'node', id: RESULT },
      onScreen(codebookWith(dynamicAttributes, extra), {}),
    ).missing;

  it('are missing, directly, through another and through a function', () => {
    const text = (value: DynamicValueName) =>
      ({ name: 'x', type: 'text', value: { value } }) as const;
    expect(
      missingIn({ [RESULT]: text(dynamicAttributeName('node', RESULT)) }),
    ).toBe(true);
    expect(
      missingIn({
        [RESULT]: text(dynamicAttributeName('node', OTHER)),
        [OTHER]: text(dynamicAttributeName('node', RESULT)),
      }),
    ).toBe(true);
    const INITIALS = testId('function initials');
    expect(
      missingIn(
        { [RESULT]: text(functionName(INITIALS)) },
        {
          functions: {
            [INITIALS]: {
              function: 'initials',
              from: { value: dynamicAttributeName('node', RESULT) },
            },
          },
        },
      ),
    ).toBe(true);
  });

  it('end through a condition', () => {
    const SELF = testId('condition self');
    expect(
      valueIn(
        { name: 'x', type: 'boolean', conditionId: SELF },
        {},
        { conditions: { [SELF]: nodeRule(RESULT, 'NOT_EXISTS') } },
      ),
    ).toBeTypeOf('boolean');
  });

  it('are not found where two owners give one id to different functions', () => {
    const SHARED = testId('function with a shared id');
    const codebook = codebookWith(
      {
        [RESULT]: {
          name: 'x',
          type: 'text',
          value: named(functionName(SHARED)),
        },
      },
      { functions: { [SHARED]: { function: 'initials', from: nodeName } } },
    );
    // The stage's function takes the dynamic attribute, which takes the node
    // type's function with the same id.
    expect(
      valueOf(
        readDynamicValue(
          { kind: 'function', id: SHARED },
          onScreen(
            codebook,
            { [NAME]: 'Ada Lovelace' },
            {
              functions: {
                [SHARED]: {
                  function: 'firstLetters',
                  from: { value: dynamicAttributeName('node', RESULT) },
                  count: { number: 1 },
                },
              },
            },
          ),
        ),
      ),
    ).toBe('A');
  });
});

describe('working out a value once', () => {
  const COUNT = testId('function count');
  const SIZE = testId('dynamic size');
  const codebook = codebookWith(
    {
      [RESULT]: {
        name: 'x',
        type: 'number',
        value: named(interviewDynamicAttributeName(SIZE)),
      },
      [OTHER]: { name: 'name', type: 'text', value: nodeName },
    },
    {},
    {
      interview: {
        functions: { [COUNT]: { function: 'numberOfNodes', nodeType: PERSON } },
        dynamicAttributes: {
          [SIZE]: {
            name: 'size',
            type: 'number',
            value: named(functionName(COUNT)),
          },
        },
      },
    },
  );
  const read = (id: string, sources: LogicSources) =>
    valueOf(
      readDynamicValue({ kind: 'dynamicAttribute', role: 'node', id }, sources),
    );

  it('reads a value of the interview once for every node, while the cache is kept', () => {
    const index = createNetworkIndex(NODES);
    const countOf = vi.fn(index.countOf);
    const networkIndex = { ...index, countOf };
    const values = createValueCache();
    for (let each = 0; each < 100; each++) {
      expect(
        read(RESULT, onScreen(codebook, {}, { networkIndex, values })),
      ).toBe(2);
    }
    expect(countOf).toHaveBeenCalledTimes(1);
    // Without a cache of the caller's, each reading makes its own.
    read(RESULT, onScreen(codebook, {}, { networkIndex }));
    read(RESULT, onScreen(codebook, {}, { networkIndex }));
    expect(countOf).toHaveBeenCalledTimes(3);
  });

  it('reads a value that several parameters name once in one reading', () => {
    const index = createNetworkIndex(NODES);
    const countOf = vi.fn(index.countOf);
    const reading = evaluateFunction(
      {
        function: 'multiply',
        values: [
          named(interviewDynamicAttributeName(SIZE)),
          named(interviewDynamicAttributeName(SIZE)),
          named(dynamicAttributeName('node', RESULT)),
        ],
      },
      onScreen(codebook, {}, { networkIndex: { ...index, countOf } }),
    );
    expect(valueOf(reading)).toBe(8);
    expect(countOf).toHaveBeenCalledTimes(1);
  });

  it('reads an entity again whose answers are a new object, and tells two entities apart', () => {
    const values = createValueCache();
    expect(read(OTHER, onScreen(codebook, { [NAME]: 'Ada' }, { values }))).toBe(
      'Ada',
    );
    expect(read(OTHER, onScreen(codebook, { [NAME]: 'Bea' }, { values }))).toBe(
      'Bea',
    );
    const NUMBER = testId('function number');
    const numbered = codebookWith(
      {
        [RESULT]: {
          name: 'x',
          type: 'number',
          value: named(functionName(NUMBER)),
        },
      },
      { functions: { [NUMBER]: { function: 'nodeNumber', about: 'node' } } },
    );
    // Two nodes whose answers are one object, as those with none may be.
    const none = {};
    const numberOf = (node: string) =>
      read(RESULT, onScreen(numbered, none, { values, entityIds: { node } }));
    expect([numberOf('a'), numberOf('b')]).toEqual([1, 2]);
    // Two nodes that are not in the network yet.
    const givenNumber = (number: number) =>
      read(
        RESULT,
        onScreen(numbered, none, {
          values,
          entityIds: {},
          nodeNumbers: { node: number },
        }),
      );
    expect([givenNumber(7), givenNumber(8)]).toEqual([7, 8]);
  });

  it('does not keep an encrypted answer, which may be decrypted later', () => {
    const secret = codebookWith({
      [RESULT]: {
        name: 'x',
        type: 'text',
        value: named(attributeName('node', SECRET)),
      },
    });
    const values = createValueCache();
    const attributes = { [SECRET]: [1, 2] };
    let plaintext: string | undefined;
    const sources = onScreen(secret, attributes, {
      values,
      readAttribute: () => ({ kind: 'encrypted', plaintext }),
    });
    expect(read(RESULT, sources)).toBeUndefined();
    plaintext = 'Ada';
    expect(read(RESULT, sources)).toBe('Ada');
  });
});

describe('a dynamic attribute over an encrypted answer', () => {
  const codebook = codebookWith({
    [RESULT]: {
      name: 'x',
      type: 'text',
      value: named(attributeName('node', SECRET)),
    },
  });
  const path = { kind: 'dynamicAttribute', role: 'node', id: RESULT } as const;

  it('is an answer that cannot be read, never its ciphertext, where no host decrypts it', () => {
    const sources = onScreen(codebook, { [SECRET]: [1, 2, 3] });
    expect(readDynamicValue(path, sources)).toMatchObject({
      missing: false,
      value: undefined,
      encrypted: { waitingFor: [{ variableId: SECRET }] },
    });
    expect(conditionHolds(nodeRule(RESULT, 'EXISTS'), sources)).toBe(true);
    expect(
      resolveTextParts(
        `{${dynamicAttributeName('node', RESULT)}}`,
        'en',
        sources,
        formattersIn(),
      ),
    ).toEqual([expect.objectContaining({ text: 'Encrypted' })]);
  });

  it('gives nothing but text a value', () => {
    const number = codebookWith({
      [RESULT]: {
        name: 'x',
        type: 'number',
        value: named(attributeName('node', SECRET)),
      },
    });
    expect(
      readDynamicValue(path, onScreen(number, { [SECRET]: [1, 2, 3] })).missing,
    ).toBe(true);
  });

  it('is read as it is stored where the answer was written in the clear', () => {
    expect(
      valueOf(readDynamicValue(path, onScreen(codebook, { [SECRET]: 'Ada' }))),
    ).toBe('Ada');
    expect(
      conditionHolds(nodeRule(RESULT, 'EXISTS'), onScreen(codebook, {})),
    ).toBe(false);
  });
});

describe('a dynamic attribute in text and in logic', () => {
  const SMALL = testId('option small');
  const LARGE = testId('option large');
  const LETTERS = testId('function letters');
  const SIZE = testId('dynamic size');
  const codebook = codebookWith(
    {
      [RESULT]: {
        name: 'short',
        type: 'text',
        value: named(functionName(LETTERS)),
      },
      [SIZE]: {
        name: 'size',
        type: 'categorical',
        options: [
          { id: SMALL, value: 'small', label: { en: 'Small', fr: 'Petit' } },
          { id: LARGE, value: 'large', label: { en: 'Large', fr: 'Grand' } },
        ],
        value: {
          cases: [
            { conditionId: HAS_NAME, when: 'met', value: { option: LARGE } },
          ],
          otherwise: { option: SMALL },
        },
      },
    },
    {
      functions: {
        [LETTERS]: {
          function: 'firstLetters',
          from: nodeName,
          count: { number: 2 },
        },
      },
    },
  );
  const sources = onScreen(
    codebook,
    { [NAME]: 'Ada' },
    { intrinsics: { interviewLanguage: 'fr' } },
  );
  const shownIn = (locale: string, message: string) =>
    resolveTextParts(message, locale, sources, formattersIn(locale));

  it('gives a Text the same value in two languages, as a value and not as wording', () => {
    const name = dynamicAttributeName('node', RESULT);
    const inEnglish = shownIn('en', `{${name}}`);
    expect(inEnglish).toEqual([{ name, text: 'Ad' }]);
    expect(shownIn('fr', `{${name}}`)).toEqual(inEnglish);
    expect(logicInputsFor(sources, 'en').valueOf(name)).toEqual({
      missing: false,
      value: 'Ad',
    });
    expect(logicInputsFor(sources, 'fr').valueOf(name)).toEqual({
      missing: false,
      value: 'Ad',
    });
  });

  it('shows a Categorical by its option’s label, and chooses by its options', () => {
    const name = dynamicAttributeName('node', SIZE);
    expect(shownIn('en', `{${name}}`)).toEqual([{ name, text: 'Large' }]);
    expect(shownIn('fr', `{${name}}`)).toEqual([{ name, text: 'Grand' }]);
    expect(
      shownIn(
        'en',
        `{${name}, select, ${optionCaseKey(SMALL)} {few} ${optionCaseKey(LARGE)} {many} other {?}}`,
      ),
    ).toEqual(['many']);
    expect(logicInputsFor(sources, 'en').valueOf(name)).toMatchObject({
      missing: false,
      value: ['large'],
      variable: {
        type: 'categorical',
        options: [{ id: SMALL }, { id: LARGE }],
      },
    });
  });
});
