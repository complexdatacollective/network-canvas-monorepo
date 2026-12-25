import { describe, expect, it, vi } from 'vitest';

import {
  asEntityAttributeReference,
  type AttributeDynamicValueRole,
  dynamicValueNameFor,
  type Filter,
  type FilterOperator,
  type FilterRule,
  type Functions,
  type ValuesCodebook,
} from '@codaco/protocol-validation';
import {
  attributeName,
  functionName,
  interviewDynamicAttributeName,
} from '@codaco/protocol-validation/testing';
import type { NcEdge, NcNetwork, NcNode } from '@codaco/shared-consts';

import filter from '../filter.ts';
import type { RuleReads } from '../interviewReads.ts';
import { logicInputsFor, readDynamicValue } from '../logicInputs.ts';
import { networkPanelNodes } from '../panelNodes.ts';
import getQuery from '../query.ts';
import {
  dynamicAttributeReading,
  functionReading,
  type RuleSubject,
} from '../ruleValues.ts';
import { isStageSkipped } from '../skipLogic.ts';
import { holds, readsOf, stageSourcesOf } from './helpers.ts';
import {
  COUNT,
  countingOwner,
  named,
  SIZE,
  testId,
  testTypeId,
  testVariableId,
  valueOf,
} from './textFixtures.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');
const VISITS = testTypeId('visits');

const NAME = testVariableId('name');
const AGE = testVariableId('age');
const SECRET = testVariableId('secret');
const SINCE = testVariableId('since');
const EGO_AGE = testVariableId('ego age');
const EGO_BORN = testVariableId('ego born');

// The dynamic attributes of each owner.
const NICKNAME = testId('dynamic nickname');
const SHARE = testId('dynamic share');
const ADULT = testId('dynamic adult');
const SECRET_COPY = testId('dynamic secret copy');
const YEARS = testId('dynamic years');
const WELL_KNOWN = testId('dynamic well known');
const EGO_NEXT = testId('dynamic ego next');
const SIZE_GROUP = testId('dynamic size group');
const SMALL = testId('option small');
const LARGE = testId('option large');

const FIRST_THREE = testId('function first three');
const AGE_AND_SIZE = testId('function age and size');
const NEXT_YEAR = testId('function next year');
const PEOPLE_KNOWN = testId('function people known');
const IS_ADULT = testId('condition is an adult');
const KNOWS_TWO = testId('condition knows two');
const IS_LARGE = testId('condition is large');

const counting = countingOwner(PERSON);

const codebook: ValuesCodebook = {
  node: {
    [PERSON]: {
      variables: {
        [NAME]: { name: 'name', type: 'text' },
        [AGE]: { name: 'age', type: 'number' },
        [SECRET]: { name: 'secret', type: 'text', encrypted: true },
      },
      functions: {
        [FIRST_THREE]: {
          function: 'firstLetters',
          from: named(attributeName('node', NAME)),
          count: { number: 3 },
        },
        [AGE_AND_SIZE]: {
          function: 'add',
          values: [
            named(attributeName('node', AGE)),
            named(interviewDynamicAttributeName(SIZE)),
          ],
        },
        [PEOPLE_KNOWN]: {
          function: 'numberOfEdges',
          about: 'node',
          edgeType: KNOWS,
        },
      },
      conditions: {
        [KNOWS_TWO]: {
          rules: [
            {
              type: 'function',
              id: testId('rule knows two'),
              options: {
                function: PEOPLE_KNOWN,
                operator: 'EXACTLY',
                value: 2,
              },
            },
          ],
        },
        [IS_ADULT]: {
          about: 'node',
          rules: [
            {
              type: 'node',
              id: testId('rule adult'),
              options: {
                type: PERSON,
                attribute: asEntityAttributeReference(AGE),
                operator: 'GREATER_THAN_OR_EQUAL',
                value: 18,
              },
            },
          ],
        },
      },
      dynamicAttributes: {
        [NICKNAME]: {
          name: 'nickname',
          type: 'text',
          value: named(functionName(FIRST_THREE)),
        },
        [SHARE]: {
          name: 'share',
          type: 'number',
          value: named(functionName(AGE_AND_SIZE)),
        },
        [ADULT]: { name: 'adult', type: 'boolean', conditionId: IS_ADULT },
        [WELL_KNOWN]: {
          name: 'well known',
          type: 'boolean',
          conditionId: KNOWS_TWO,
        },
        [SECRET_COPY]: {
          name: 'secret copy',
          type: 'text',
          value: named(attributeName('node', SECRET)),
        },
      },
    },
    [PLACE]: { variables: { [NAME]: { name: 'name', type: 'text' } } },
  },
  edge: {
    [KNOWS]: {
      variables: { [SINCE]: { name: 'since', type: 'number' } },
      dynamicAttributes: {
        [YEARS]: {
          name: 'years',
          type: 'number',
          value: named(attributeName('edge', SINCE)),
        },
      },
    },
  },
  ego: {
    variables: {
      [EGO_AGE]: { name: 'age', type: 'number' },
      [EGO_BORN]: { name: 'born', type: 'datetime' },
    },
    functions: {
      [NEXT_YEAR]: {
        function: 'add',
        values: [named(attributeName('ego', EGO_AGE)), { number: 1 }],
      },
    },
    dynamicAttributes: {
      [EGO_NEXT]: {
        name: 'next',
        type: 'number',
        value: named(functionName(NEXT_YEAR)),
      },
    },
  },
  interview: {
    functions: counting.functions,
    conditions: {
      [IS_LARGE]: {
        rules: [
          {
            type: 'function',
            id: testId('rule large'),
            options: {
              function: COUNT,
              operator: 'GREATER_THAN',
              value: 2,
            },
          },
        ],
      },
    },
    dynamicAttributes: {
      ...counting.dynamicAttributes,
      [SIZE_GROUP]: {
        name: 'size group',
        type: 'categorical',
        options: [
          { id: SMALL, value: 'small', label: { en: 'Small', es: 'Pequeña' } },
          { id: LARGE, value: 'large', label: { en: 'Large', es: 'Grande' } },
        ],
        value: {
          cases: [
            { conditionId: IS_LARGE, when: 'met', value: { option: LARGE } },
          ],
          otherwise: { option: SMALL },
        },
      },
    },
  },
};

const node = (
  id: string,
  type: string,
  attributes: NcNode['attributes'] = {},
  extra: Partial<NcNode> = {},
): NcNode => ({ _uid: id, type, attributes, ...extra });
const edge = (
  id: string,
  type: string,
  [from, to]: readonly [string, string],
  attributes: NcEdge['attributes'] = {},
): NcEdge => ({ _uid: id, type, from, to, attributes });

const ada = node('ada', PERSON, {
  [NAME]: 'Adaline',
  [AGE]: 40,
  [SECRET]: [12, 34],
});
const ben = node('ben', PERSON, { [NAME]: 'Benjamin', [AGE]: 12 });
const cat = node('cat', PERSON, { [NAME]: 'Catherine', [AGE]: 40 });
const park = node('park', PLACE, { [NAME]: 'Park' });
const adaKnowsBen = edge('ada-ben', KNOWS, ['ada', 'ben'], { [SINCE]: 3 });
const benKnowsCat = edge('ben-cat', KNOWS, ['ben', 'cat'], { [SINCE]: 9 });
const catVisits = edge('cat-park', VISITS, ['cat', 'park'], { [SINCE]: 9 });

const network: NcNetwork = {
  ego: { _uid: 'ego', attributes: { [EGO_AGE]: 30 } },
  nodes: [ada, ben, cat, park],
  edges: [adaKnowsBen, benKnowsCat, catVisits],
};

const compare = (operator: FilterOperator, value?: FilterValue) => ({
  operator,
  ...(value !== undefined && { value }),
});
type FilterValue = FilterRule['options']['value'];

/** A rule about an attribute or a dynamic attribute of an entity. */
const entityRule = (
  type: 'node' | 'edge' | 'ego',
  attribute: string,
  operator: FilterOperator,
  value?: FilterValue,
): FilterRule => ({
  type,
  id: testId(`rule ${type} ${attribute} ${operator}`),
  options: {
    ...(type !== 'ego' && { type: type === 'node' ? PERSON : KNOWS }),
    attribute: asEntityAttributeReference(attribute),
    ...compare(operator, value),
  },
});
const interviewRule = (
  attribute: string,
  operator: FilterOperator,
  value?: FilterValue,
): FilterRule => ({
  type: 'interview',
  id: testId(`rule interview ${attribute} ${operator}`),
  options: { attribute, ...compare(operator, value) },
});
const functionRule = (
  id: string,
  operator: FilterOperator,
  value?: FilterValue,
): FilterRule => ({
  type: 'function',
  id: testId(`rule function ${id} ${operator}`),
  options: { function: id, ...compare(operator, value) },
});

const reads = readsOf(network, codebook);

const kept = (
  rules: FilterRule[],
  join: Filter['join'] = 'OR',
  from: RuleReads = reads,
) => {
  const { nodes, edges } = filter(
    { rules, join },
    from,
  )(from.interview.network);
  return {
    nodes: nodes.map(({ _uid }) => _uid),
    edges: edges.map(({ _uid }) => _uid),
  };
};
const EVERYTHING = {
  nodes: ['ada', 'ben', 'cat', 'park'],
  edges: ['ada-ben', 'ben-cat', 'cat-park'],
};
const NOTHING = { nodes: [], edges: [] };

const met = (
  rules: FilterRule[],
  join: Filter['join'] = 'OR',
  from: RuleReads = reads,
) => getQuery({ rules, join })(from);

describe('a filter with rules about dynamic attributes', () => {
  it('keeps the nodes and the edges whose dynamic attribute matches', () => {
    expect(kept([entityRule('node', NICKNAME, 'EXACTLY', 'Ben')])).toEqual({
      nodes: ['ben'],
      edges: [],
    });
    expect(kept([entityRule('node', ADULT, 'EXACTLY', false)]).nodes).toEqual([
      'ben',
    ]);
    // One that reads the edges of its node.
    expect(
      kept([entityRule('node', WELL_KNOWN, 'EXACTLY', true)]).nodes,
    ).toEqual(['ben']);
    expect(kept([entityRule('edge', YEARS, 'GREATER_THAN', 5)])).toEqual({
      nodes: ['ben', 'cat'],
      edges: ['ben-cat'],
    });
  });

  it('keeps or drops the whole network by that of the participant and of the interview', () => {
    expect(kept([entityRule('ego', EGO_NEXT, 'EXACTLY', 31)])).toEqual(
      EVERYTHING,
    );
    expect(kept([entityRule('ego', EGO_NEXT, 'EXACTLY', 30)])).toEqual(NOTHING);
    expect(kept([interviewRule(SIZE, 'EXACTLY', 3)])).toEqual(EVERYTHING);
    expect(kept([interviewRule(SIZE, 'EXACTLY', 4)])).toEqual(NOTHING);
    // A Categorical compares as an ordinary one does.
    expect(kept([interviewRule(SIZE_GROUP, 'INCLUDES', 'large')])).toEqual(
      EVERYTHING,
    );
    expect(kept([interviewRule(SIZE_GROUP, 'EXCLUDES', 'large')])).toEqual(
      NOTHING,
    );
  });

  it('combines them with other rules', () => {
    const rules = [
      interviewRule(SIZE, 'EXACTLY', 4),
      entityRule('node', NAME, 'EXACTLY', 'Benjamin'),
    ];
    expect(kept(rules, 'OR').nodes).toEqual(['ben']);
    expect(kept(rules, 'AND')).toEqual(NOTHING);
  });

  it('works out an interview value that many nodes read once', () => {
    const { interview } = readsOf(
      {
        ...network,
        nodes: Array.from({ length: 100 }, (_, index) =>
          node(`person-${index}`, PERSON, { [AGE]: index }),
        ),
      },
      codebook,
    );
    const countOf = vi.fn(interview.networkIndex.countOf);
    const counted: RuleReads = {
      interview: {
        ...interview,
        networkIndex: { ...interview.networkIndex, countOf },
      },
      functions: undefined,
    };
    // The age and the 100 people.
    expect(
      kept([entityRule('node', SHARE, 'GREATER_THAN', 197)], 'OR', counted)
        .nodes,
    ).toEqual(['person-98', 'person-99']);
    expect(countOf).toHaveBeenCalledTimes(1);
  });
});

describe('rules about functions', () => {
  const NODE_NUMBER = testId('stage node number');
  const OLDER_THAN_EGO = testId('stage older than the participant');
  const NESTED = testId('stage node number doubled');
  const SINCE_NEXT = testId('stage since next');
  const STAGE_COUNT = testId('stage people');
  const EGO_YEARS = testId('stage years of the participant');
  const functions: Functions = {
    [NODE_NUMBER]: { function: 'nodeNumber', about: 'node' },
    [NESTED]: {
      function: 'multiply',
      values: [named(functionName(NODE_NUMBER)), { number: 2 }],
    },
    [OLDER_THAN_EGO]: {
      function: 'subtract',
      from: named(attributeName('node', AGE)),
      subtract: named(attributeName('ego', EGO_AGE)),
    },
    [SINCE_NEXT]: {
      function: 'add',
      values: [named(attributeName('edge', SINCE)), { number: 1 }],
    },
    [STAGE_COUNT]: { function: 'numberOfNodes', nodeType: PERSON },
    [EGO_YEARS]: {
      function: 'yearsSince',
      date: named(attributeName('ego', EGO_BORN)),
    },
  };
  const withFunctions = readsOf(network, codebook, functions);
  const born = (date: string) =>
    readsOf(
      { ...network, ego: { _uid: 'ego', attributes: { [EGO_BORN]: date } } },
      codebook,
      functions,
      '2026-12-24',
    );

  it('keep the nodes, of any type, that a function about the node matches', () => {
    // Each type has a first node.
    expect(
      kept([functionRule(NODE_NUMBER, 'EXACTLY', 1)], 'OR', withFunctions),
    ).toEqual({ nodes: ['ada', 'park'], edges: [] });
    expect(
      kept([functionRule(NESTED, 'EXACTLY', 4)], 'OR', withFunctions).nodes,
    ).toEqual(['ben']);
    expect(
      kept(
        [functionRule(OLDER_THAN_EGO, 'GREATER_THAN', 0)],
        'OR',
        withFunctions,
      ).nodes,
    ).toEqual(['ada', 'cat']);
    // The place has no age, so there is no result.
    expect(
      kept([functionRule(OLDER_THAN_EGO, 'NOT_EXISTS')], 'OR', withFunctions)
        .nodes,
    ).toEqual(['park']);
  });

  it('keep the edges, of any type, that a function about the edge matches, with their ends', () => {
    expect(
      kept([functionRule(SINCE_NEXT, 'EXACTLY', 10)], 'OR', withFunctions),
    ).toEqual({
      nodes: ['ben', 'cat', 'park'],
      edges: ['ben-cat', 'cat-park'],
    });
  });

  it('keep or drop the whole network where the function reads no node and no edge', () => {
    expect(
      kept([functionRule(STAGE_COUNT, 'EXACTLY', 3)], 'OR', withFunctions),
    ).toEqual(EVERYTHING);
    expect(
      kept([functionRule(STAGE_COUNT, 'EXACTLY', 4)], 'OR', withFunctions),
    ).toEqual(NOTHING);
  });

  it('match nothing but "has no answer" where the stage does not declare the function', () => {
    expect(met([functionRule(STAGE_COUNT, 'EXACTLY', 3)])).toBe(false);
    expect(met([functionRule(STAGE_COUNT, 'NOT_EXISTS')])).toBe(true);
  });

  it('give a node its place in the whole network, whatever order a filter returns the nodes in', () => {
    const EXISTING_ORDER = testId('stage existing order');
    const withOrder = readsOf(network, codebook, {
      ...functions,
      [EXISTING_ORDER]: { function: 'existingOrder', about: 'node' },
    });
    // The first rule finds the people added later, so they come first.
    const { nodes } = filter(
      {
        join: 'OR',
        rules: [
          functionRule(NODE_NUMBER, 'GREATER_THAN', 1),
          functionRule(NODE_NUMBER, 'EXACTLY', 1),
        ],
      },
      withOrder,
    )(network);
    const placeOf = (of: NcNode) => {
      const reading = functionReading(
        EXISTING_ORDER,
        { entity: 'node', of },
        withOrder,
      );
      return reading.missing ? undefined : reading.value;
    };
    const inNetwork = network.nodes.map(({ _uid }) => _uid);
    expect(nodes.map(({ _uid }) => _uid)).not.toEqual(inNetwork);
    expect(nodes.map(placeOf)).toEqual(
      nodes.map(({ _uid }) => inNetwork.indexOf(_uid) + 1),
    );
  });

  it('are asked once in skip logic, by the date that the interview gives', () => {
    const adult = [functionRule(EGO_YEARS, 'GREATER_THAN_OR_EQUAL', 18)];
    expect(met(adult, 'AND', born('2008-12-24'))).toBe(true);
    expect(met(adult, 'AND', born('2008-12-25'))).toBe(false);
  });

  it('ask whether there is a result, not whether an entity type is absent', () => {
    const noAge = [functionRule(EGO_YEARS, 'NOT_EXISTS')];
    const nobody = (from: RuleReads): RuleReads =>
      readsOf(
        { ...from.interview.network, nodes: [], edges: [] },
        codebook,
        functions,
      );
    expect(met(noAge, 'AND', withFunctions)).toBe(true);
    // An absent type is absent from a network with no nodes, but this value is
    // there.
    expect(met(noAge, 'AND', nobody(born('1990-01-01')))).toBe(false);
    expect(
      met(
        [interviewRule(SIZE, 'NOT_EXISTS')],
        'AND',
        nobody(born('1990-01-01')),
      ),
    ).toBe(false);
  });
});

describe('skip logic with rules about dynamic attributes', () => {
  it('asks each owner', () => {
    expect(met([entityRule('node', SHARE, 'EXACTLY', 15)])).toBe(true);
    expect(met([entityRule('node', SHARE, 'EXACTLY', 12)])).toBe(false);
    expect(met([entityRule('edge', YEARS, 'EXACTLY', 9)])).toBe(true);
    expect(met([entityRule('edge', YEARS, 'EXACTLY', 4)])).toBe(false);
    expect(met([entityRule('ego', EGO_NEXT, 'EXACTLY', 31)])).toBe(true);
    expect(met([entityRule('ego', EGO_NEXT, 'EXACTLY', 30)])).toBe(false);
    expect(met([interviewRule(SIZE_GROUP, 'EXACTLY', ['large'])])).toBe(true);
    expect(met([interviewRule(SIZE_GROUP, 'EXACTLY', ['small'])])).toBe(false);
  });

  it('needs one and the same node to match every rule about nodes under AND', () => {
    const nameIs = (name: string) => [
      entityRule('node', NAME, 'EXACTLY', name),
      entityRule('node', ADULT, 'EXACTLY', false),
    ];
    expect(met(nameIs('Benjamin'), 'AND')).toBe(true);
    // One person is called Adaline and another is not an adult.
    expect(met(nameIs('Adaline'), 'AND')).toBe(false);
    expect(met(nameIs('Adaline'), 'OR')).toBe(true);
  });

  it('decides whether the stage is skipped', () => {
    const large = { rules: [interviewRule(SIZE, 'GREATER_THAN', 2)] };
    expect(isStageSkipped({ action: 'SKIP', filter: large }, reads)).toBe(true);
    expect(isStageSkipped({ action: 'SHOW', filter: large }, reads)).toBe(
      false,
    );
  });
});

describe('a rule about text that has no value', () => {
  const INITIALS = testId('stage initials');
  const functions: Functions = {
    [INITIALS]: {
      function: 'initials',
      from: named(attributeName('node', NAME)),
    },
  };
  const dee = node('dee', PERSON);
  const people: NcNetwork = { ...network, nodes: [ben, dee], edges: [] };
  const from = readsOf(people, codebook, functions);
  // The word "undefined" matches it, and Ben's values do not.
  const PATTERN = 'fine';

  it.each<
    [string, (operator: FilterOperator, value?: FilterValue) => FilterRule]
  >([
    ['an ordinary attribute', (...args) => entityRule('node', NAME, ...args)],
    [
      'a Text dynamic attribute',
      (...args) => entityRule('node', NICKNAME, ...args),
    ],
    ['a text function', (...args) => functionRule(INITIALS, ...args)],
  ])('finds that it contains nothing, for %s', (_name, rule) => {
    const contains = [rule('CONTAINS', PATTERN)];
    const doesNotContain = [rule('DOES_NOT_CONTAIN', PATTERN)];

    expect(kept([rule('NOT_EXISTS')], 'OR', from).nodes).toEqual(['dee']);
    expect(kept(contains, 'OR', from).nodes).toEqual([]);
    expect(kept(doesNotContain, 'OR', from).nodes).toEqual(['ben', 'dee']);

    // Skip logic asks whether any node matches, so this node is alone.
    const alone = readsOf({ ...people, nodes: [dee] }, codebook, functions);
    expect(met(contains, 'OR', alone)).toBe(false);
    expect(met(doesNotContain, 'OR', alone)).toBe(true);

    const sources = stageSourcesOf(from, {
      attributes: { node: dee.attributes },
      ids: { node: 'dee' },
      types: { node: PERSON },
    });
    expect(holds({ about: 'node', rules: contains }, sources)).toBe(false);
    expect(holds({ about: 'node', rules: doesNotContain }, sources)).toBe(true);
  });
});

describe('a side panel with rules about dynamic attributes', () => {
  const NODE_NUMBER = testId('stage node number');
  const panelReads = readsOf(network, codebook, {
    [NODE_NUMBER]: { function: 'nodeNumber', about: 'node' },
  });
  const listed = (rule: FilterRule) =>
    networkPanelNodes(
      // Ada is on the prompt already, and the panel lists only people.
      {
        nodes: [{ ...ada, promptIDs: ['prompt'] }, ben, cat],
        edges: network.edges,
      },
      'prompt',
      { rules: [rule] },
      panelReads,
    ).map(({ _uid }) => _uid);

  it('reads the whole interview, though it can list only some of the people', () => {
    expect(listed(interviewRule(SIZE, 'EXACTLY', 3))).toEqual(['ben', 'cat']);
    expect(listed(interviewRule(SIZE, 'EXACTLY', 2))).toEqual([]);
    expect(listed(functionRule(NODE_NUMBER, 'EXACTLY', 2))).toEqual(['ben']);
    expect(listed(entityRule('ego', EGO_NEXT, 'EXACTLY', 31))).toEqual([
      'ben',
      'cat',
    ]);
  });

  it('compares the dynamic attributes of each person', () => {
    expect(listed(entityRule('node', ADULT, 'EXACTLY', true))).toEqual(['cat']);
  });
});

describe('a rule about a dynamic attribute that shows an encrypted answer', () => {
  it('finds that the answer exists, and never compares what is stored', () => {
    expect(kept([entityRule('node', SECRET_COPY, 'EXISTS')]).nodes).toEqual([
      'ada',
    ]);
    expect(kept([entityRule('node', SECRET_COPY, 'NOT_EXISTS')]).nodes).toEqual(
      ['ben', 'cat'],
    );
    expect(
      kept([entityRule('node', SECRET_COPY, 'EXACTLY', [12, 34])]).nodes,
    ).toEqual([]);
  });

  it('finds an answer to be encrypted by its record, whatever the codebook says', () => {
    const reading = (extra: Partial<NcNode>) =>
      dynamicAttributeReading(
        {
          entity: 'node',
          of: node('dee', PERSON, { [NAME]: [1, 2] }, extra),
        },
        NICKNAME,
        reads.interview,
      );
    expect(
      reading({ _secureAttributes: { [NAME]: { iv: [5] } } }),
    ).toMatchObject({
      missing: false,
      value: undefined,
      encrypted: { waitingFor: [{ variableId: NAME }] },
    });
    // Without a record, it is only an answer that is not text.
    expect(reading({})).not.toHaveProperty('encrypted');
  });
});

describe('the value of a dynamic attribute', () => {
  const role = (entity: AttributeDynamicValueRole, id: string) =>
    ({ kind: 'dynamicAttribute', role: entity, id }) as const;
  const cases: readonly Readonly<{
    name: string;
    subject: RuleSubject;
    id: string;
    path: Parameters<typeof readDynamicValue>[0];
    rule: (operator: FilterOperator, value?: FilterValue) => FilterRule;
    value: string | number | boolean | string[];
    other: string | number | boolean | string[];
  }>[] = [
    {
      name: 'a Text attribute of a node',
      subject: { entity: 'node', of: ben },
      id: NICKNAME,
      path: role('node', NICKNAME),
      rule: (...args) => entityRule('node', NICKNAME, ...args),
      value: 'Ben',
      other: 'Benjamin',
    },
    {
      name: 'a Number attribute of a node',
      subject: { entity: 'node', of: ben },
      id: SHARE,
      path: role('node', SHARE),
      rule: (...args) => entityRule('node', SHARE, ...args),
      value: 15,
      other: 12,
    },
    {
      name: 'a Boolean attribute of a node',
      subject: { entity: 'node', of: ben },
      id: ADULT,
      path: role('node', ADULT),
      rule: (...args) => entityRule('node', ADULT, ...args),
      value: false,
      other: true,
    },
    {
      name: 'an attribute of an edge',
      subject: { entity: 'edge', of: adaKnowsBen },
      id: YEARS,
      path: role('edge', YEARS),
      rule: (...args) => entityRule('edge', YEARS, ...args),
      value: 3,
      other: 4,
    },
    {
      name: 'an attribute of the participant',
      subject: { entity: 'ego' },
      id: EGO_NEXT,
      path: role('ego', EGO_NEXT),
      rule: (...args) => entityRule('ego', EGO_NEXT, ...args),
      value: 31,
      other: 30,
    },
    {
      name: 'a Categorical attribute of the interview',
      subject: { entity: 'interview' },
      id: SIZE_GROUP,
      path: { kind: 'interviewDynamicAttribute', id: SIZE_GROUP },
      rule: (...args) => interviewRule(SIZE_GROUP, ...args),
      value: ['large'],
      other: ['small'],
    },
  ];

  it.each(cases)(
    'is the same everywhere, for $name',
    ({ subject, id, path, rule, value, other }) => {
      // Skip logic asks any edge, so an edge is alone.
      const only: NcNetwork = {
        ...network,
        edges: subject.entity === 'edge' ? [subject.of] : network.edges,
      };
      const from = readsOf(only, codebook);
      expect(
        valueOf(dynamicAttributeReading(subject, id, from.interview)),
      ).toEqual(value);

      // As a stage reads it, for its text and its conditions.
      const sources = stageSourcesOf(
        from,
        subject.entity === 'node' || subject.entity === 'edge'
          ? {
              attributes: { [subject.entity]: subject.of.attributes },
              ids: { [subject.entity]: subject.of._uid },
              types: { [subject.entity]: subject.of.type },
            }
          : {},
      );
      expect(valueOf(readDynamicValue(path, sources))).toEqual(value);
      for (const locale of ['en', 'es']) {
        expect(
          logicInputsFor(sources, locale).valueOf(dynamicValueNameFor(path)),
        ).toMatchObject({ value });
      }

      for (const [compared, matches] of [
        [value, true],
        [other, false],
      ] as const) {
        const rules = [rule('EXACTLY', compared)];
        const about =
          subject.entity === 'node' || subject.entity === 'edge'
            ? { about: subject.entity }
            : {};
        expect(holds({ ...about, rules }, sources)).toBe(matches);
        expect(
          isStageSkipped({ action: 'SKIP', filter: { rules } }, from),
        ).toBe(
          // Another person may match in skip logic, which asks any of them.
          matches || (subject.entity === 'node' && id === ADULT),
        );
        const { nodes, edges } = filter({ rules }, from)(only);
        const found =
          subject.entity === 'edge'
            ? edges.includes(subject.of)
            : nodes.includes(ben);
        expect(found).toBe(matches);
      }
    },
  );
});
