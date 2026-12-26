import { describe, expect, it } from 'vitest';

import {
  testId,
  testTypeId,
  testVariableId,
} from '../../../__tests__/testIds.ts';
import {
  attributeName,
  conditionName,
  dynamicAttributeName,
  functionName,
  interviewDynamicAttributeName,
} from '../../../testing/fixtures.ts';
import type { StructuralCodebook } from '../codebook/codebook.ts';
import type { DefinitionOwner } from '../codebook/owners.ts';
import {
  definitionMayRead,
  type DefinitionRead,
  definitionReads,
  type DefinitionRef,
  dynamicAttributeReadsEncrypted,
  dynamicAttributesReading,
  findDefinitionCycles,
  labelRef,
  readsReachedFrom,
  ruleAttributeEncrypted,
} from '../definition-graph.ts';
import { valueNamesIn } from '../definition-names.ts';
import type {
  CodebookDynamicAttribute,
  CodebookDynamicAttributes,
} from '../dynamic-attributes.ts';
import { dynamicValueNameFor } from '../dynamic-value-names.ts';
import { type FilterRule, filterRuleSchema } from '../filters/filter.ts';
import type { Functions } from '../functions.ts';

const PERSON = testTypeId('person');
const PLACE = testTypeId('place');
const KNOWS = testTypeId('knows');
const NAME = testVariableId('name');
const AGE = testVariableId('age');
const BORN = testVariableId('born');
const SECRET = testVariableId('secret');
const CLOSENESS = testVariableId('closeness');
const EGO_AGE = testVariableId('ego-age');
const MAP = testVariableId('map');

const node: DefinitionOwner = { entity: 'node', type: PERSON };
const edge: DefinitionOwner = { entity: 'edge', type: KNOWS };
const ego: DefinitionOwner = { entity: 'ego' };
const interview: DefinitionOwner = { entity: 'interview' };

const attributeOf = (owner: DefinitionOwner, label: string): DefinitionRef => ({
  owner,
  kind: 'dynamicAttribute',
  id: testId(label),
});
const functionOf = (owner: DefinitionOwner, label: string): DefinitionRef => ({
  owner,
  kind: 'function',
  id: testId(label),
});

const own = (role: 'node' | 'edge' | 'ego', label: string) =>
  dynamicAttributeName(role, testId(label));
const ofInterview = (label: string) =>
  interviewDynamicAttributeName(testId(label));
const result = (label: string) => functionName(testId(label));
const condition = (label: string) => conditionName(testId(label));

const number = (name: string, value: string): CodebookDynamicAttribute => ({
  name,
  type: 'number',
  value: { value },
});
const boolean = (name: string, label: string): CodebookDynamicAttribute => ({
  name,
  type: 'boolean',
  conditionId: testId(label),
});
const attributes = (
  definitions: Readonly<Record<string, CodebookDynamicAttribute>>,
): CodebookDynamicAttributes =>
  Object.fromEntries(
    Object.entries(definitions).map(([label, definition]) => [
      testId(label),
      definition,
    ]),
  );

/** The rule `type` of a condition, with an id of its own. */
const rule = (
  type: FilterRule['type'],
  options: Readonly<Record<string, unknown>>,
): FilterRule =>
  filterRuleSchema.parse({
    type,
    id: testId(`rule-${type}-${JSON.stringify(options)}`),
    options,
  });
const ABOVE = { operator: 'GREATER_THAN', value: 3 };
const exists = (type: 'node' | 'edge', entityType: string, attribute: string) =>
  rule(type, { type: entityType, attribute, operator: 'EXISTS' });
const above = (type: 'node' | 'edge', entityType: string, attribute: string) =>
  rule(type, { type: entityType, attribute, ...ABOVE });
const egoAbove = (attribute: string) => rule('ego', { attribute, ...ABOVE });
const interviewAbove = (label: string) =>
  rule('interview', { attribute: testId(label), ...ABOVE });
const functionAbove = (label: string) =>
  rule('function', { function: testId(label), ...ABOVE });

type OwnerParts = NonNullable<StructuralCodebook['interview']>;

/** A codebook of a person, a place, a "knows" edge, a participant and an interview. */
const codebookWith = ({
  person = {},
  knows = {},
  participant = {},
  interview: ofTheInterview = {},
}: Readonly<{
  person?: OwnerParts &
    Pick<
      NonNullable<StructuralCodebook['node']>[string],
      'label' | 'variables'
    >;
  knows?: OwnerParts;
  participant?: OwnerParts;
  interview?: OwnerParts;
}>): StructuralCodebook => ({
  node: {
    [PERSON]: {
      name: 'Person',
      variables: {
        [NAME]: { name: 'Name', type: 'text' },
        [AGE]: { name: 'Age', type: 'number' },
        [BORN]: { name: 'Born', type: 'datetime' },
        [SECRET]: { name: 'Secret', type: 'number', encrypted: true },
      },
      ...person,
    },
    [PLACE]: { name: 'Place' },
  },
  edge: {
    [KNOWS]: {
      name: 'Knows',
      variables: { [CLOSENESS]: { name: 'Closeness', type: 'number' } },
      ...knows,
    },
  },
  ego: {
    variables: { [EGO_AGE]: { name: 'Age', type: 'number' } },
    ...participant,
  },
  layouts: { [MAP]: { name: 'Map' } },
  interview: ofTheInterview,
});

/** What was read, without where and how. */
const what = (reads: readonly DefinitionRead[]) =>
  reads.map(({ path: _path, presenceOnly: _presenceOnly, ...read }) => read);

describe('valueNamesIn', () => {
  it('gives each name once, and the condition of every case', () => {
    const definition: CodebookDynamicAttribute = {
      name: 'Size',
      type: 'number',
      value: {
        cases: [
          {
            conditionId: testId('a'),
            when: 'met',
            value: { value: attributeName('node', AGE) },
          },
          { conditionId: testId('b'), when: 'notMet', value: { number: 0 } },
          {
            conditionId: testId('a'),
            when: 'notMet',
            value: { value: attributeName('node', AGE) },
          },
        ],
        otherwise: { value: ofInterview('size') },
      },
    };
    expect(valueNamesIn(definition)).toEqual([
      condition('a'),
      attributeName('node', AGE),
      condition('b'),
      ofInterview('size'),
    ]);
  });

  it('gives the names in a Boolean, a fixed value, a categorical and a Label', () => {
    expect(valueNamesIn(boolean('Adult', 'a'))).toEqual([condition('a')]);
    expect(
      valueNamesIn({ name: 'One', type: 'number', value: { number: 1 } }),
    ).toEqual([]);
    expect(
      valueNamesIn({
        name: 'Group',
        type: 'categorical',
        options: [],
        value: {
          cases: [
            {
              conditionId: testId('a'),
              when: 'met',
              value: { option: testId('x') },
            },
          ],
        },
      }),
    ).toEqual([condition('a')]);
    expect(
      valueNamesIn({
        en: `{${condition('a')}, select, true {{${attributeName('node', NAME)}}} other {x}}`,
        fr: `{${result('f')}}`,
      }),
    ).toEqual([condition('a'), attributeName('node', NAME), result('f')]);
  });
});

describe('definitionReads', () => {
  it('reads the answers and definitions that a definition names, with where each is', () => {
    const codebook = codebookWith({
      person: {
        dynamicAttributes: attributes({
          size: {
            name: 'Size',
            type: 'number',
            value: {
              cases: [
                {
                  conditionId: testId('older'),
                  when: 'met',
                  value: { value: own('node', 'double') },
                },
              ],
              otherwise: { value: ofInterview('total') },
            },
          },
        }),
        conditions: {
          [testId('older')]: {
            rules: [exists('node', PERSON, NAME), above('node', PERSON, AGE)],
          },
        },
      },
    });
    const at = ['node', PERSON, 'dynamicAttributes', testId('size'), 'value'];
    const rules = ['node', PERSON, 'conditions', testId('older'), 'rules'];
    const subject = { entity: 'node', type: PERSON };
    expect(definitionReads(codebook, attributeOf(node, 'size'))).toEqual([
      {
        kind: 'attribute',
        subject,
        id: NAME,
        path: [...rules, 0],
        presenceOnly: true,
      },
      {
        kind: 'attribute',
        subject,
        id: AGE,
        path: [...rules, 1],
        presenceOnly: false,
      },
      {
        kind: 'definition',
        ref: attributeOf(node, 'double'),
        path: [...at, 'cases', 0, 'value', 'value'],
        presenceOnly: false,
      },
      {
        kind: 'definition',
        ref: attributeOf(interview, 'total'),
        path: [...at, 'otherwise', 'value'],
        presenceOnly: false,
      },
    ]);
  });

  it('reads what the rules of a condition compare, whichever owner has it', () => {
    const codebook = codebookWith({
      person: {
        dynamicAttributes: attributes({ close: boolean('Close', 'rules') }),
        conditions: {
          [testId('rules')]: {
            rules: [
              rule('function', {
                function: testId('edges'),
                operator: 'MOST',
              }),
              rule('edge', { type: KNOWS, operator: 'EXISTS' }),
              above('edge', KNOWS, CLOSENESS),
              egoAbove(testId('years')),
              interviewAbove('total'),
              functionAbove('letters'),
            ],
          },
        },
      },
      knows: {
        dynamicAttributes: attributes({ strong: boolean('Strong', 'rule') }),
        conditions: {
          [testId('rule')]: { rules: [above('edge', KNOWS, CLOSENESS)] },
        },
      },
      participant: {
        dynamicAttributes: attributes({
          years: number('Years', attributeName('ego', EGO_AGE)),
        }),
      },
      interview: {
        dynamicAttributes: attributes({
          total: { name: 'Total', type: 'number', value: { number: 1 } },
        }),
      },
    });
    const closeness = {
      kind: 'attribute',
      subject: { entity: 'edge', type: KNOWS },
      id: CLOSENESS,
    };
    expect(what(definitionReads(codebook, attributeOf(node, 'close')))).toEqual(
      [
        { kind: 'definition', ref: functionOf(node, 'edges') },
        { kind: 'edges', type: KNOWS },
        { kind: 'edges', type: KNOWS },
        closeness,
        { kind: 'definition', ref: attributeOf(ego, 'years') },
        { kind: 'definition', ref: attributeOf(interview, 'total') },
        { kind: 'definition', ref: functionOf(node, 'letters') },
      ],
    );
    // The rules of an edge type compare the edge itself, not a node's edges.
    expect(
      what(definitionReads(codebook, attributeOf(edge, 'strong'))),
    ).toEqual([closeness]);
    expect(what(definitionReads(codebook, attributeOf(ego, 'years')))).toEqual([
      { kind: 'attribute', subject: { entity: 'ego' }, id: EGO_AGE },
    ]);
  });

  it('reads the parameters of a function, and what the function itself looks at', () => {
    const functions: Functions = {
      [testId('years')]: {
        function: 'yearsSince',
        date: { value: attributeName('node', BORN) },
      },
      [testId('fixed-years')]: {
        function: 'yearsSince',
        date: { date: '2000-01-01' },
      },
      [testId('count')]: { function: 'numberOfNodes', nodeType: PLACE },
      [testId('edges')]: { function: 'numberOfEdges', about: 'node' },
      [testId('knows')]: {
        function: 'numberOfEdges',
        about: 'node',
        edgeType: KNOWS,
      },
      [testId('find')]: {
        function: 'findAttribute',
        about: 'node',
        search: { text: 'nam' },
      },
      [testId('sum')]: {
        function: 'add',
        values: [
          { number: 1 },
          { value: result('years') },
          { value: attributeName('node', AGE) },
        ],
      },
    };
    const NICKNAME = testVariableId('nickname');
    const codebook = codebookWith({
      person: {
        functions,
        variables: {
          [NAME]: { name: 'Name', type: 'text' },
          [NICKNAME]: { name: 'Pet word', type: 'text' },
          [AGE]: { name: 'Age', type: 'number' },
        },
      },
    });
    const readsOf = (label: string) =>
      what(definitionReads(codebook, functionOf(node, label)));
    const attribute = (id: string) => ({
      kind: 'attribute',
      subject: { entity: 'node', type: PERSON },
      id,
    });
    expect(readsOf('years')).toEqual([attribute(BORN), { kind: 'today' }]);
    expect(readsOf('fixed-years')).toEqual([{ kind: 'today' }]);
    expect(readsOf('count')).toEqual([{ kind: 'nodeCount', type: PLACE }]);
    expect(readsOf('edges')).toEqual([{ kind: 'edges' }]);
    expect(readsOf('knows')).toEqual([{ kind: 'edges', type: KNOWS }]);
    expect(readsOf('find')).toEqual([attribute(NAME)]);
    expect(readsOf('sum')).toEqual([
      { kind: 'definition', ref: functionOf(node, 'years') },
      attribute(AGE),
    ]);
    expect(
      definitionReads(codebook, functionOf(node, 'sum')).map(
        ({ path }) => path,
      ),
    ).toEqual([
      ['node', PERSON, 'functions', testId('sum'), 'values', 1, 'value'],
      ['node', PERSON, 'functions', testId('sum'), 'values', 2, 'value'],
    ]);
  });

  it('reads a layout that a rule compares as an attribute of the node', () => {
    const codebook = codebookWith({
      person: {
        dynamicAttributes: attributes({ placed: boolean('Placed', 'on-map') }),
        conditions: {
          [testId('on-map')]: { rules: [exists('node', PERSON, MAP)] },
        },
      },
    });
    expect(
      what(definitionReads(codebook, attributeOf(node, 'placed'))),
    ).toEqual([
      { kind: 'attribute', subject: { entity: 'node', type: PERSON }, id: MAP },
    ]);
  });

  it('reads nothing by a name of an entity that is not its owner', () => {
    const foreign = [attributeName('ego', EGO_AGE), own('ego', 'years')];
    const codebook = codebookWith({
      person: {
        dynamicAttributes: attributes({
          attribute: number('Attribute', attributeName('ego', EGO_AGE)),
          dynamic: number('Dynamic', own('ego', 'years')),
        }),
        label: { en: foreign.map((name) => `{${name}}`).join(' ') },
      },
    });
    for (const ref of [
      attributeOf(node, 'attribute'),
      attributeOf(node, 'dynamic'),
      labelRef(PERSON),
    ]) {
      expect(definitionReads(codebook, ref)).toEqual([]);
    }
  });

  it('reads a Label, and nothing for a definition that does not exist', () => {
    const codebook = codebookWith({
      person: {
        label: {
          en: `{${attributeName('node', NAME)}} {${own('node', 'size')}}`,
        },
      },
    });
    expect(what(definitionReads(codebook, labelRef(PERSON)))).toEqual([
      {
        kind: 'attribute',
        subject: { entity: 'node', type: PERSON },
        id: NAME,
      },
      { kind: 'definition', ref: attributeOf(node, 'size') },
    ]);
    for (const ref of [
      labelRef(PLACE),
      labelRef(testTypeId('gone')),
      attributeOf(node, 'gone'),
      functionOf(interview, 'gone'),
    ]) {
      expect(definitionReads(codebook, ref)).toEqual([]);
    }
  });
});

describe('readsReachedFrom', () => {
  /**
   * `presence` only tests whether `size` has a value, and `size` reads the
   * age; `value` reads `size` itself.
   */
  const codebook = codebookWith({
    person: {
      dynamicAttributes: attributes({
        presence: boolean('Presence', 'has-size'),
        value: number('Value', own('node', 'size')),
        size: number('Size', result('sum')),
      }),
      conditions: {
        [testId('has-size')]: {
          rules: [exists('node', PERSON, testId('size'))],
        },
      },
      functions: {
        [testId('sum')]: {
          function: 'add',
          values: [{ value: attributeName('node', SECRET) }, { number: 1 }],
        },
      },
    },
  });
  const reached = (...labels: string[]) =>
    readsReachedFrom(
      codebook,
      labels.flatMap((label) =>
        definitionReads(codebook, attributeOf(node, label)),
      ),
    ).map((read) => ({
      reads:
        read.kind === 'definition'
          ? read.ref.id
          : read.kind === 'attribute'
            ? read.id
            : read.kind,
      presenceOnly: read.presenceOnly,
    }));

  it('follows definitions at any depth, and lists each value once', () => {
    const each = [testId('size'), testId('sum'), SECRET].map((reads) => ({
      reads,
      presenceOnly: false,
    }));
    expect(reached('value')).toEqual(each);
    expect(reached('value', 'value')).toEqual(each);
  });

  it('has only presence below a test of presence, unless the value is also read', () => {
    const each = (presenceOnly: boolean) =>
      [testId('size'), testId('sum'), SECRET].map((reads) => ({
        reads,
        presenceOnly,
      }));
    expect(reached('presence')).toEqual(each(true));
    expect(reached('presence', 'value')).toEqual(each(false));
    expect(reached('value', 'presence')).toEqual(each(false));
  });

  it('ends at a definition that reads itself', () => {
    const cyclic = codebookWith({
      person: {
        dynamicAttributes: attributes({ a: number('A', own('node', 'a')) }),
      },
    });
    expect(
      readsReachedFrom(cyclic, definitionReads(cyclic, attributeOf(node, 'a'))),
    ).toHaveLength(1);
  });

  it('tells which definitions read an encrypted answer, and not only whether there is one', () => {
    const encrypted = (label: string) =>
      dynamicAttributeReadsEncrypted(codebook, attributeOf(node, label));
    expect(encrypted('value')).toBe(true);
    expect(encrypted('size')).toBe(true);
    expect(encrypted('presence')).toBe(false);
    const compared = (attribute: string) =>
      ruleAttributeEncrypted(
        codebook,
        filterRuleSchema.parse(exists('node', PERSON, attribute)),
      );
    expect(compared(SECRET)).toBe(true);
    expect(compared(testId('size'))).toBe(true);
    expect(compared(testId('presence'))).toBe(false);
    expect(compared(AGE)).toBe(false);
    expect(compared(MAP)).toBe(false);
    expect(compared(testId('gone'))).toBe(false);
  });
});

describe('dynamicAttributesReading', () => {
  it('finds those that read the interview ID, and not those that read the name of the protocol', () => {
    const codebook = codebookWith({
      interview: {
        dynamicAttributes: attributes({
          shown: {
            name: 'Shown',
            type: 'text',
            value: { value: 'interviewId' },
          },
          through: {
            name: 'Through',
            type: 'text',
            value: { value: ofInterview('shown') },
          },
          pilot: boolean('Pilot', 'is-pilot'),
          study: {
            name: 'Study',
            type: 'text',
            value: { value: 'protocolName' },
          },
        }),
        conditions: {
          [testId('is-pilot')]: {
            rules: [
              rule('contextual', {
                attribute: 'interviewId',
                operator: 'CONTAINS',
                value: '^pilot',
              }),
            ],
          },
        },
      },
    });
    expect(
      dynamicAttributesReading(
        codebook,
        ({ kind }) => kind === 'interviewId',
      ).map(({ definition }) => definition.name),
    ).toEqual(['Shown', 'Through', 'Pilot']);
  });

  it('names every dynamic attribute, of any owner, that makes a read', () => {
    const codebook = codebookWith({
      person: {
        dynamicAttributes: attributes({
          years: number('Years', result('years')),
          older: boolean('Older', 'older'),
          age: number('Age twice', attributeName('node', AGE)),
        }),
        functions: {
          [testId('years')]: {
            function: 'yearsSince',
            date: { value: attributeName('node', BORN) },
          },
        },
        conditions: {
          [testId('older')]: { rules: [interviewAbove('mean')] },
        },
      },
      interview: {
        dynamicAttributes: attributes({
          mean: number('Mean', result('since')),
        }),
        functions: {
          [testId('since')]: {
            function: 'yearsSince',
            date: { date: '2000-01-01' },
          },
        },
      },
    });
    expect(
      dynamicAttributesReading(codebook, (read) => read.kind === 'today').map(
        ({ owner, id }) => ({ owner, id }),
      ),
    ).toEqual([
      { owner: node, id: testId('years') },
      { owner: node, id: testId('older') },
      { owner: interview, id: testId('mean') },
    ]);
    expect(
      dynamicAttributesReading(
        codebook,
        (read) => read.kind === 'attribute' && read.id === AGE,
      ).map(({ definition }) => definition.name),
    ).toEqual(['Age twice']);
  });
});

describe('findDefinitionCycles', () => {
  const at = (owner: DefinitionOwner, label: string) => [
    ...Object.values(owner),
    'dynamicAttributes',
    testId(label),
  ];

  it('finds a dynamic attribute that reads itself', () => {
    expect(
      findDefinitionCycles(
        codebookWith({
          person: {
            dynamicAttributes: attributes({
              size: number('Size', own('node', 'size')),
            }),
          },
        }),
      ),
    ).toEqual([
      {
        path: at(node, 'size'),
        message: 'The dynamic attribute "Size" reads itself.',
      },
    ]);
  });

  it('finds two of one node type that read each other, once', () => {
    expect(
      findDefinitionCycles(
        codebookWith({
          person: {
            dynamicAttributes: attributes({
              other: number('Other', own('node', 'first')),
              first: number('First', own('node', 'second')),
              second: number('Second', own('node', 'first')),
            }),
          },
        }),
      ),
    ).toEqual([
      {
        path: at(node, 'first'),
        message: 'The dynamic attribute "First" reads itself through "Second".',
      },
    ]);
  });

  it('finds two of the interview that read each other', () => {
    expect(
      findDefinitionCycles(
        codebookWith({
          interview: {
            dynamicAttributes: attributes({
              first: number('First', ofInterview('second')),
              second: number('Second', ofInterview('first')),
            }),
          },
        }),
      ),
    ).toEqual([
      {
        path: at(interview, 'first'),
        message: 'The dynamic attribute "First" reads itself through "Second".',
      },
    ]);
  });

  it('finds a cycle through a condition, even one that only tests for a value', () => {
    for (const compares of [
      exists('node', PERSON, testId('large')),
      above('node', PERSON, testId('large')),
    ]) {
      expect(
        findDefinitionCycles(
          codebookWith({
            person: {
              dynamicAttributes: attributes({
                large: boolean('Large', 'is-large'),
              }),
              conditions: { [testId('is-large')]: { rules: [compares] } },
            },
          }),
        ),
      ).toEqual([
        {
          path: at(node, 'large'),
          message: 'The dynamic attribute "Large" reads itself.',
        },
      ]);
    }
  });

  it('finds a cycle through nested functions', () => {
    expect(
      findDefinitionCycles(
        codebookWith({
          participant: {
            dynamicAttributes: attributes({
              size: number('Size', result('outer')),
              half: number('Half', own('ego', 'size')),
            }),
            functions: {
              [testId('outer')]: {
                function: 'add',
                values: [{ number: 1 }, { value: result('inner') }],
              },
              [testId('inner')]: {
                function: 'divide',
                dividend: { value: own('ego', 'half') },
                divisor: { number: 2 },
              },
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: at(ego, 'size'),
        message: 'The dynamic attribute "Size" reads itself through "Half".',
      },
    ]);
  });

  it('finds a cycle through the Label', () => {
    const codebook = codebookWith({
      person: {
        label: { en: `{${own('node', 'short')}}` },
        dynamicAttributes: attributes({
          short: {
            name: 'Short',
            type: 'text',
            value: {
              value: dynamicValueNameFor({ kind: 'label', role: 'node' }),
            },
          },
        }),
      },
    });
    expect(findDefinitionCycles(codebook)).toEqual([
      {
        path: at(node, 'short'),
        message:
          'The dynamic attribute "Short" reads itself through the label of the node type "Person".',
      },
    ]);
    expect(
      findDefinitionCycles(
        codebookWith({
          person: {
            label: {
              en: `{${dynamicValueNameFor({ kind: 'label', role: 'node' })}}`,
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: ['node', PERSON, 'label'],
        message: 'The label of the node type "Person" reads itself.',
      },
    ]);
  });

  /** An edge type and a node type whose Boolean attributes test each other. */
  it('finds a cycle that crosses owners', () => {
    expect(
      findDefinitionCycles(
        codebookWith({
          person: {
            dynamicAttributes: attributes({
              popular: boolean('Popular', 'knows-strongly'),
            }),
            conditions: {
              [testId('knows-strongly')]: {
                rules: [above('edge', KNOWS, testId('strong'))],
              },
            },
          },
          knows: {
            dynamicAttributes: attributes({
              strong: number('Strong', ofInterview('mean')),
            }),
          },
          interview: {
            dynamicAttributes: attributes({ mean: boolean('Mean', 'any') }),
            conditions: {
              [testId('any')]: {
                rules: [above('node', PERSON, testId('popular'))],
              },
            },
          },
        }),
      ),
    ).toEqual([
      {
        path: at(node, 'popular'),
        message:
          'The dynamic attribute "Popular" reads itself through "Strong".',
      },
    ]);
  });

  it('accepts a long chain from a node to the interview', () => {
    const codebook = codebookWith({
      person: {
        dynamicAttributes: attributes({
          a: number('A', own('node', 'b')),
          b: number('B', result('from-b')),
          c: boolean('C', 'reads-first'),
          both: number('Both', own('node', 'b')),
        }),
        functions: {
          [testId('from-b')]: {
            function: 'add',
            values: [
              { value: ofInterview('first') },
              { value: ofInterview('second') },
            ],
          },
        },
        conditions: {
          [testId('reads-first')]: { rules: [interviewAbove('first')] },
        },
      },
      interview: {
        dynamicAttributes: attributes({
          first: number('First', ofInterview('second')),
          second: number('Second', result('count')),
        }),
        functions: {
          [testId('count')]: { function: 'numberOfNodes', nodeType: PERSON },
        },
      },
    });
    expect(findDefinitionCycles(codebook)).toEqual([]);
    expect(
      readsReachedFrom(
        codebook,
        definitionReads(codebook, attributeOf(node, 'a')),
      ).some((read) => read.kind === 'nodeCount'),
    ).toBe(true);
  });

  it('leaves functions that read only each other to the check of the functions', () => {
    expect(
      findDefinitionCycles(
        codebookWith({
          person: {
            dynamicAttributes: attributes({ a: number('A', result('x')) }),
            functions: {
              [testId('x')]: {
                function: 'initials',
                from: { value: result('x') },
              },
            },
          },
        }),
      ),
    ).toEqual([]);
  });
});

describe('definitionMayRead', () => {
  it('refuses a definition itself, and one that already reads it', () => {
    const codebook = codebookWith({
      person: {
        dynamicAttributes: attributes({
          a: number('A', own('node', 'b')),
          b: number('B', result('f')),
          c: { name: 'C', type: 'number', value: { number: 1 } },
        }),
        functions: {
          [testId('f')]: {
            function: 'add',
            values: [{ value: own('node', 'c') }, { number: 1 }],
          },
        },
      },
    });
    const may = (from: string, to: string) =>
      definitionMayRead(
        codebook,
        attributeOf(node, from),
        attributeOf(node, to),
      );
    expect(may('a', 'a')).toBe(false);
    expect(may('c', 'a')).toBe(false);
    expect(may('c', 'b')).toBe(false);
    expect(may('a', 'c')).toBe(true);
    expect(
      definitionMayRead(
        codebook,
        functionOf(node, 'f'),
        attributeOf(node, 'b'),
      ),
    ).toBe(false);
  });
});
