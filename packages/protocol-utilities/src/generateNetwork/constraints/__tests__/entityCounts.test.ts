import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type LocalizedString,
  type Stage,
  type Variables,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../../__tests__/englishForms.ts';
import { testId } from '../../../__tests__/testId.ts';
import { generateNetwork } from '../../../generateNetwork.ts';
import { resolveGenerationConfig } from '../../config.ts';
import { buildEntityConstraints } from '../buildConstraints.ts';
import {
  nodeCountFor,
  type NodeConstraintsFor,
  requiredEntityCounts,
  stageAsksMadeUpPeople,
} from '../entityCounts.ts';
import { SyntheticDataConstraintError } from '../error.ts';

const config = resolveGenerationConfig({ today: '2026-07-27' });

const en = (text: string): LocalizedString => ({ 'en-US': text });

function nameGenerator(overrides: Record<string, unknown> = {}): Stage {
  return {
    id: 'stage-1',
    type: 'NameGenerator',
    label: en('Name generator'),
    subject: { entity: 'node', types: ['person'] },
    prompts: [{ id: 'p1', text: en('Name people') }],
    ...overrides,
  } as Stage;
}

function nodeAlterForm(nodeType: string, ...variables: string[]): Stage {
  return {
    id: 'stage-alter-form',
    type: 'AlterForm',
    label: 'About this person',
    subject: { entity: 'node', types: [nodeType] },
    form: {
      fields: variables.map((variable) => ({
        variable,
        prompt: 'Tell us about it',
      })),
    },
  } as unknown as Stage;
}

/**
 * An Alter Edge Form that asks `variable` of every edge of `edgeType`, so the
 * interview checks the variable's rules on each of them. A census answer is
 * given without a form, and no rule of an edge variable that no form asks is
 * checked.
 */
function edgeFormAsking(variable: string, edgeType = 'knows'): Stage {
  return {
    id: `stage-edge-form-${variable}`,
    type: 'AlterEdgeForm',
    label: 'About this tie',
    subject: { entity: 'edge', type: edgeType },
    form: {
      fields: [{ id: `field-${variable}`, variable, prompt: 'Tell us' }],
    },
  } as unknown as Stage;
}

/**
 * Asserts that every `knows` edge holds its own value of `variable`, and that
 * there are no more of them than the `values` it has: the generator creates
 * no more edges than the values left allow (`uniqueRoom`).
 */
function expectEdgesWithinValues(
  network: {
    edges: readonly {
      type: string;
      [entityAttributesProperty]: Record<string, VariableValue>;
    }[];
  },
  variable: string,
  values: number,
): void {
  const edges = network.edges.filter((edge) => edge.type === 'knows');
  const held = edges.map((edge) => edge[entityAttributesProperty][variable]);
  expect(edges.length).toBeLessThanOrEqual(values);
  expect(held.every((value) => value !== undefined && value !== null)).toBe(
    true,
  );
  expect(new Set(held.map((value) => JSON.stringify(value))).size).toBe(
    edges.length,
  );
}

/** Every variable whose count the roster tests read. */
const COUNTED = [
  'name',
  'age',
  'consented',
  'mirror',
  'nickname',
  'tags',
  'startYear',
  'endYear',
  'flag',
];

/**
 * `requiredEntityCounts`, with an Alter Form for people and one for
 * organizations after `stages`, asking every variable that the roster tests
 * count. A roster asks nothing, so the people that it adds are counted for a
 * variable only where a later form asks it of them.
 */
function countsAskedLater(
  stages: Stage[],
  ...rest: Parameters<typeof requiredEntityCounts> extends [
    Stage[],
    ...infer Rest,
  ]
    ? Rest
    : never
): ReturnType<typeof requiredEntityCounts> {
  return requiredEntityCounts(
    [
      ...stages,
      nodeAlterForm('person', ...COUNTED),
      nodeAlterForm('organization', ...COUNTED),
    ],
    ...rest,
  );
}

function filteredNodeAlterForm(
  filtered: string,
  ...variables: string[]
): Stage {
  return {
    ...nodeAlterForm('person', ...variables),
    filter: {
      join: 'AND',
      rules: [
        {
          id: 'node-rule-1',
          type: 'node',
          options: {
            type: 'person',
            attribute: filtered,
            operator: 'EXACTLY',
            value: 1,
          },
        },
      ],
    },
  } as unknown as Stage;
}

function networkComposer(overrides: Record<string, unknown> = {}): Stage {
  return {
    id: 'stage-composer',
    type: 'NetworkComposer',
    label: 'Compose',
    nodes: [
      {
        id: 'n1',
        subject: { entity: 'node', type: 'person' },
        label: { en: 'Person' },
        quickAdd: 'name',
      },
    ],
    layout: 'layout',
    background: { circles: true },
    edges: [
      {
        id: 'e1',
        subject: { entity: 'edge', type: 'knows' },
        label: { en: 'Connection' },
      },
    ],
    ...overrides,
  } as unknown as Stage;
}

describe('requiredEntityCounts', () => {
  it('counts nobody for a stage that declares no minimum, whatever the configured maximum', () => {
    // A participant may add nobody, so the interview can be completed with no
    // person holding a value (`requiredNodeCount`).
    const counts = requiredEntityCounts(
      [
        nameGenerator({
          form: {
            fields: [{ id: 'field-1', variable: 'name', prompt: 'Name?' }],
          },
        }),
      ],
      config,
    );
    expect(config.nodeCount.max).toBeGreaterThan(0);
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(0);
  });

  it('counts a stage at its minNodes, not its maxNodes', () => {
    const counts = requiredEntityCounts(
      [nameGenerator({ behaviours: { minNodes: 3, maxNodes: 20 } })],
      config,
    );
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(3);
  });

  it('counts nobody for a stage with skip logic when skip logic is respected', () => {
    const stage = nameGenerator({
      behaviours: { minNodes: 3, maxNodes: 3 },
      skipLogic: {
        action: 'SKIP',
        filter: { join: 'AND', rules: [] },
      },
    });
    expect(
      nodeCountFor(
        requiredEntityCounts([stage], config, undefined, undefined, true).node,
        'person',
        ['name'],
      ),
    ).toBe(0);
    expect(
      nodeCountFor(requiredEntityCounts([stage], config).node, 'person', [
        'name',
      ]),
    ).toBe(3);
  });

  it('counts a minNodes floor above the config maximum, as the generator does', () => {
    const counts = requiredEntityCounts(
      [nameGenerator({ behaviours: { minNodes: 20 } })],
      config,
    );
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(20);
  });

  it('sums across every stage producing the same node type', () => {
    const counts = requiredEntityCounts(
      [
        nameGenerator({ id: 'a', behaviours: { minNodes: 5, maxNodes: 9 } }),
        nameGenerator({ id: 'b', behaviours: { minNodes: 7, maxNodes: 9 } }),
      ],
      config,
    );
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(12);
  });

  it('counts creation-time writes per variable on a shared node type', () => {
    const first = nameGenerator({
      id: 'names',
      form: { fields: [{ id: 'field-1', variable: 'name', prompt: 'Name?' }] },
      behaviours: { minNodes: 5, maxNodes: 5 },
    });
    const second = nameGenerator({
      id: 'ages',
      form: { fields: [{ id: 'field-1', variable: 'age', prompt: 'Age?' }] },
      behaviours: { minNodes: 7, maxNodes: 7 },
    });

    const counts = requiredEntityCounts([first, second], config);

    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(5);
    expect(nodeCountFor(counts.node, 'person', ['age'])).toBe(7);
    expect(nodeCountFor(counts.node, 'person', ['isEgo'])).toBe(0);
  });

  it('counts no node for a value that a prompt gives', () => {
    const stage = nameGenerator({
      form: { fields: [{ id: 'field-1', variable: 'name', prompt: 'Name?' }] },
      prompts: [
        {
          id: 'p1',
          text: 'First prompt',
          additionalAttributes: [{ variable: 'firstFlag', value: true }],
        },
        {
          id: 'p2',
          text: 'Second prompt',
          additionalAttributes: [{ variable: 'secondFlag', value: true }],
        },
        {
          id: 'p3',
          text: 'Third prompt',
          additionalAttributes: [{ variable: 'thirdFlag', value: true }],
        },
      ],
      behaviours: { minNodes: 5, maxNodes: 5 },
    });

    const counts = requiredEntityCounts([stage], config);

    // Every prompt shares the form, so it asks `name` of every node the stage
    // creates. A prompt gives its flag without a form, so no node is counted
    // for it: the interview never checks a flag's rules.
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(5);
    expect(nodeCountFor(counts.node, 'person', ['firstFlag'])).toBe(0);
    expect(nodeCountFor(counts.node, 'person', ['secondFlag'])).toBe(0);
    expect(nodeCountFor(counts.node, 'person', ['thirdFlag'])).toBe(0);
  });

  it('counts nobody for a variable that only one prompt asks, since the participant may add everyone through another', () => {
    // A stage with no form: the first prompt gives a flag and asks nothing,
    // and the second declares nothing, so it is read as asking every variable
    // of the people that it adds. The stage's minimum is checked against all
    // of its people, so a participant may add both through the first prompt.
    const stage = nameGenerator({
      prompts: [
        {
          id: 'p1',
          text: 'First prompt',
          additionalAttributes: [{ variable: 'firstFlag', value: true }],
        },
        { id: 'p2', text: 'Second prompt' },
      ],
      behaviours: { minNodes: 2, maxNodes: 5 },
    });

    const counts = requiredEntityCounts([stage], config);

    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(0);
    expect(nodeCountFor(counts.node, 'person', ['firstFlag'])).toBe(0);
  });

  it('applies a later writer only to nodes that already exist', () => {
    const before = nameGenerator({
      id: 'before',
      form: { fields: [{ id: 'field-1', variable: 'name', prompt: 'Name?' }] },
      behaviours: { minNodes: 5, maxNodes: 5 },
    });
    const writeAge = nodeAlterForm('person', 'age');
    const after = nameGenerator({
      id: 'after',
      form: { fields: [{ id: 'field-1', variable: 'name', prompt: 'Name?' }] },
      behaviours: { minNodes: 7, maxNodes: 7 },
    });

    const counts = requiredEntityCounts([before, writeAge, after], config);

    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(12);
    expect(nodeCountFor(counts.node, 'person', ['age'])).toBe(5);
  });

  it('counts no edge, since no stage requires one, but records the types that stages may create', () => {
    // A participant may answer "no" for every pair of a census and draw no
    // edge on a Sociogram or a Network Composer.
    const census = {
      id: 'stage-census',
      type: 'DyadCensus',
      label: 'Census',
      prompts: [
        {
          id: 'p1',
          text: 'Do they know each other?',
          createEdge: 'knows',
          nodeTypes: ['person'],
        },
      ],
    } as unknown as Stage;
    const counts = requiredEntityCounts(
      [
        nameGenerator({ behaviours: { minNodes: 4, maxNodes: 4 } }),
        census,
        networkComposer({
          edges: [
            {
              id: 'e1',
              subject: { entity: 'edge', type: 'likes' },
              label: { en: 'Connection' },
            },
          ],
        }),
      ],
      config,
    );
    expect([...counts.edge].toSorted()).toEqual(['knows', 'likes']);
  });

  it('counts nothing for a draft composer whose node entry names no node type', () => {
    // `handleNetworkComposer` creates no nodes, so no edges can join them.
    const counts = requiredEntityCounts(
      [
        networkComposer({
          nodes: [{ id: 'n1', label: { en: 'Person' }, quickAdd: 'name' }],
        }),
      ],
      config,
    );
    expect(counts.edge.size).toBe(0);
  });

  describe('the edge types that a stage over several node types may create', () => {
    type EndpointRule = { sourceType: string; targetType: string };
    const prompt = {
      id: testId('prompt-pairs'),
      text: en('Do they know each other?'),
    };
    const pairing: Record<string, Stage> = {
      DyadCensus: {
        id: testId('stage-census'),
        type: 'DyadCensus',
        label: en('Census'),
        prompts: [
          { ...prompt, createEdge: 'knows', nodeTypes: ['person', 'place'] },
        ],
      } as unknown as Stage,
      OneToManyDyadCensus: {
        id: testId('stage-census'),
        type: 'OneToManyDyadCensus',
        label: en('Census'),
        prompts: [
          {
            ...prompt,
            createEdge: 'knows',
            focalTypes: ['person'],
            listedTypes: ['place'],
          },
        ],
      } as unknown as Stage,
      Sociogram: {
        id: testId('stage-sociogram'),
        type: 'Sociogram',
        label: en('Link them'),
        subject: { entity: 'node', types: ['person', 'place'] },
        layout: 'layout',
        background: { concentricCircles: 3 },
        prompts: [{ ...prompt, edges: { create: 'knows' } }],
      } as unknown as Stage,
    };
    const edgeTypesFor = (stage: Stage, endpointRules: EndpointRule[]) =>
      requiredEntityCounts(
        [
          nameGenerator({ behaviours: { minNodes: 3, maxNodes: 3 } }),
          nameGenerator({
            id: 'stage-2',
            subject: { entity: 'node', types: ['place'] },
            behaviours: { minNodes: 2, maxNodes: 2 },
          }),
          stage,
        ],
        config,
        undefined,
        undefined,
        false,
        { node: { person: {}, place: {} }, edge: { knows: { endpointRules } } },
      ).edge;

    it.each(Object.keys(pairing))(
      'records the edge type of a %s whose rules allow a pair of its types, and not one whose rules allow none',
      (type) => {
        const stage = pairing[type]!;
        expect(
          edgeTypesFor(stage, [{ sourceType: 'person', targetType: 'place' }]),
        ).toEqual(new Set(['knows']));
        expect(
          edgeTypesFor(stage, [
            { sourceType: 'organization', targetType: 'organization' },
          ]),
        ).toEqual(new Set());
      },
    );
  });

  it('reads what each node entry of a composer asks of the people of its type', () => {
    const composer = networkComposer({
      nodes: [
        {
          id: 'n1',
          subject: { entity: 'node', type: 'person' },
          label: { en: 'Person' },
          quickAdd: 'name',
        },
        {
          id: 'n2',
          subject: { entity: 'node', type: 'place' },
          label: { en: 'Place' },
          quickAdd: 'placeName',
        },
      ],
    });
    const counts = requiredEntityCounts([composer], config);

    // A Network Composer requires nobody, of any of its entries' types.
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(0);
    expect(nodeCountFor(counts.node, 'place', ['placeName'])).toBe(0);
    // Each entry asks its own quick-add field of the people of its own type.
    expect(stageAsksMadeUpPeople(counts.node, 'person', ['name'], 0)).toBe(
      true,
    );
    expect(stageAsksMadeUpPeople(counts.node, 'person', ['placeName'], 0)).toBe(
      false,
    );
    expect(stageAsksMadeUpPeople(counts.node, 'place', ['placeName'], 0)).toBe(
      true,
    );
  });

  it('records no composer edge of a type whose endpoint rules allow no pair of its entries', () => {
    const counts = requiredEntityCounts(
      [networkComposer()],
      config,
      undefined,
      undefined,
      false,
      {
        node: { person: {} },
        edge: {
          knows: {
            endpointRules: [{ sourceType: 'place', targetType: 'place' }],
          },
        },
      },
    );
    expect(counts.edge.has('knows')).toBe(false);
  });

  it('returns empty maps for a protocol with no entity-producing stages', () => {
    const stage = {
      id: 'stage-info',
      type: 'Information',
      label: 'Info',
      items: [],
    } as unknown as Stage;

    const counts = requiredEntityCounts([stage], config);
    expect(counts.node.size).toBe(0);
    expect(counts.edge.size).toBe(0);
  });
});

function rosterStage(overrides: Record<string, unknown> = {}): Stage {
  return {
    id: 'stage-roster',
    type: 'NameGeneratorRoster',
    allAddedNotice: { en: 'There is nothing left to add from this list.' },
    maxNodesNotice: {
      en: 'You have completed this task. Click the next arrow to continue.',
    },
    label: 'Roster',
    subject: { entity: 'node', types: ['person'] },
    dataSource: 'roster-asset',
    prompts: [{ id: 'p1', text: 'Pick people' }],
    behaviours: { minNodes: 3, maxNodes: 3 },
    ...overrides,
  } as unknown as Stage;
}

function rosterRow(uid: string): NcNode {
  return {
    [entityPrimaryKeyProperty]: uid,
    type: 'person',
    [entityAttributesProperty]: {},
  };
}

function valuedRow(
  uid: string,
  attributes: Record<string, VariableValue>,
): NcNode {
  return {
    [entityPrimaryKeyProperty]: uid,
    type: 'person',
    [entityAttributesProperty]: attributes,
  };
}

describe('requiredEntityCounts with roster rows', () => {
  it('counts nothing for a roster stage whose roster is known to be empty', () => {
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [],
    });
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(0);
  });

  it('caps a roster stage at the rows its roster holds', () => {
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [rosterRow('a'), rosterRow('b')],
    });
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(2);
  });

  it('keeps the configured maximum when the roster holds more rows than that', () => {
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': ['a', 'b', 'c', 'd', 'e'].map(rosterRow),
    });
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(3);
  });

  it('counts the configured maximum when the stage has no roster entry', () => {
    // The roster could not be resolved, so `createNodesForStage` fabricates to
    // the stage's node counts. Counting the rows that did resolve for another
    // stage would under-count this one.
    const counts = countsAskedLater(
      [rosterStage(), rosterStage({ id: 'other' })],
      config,
      { other: [] },
    );
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(3);
  });

  it('counts the configured maximum when no roster rows are supplied at all', () => {
    const counts = countsAskedLater([rosterStage()], config);
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(3);
  });

  it('counts a roster panel on a fabricating name generator at the full maximum', () => {
    // A NameGenerator draws from its panel but is not bounded by it: it
    // fabricates the rest of its nodes.
    const counts = countsAskedLater(
      [nameGenerator({ behaviours: { minNodes: 4, maxNodes: 4 } })],
      config,
      { 'stage-1': [] },
    );
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(4);
  });

  it('counts rows once when two roster stages draw the same roster', () => {
    // Rows are drawn without replacement across stages, so between them the two
    // stages can produce at most one node per row — four, not the six their
    // configured maxima sum to.
    const rows = ['a', 'b', 'c', 'd'].map(rosterRow);
    const counts = countsAskedLater(
      [rosterStage(), rosterStage({ id: 'second' })],
      config,
      { 'stage-roster': rows, 'second': rows },
    );
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(4);
  });

  it('holds each roster stage to its own bound when their rosters share no rows', () => {
    // One stage is bounded by its single row, the other by its own maximum,
    // and neither can spend the rows the other was given.
    const counts = countsAskedLater(
      [
        rosterStage({ behaviours: { minNodes: 5, maxNodes: 5 } }),
        rosterStage({ id: 'second', behaviours: { minNodes: 1, maxNodes: 1 } }),
      ],
      config,
      {
        'stage-roster': [rosterRow('a')],
        'second': ['b', 'c', 'd'].map(rosterRow),
      },
    );
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(2);
  });

  it('adds a fabricating stage to a roster stage capped by its rows', () => {
    const counts = countsAskedLater(
      [
        rosterStage(),
        nameGenerator({ id: 'ng', behaviours: { minNodes: 4, maxNodes: 4 } }),
      ],
      config,
      { 'stage-roster': [rosterRow('a')] },
    );
    expect(nodeCountFor(counts.node, 'person', ['name'])).toBe(5);
  });
});

describe('requiredEntityCounts with roster rows carrying values', () => {
  it('counts rows repeating one value as the single value they spend', () => {
    // The third row's `true` is already in the network by the time it comes up,
    // so `rosterRowIsDrawable` passes it over: two of the three rows are all
    // this roster can put into the network for `consented`.
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [
        valuedRow('a', { consented: true }),
        valuedRow('b', { consented: false }),
        valuedRow('c', { consented: true }),
      ],
    });
    expect(nodeCountFor(counts.node, 'person', ['consented'])).toBe(2);
  });

  it('leaves a variable those rows say nothing about at the full row count', () => {
    // Nothing passes a row over for a variable it does not carry: all three
    // rows are drawn and the draw supplies `nickname` on each of them.
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [
        valuedRow('a', { consented: true }),
        valuedRow('b', { consented: false }),
        valuedRow('c', { consented: true }),
      ],
    });
    expect(nodeCountFor(counts.node, 'person', ['nickname'])).toBe(3);
  });

  it('counts a row leaving the variable unset as a value the draw still spends', () => {
    // `createNodesForStage` generates the node around only what the row
    // supplies, so a row with no `consented` is asked for one exactly as a
    // fabricated node is — and spends a value of the space just the same.
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [
        valuedRow('a', { consented: true }),
        valuedRow('b', { consented: false }),
        rosterRow('c'),
      ],
    });
    expect(nodeCountFor(counts.node, 'person', ['consented'])).toBe(3);
  });

  it('judges sameness as the unique registry does, not as raw JSON would', () => {
    // Two orderings of one categorical selection are one value to
    // `isMatchingValue`, so the second row repeats the first and is passed
    // over. Keying on raw JSON would call them two values and count two rows.
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [
        valuedRow('a', { tags: ['x', 'y'] }),
        valuedRow('b', { tags: ['y', 'x'] }),
      ],
    });
    expect(nodeCountFor(counts.node, 'person', ['tags'])).toBe(1);
  });

  it('adds a fabricating stage to what the roster can spend', () => {
    const counts = countsAskedLater(
      [
        rosterStage(),
        nameGenerator({ id: 'ng', behaviours: { minNodes: 2, maxNodes: 2 } }),
      ],
      config,
      {
        'stage-roster': [
          valuedRow('a', { consented: true }),
          valuedRow('b', { consented: true }),
        ],
      },
    );
    expect(nodeCountFor(counts.node, 'person', ['consented'])).toBe(3);
  });

  it('counts one node per primary key when one pool repeats it', () => {
    // `createNodesForStage` adds each drawn row's key to the shared
    // `usedRosterUids`, and `rowIsDrawable` turns away every later row carrying
    // a key that set holds — so three rows under one key are three descriptions
    // of one person, not three people. Counting a node per copy would claim
    // value spends and pairs nothing reaches.
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [
        valuedRow('a', { consented: true }),
        rosterRow('a'),
        rosterRow('a'),
      ],
    });

    expect(nodeCountFor(counts.node, 'person', ['consented'])).toBe(1);
    expect(nodeCountFor(counts.node, 'person', ['nickname'])).toBe(1);
  });

  it('counts one row per primary key when two stages offer the same value', () => {
    // Rows are drawn without replacement across stages, so the second stage
    // never sees a key the first took — and the value it carries is spent once.
    const rows = [
      valuedRow('a', { consented: true }),
      valuedRow('b', { consented: true }),
    ];
    const counts = countsAskedLater(
      [rosterStage(), rosterStage({ id: 'second' })],
      config,
      { 'stage-roster': rows, 'second': rows },
    );
    expect(nodeCountFor(counts.node, 'person', ['consented'])).toBe(1);
  });
});

describe('requiredEntityCounts across a unique equality group', () => {
  it('counts rows a group member repeats as the one node they build', () => {
    // Every row carries `consented` and none carries the variable held equal
    // to it. Read one member at a time, `mirror` is three people the draw must
    // tell apart; read across the group, the rows share one `unique` slot, so
    // the first claims `true` and `rosterRowIsDrawable` passes the rest over.
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [
        valuedRow('a', { consented: true }),
        valuedRow('b', { consented: true }),
        valuedRow('c', { consented: true }),
      ],
    });
    expect(nodeCountFor(counts.node, 'person', ['consented', 'mirror'])).toBe(
      1,
    );
  });

  it('counts one value two rows carry on different members once', () => {
    // One row supplies `consented` and the other the variable held equal to
    // it, both saying `true`. That is one value of the group's slot between
    // them, so only one of the two rows is ever drawable.
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [
        valuedRow('a', { consented: true }),
        valuedRow('b', { mirror: true }),
      ],
    });
    expect(nodeCountFor(counts.node, 'person', ['consented', 'mirror'])).toBe(
      1,
    );
  });

  it('still counts every row when the group values they carry differ', () => {
    // Two rows spending a boolean each, and a third carrying neither member —
    // which the draw is asked to supply a group value for, exactly as it would
    // for a fabricated person. Nothing here is passed over.
    const counts = countsAskedLater([rosterStage()], config, {
      'stage-roster': [
        valuedRow('a', { consented: true }),
        valuedRow('b', { consented: false }),
        rosterRow('c'),
      ],
    });
    expect(nodeCountFor(counts.node, 'person', ['consented', 'mirror'])).toBe(
      3,
    );
  });

  it('adds a fabricating stage to what the group can spend', () => {
    // The roster's three rows build one person between them; the name
    // generator's two are drawn against the same slot and spend one apiece.
    const counts = countsAskedLater(
      [
        rosterStage(),
        nameGenerator({ id: 'ng', behaviours: { minNodes: 2, maxNodes: 2 } }),
      ],
      config,
      {
        'stage-roster': [
          valuedRow('a', { consented: true }),
          valuedRow('b', { consented: true }),
          valuedRow('c', { consented: true }),
        ],
      },
    );
    expect(nodeCountFor(counts.node, 'person', ['consented', 'mirror'])).toBe(
      3,
    );
  });
});

/**
 * `createNodesForStage` settles a candidate row two ways, and only one of them
 * is settled by the protocol. `rosterRowIsDrawable` asks what the network has
 * already claimed, which the seed decides — a row it turns away on one seed is
 * drawn on another. `rulesAllow` asks what the type's rules say about the
 * assignment the node will actually be written with, which nothing decides but
 * the codebook and the row, so a row it rejects is one no seed can draw.
 *
 * These pin that line in both directions: a row the rules reject is out of
 * every ceiling it used to raise, while every row only the seed would have
 * passed over keeps being counted.
 */
describe('requiredEntityCounts with roster rows the rules reject', () => {
  const TODAY = '2026-07-27';

  /** The lookup `analyseFeasibility` supplies, over a single node type. */
  function constraintsFor(
    byType: Record<string, Variables>,
    unvalidated: ReadonlySet<string> = new Set(),
  ): NodeConstraintsFor {
    return (nodeType) => {
      const variables = byType[nodeType];
      return variables === undefined
        ? undefined
        : buildEntityConstraints(variables, TODAY, unvalidated);
    };
  }

  function personConstraints(variables: Variables): NodeConstraintsFor {
    return constraintsFor({ person: variables });
  }

  /**
   * How many people the roster stages are counted to add, whichever form asks
   * their variables.
   */
  function rosterDrawn(counts: ReturnType<typeof requiredEntityCounts>) {
    return (counts.node.get('person')?.rosterStages ?? []).reduce(
      (total, { drawn }) => total + drawn,
      0,
    );
  }

  const adult = personConstraints({
    age: {
      name: 'Age',
      type: 'number',
      validation: { minValue: 18 },
    },
  });

  const census = {
    id: 'stage-census',
    type: 'DyadCensus',
    label: 'Census',
    prompts: [
      {
        id: 'p1',
        text: 'Do they know each other?',
        createEdge: 'knows',
        nodeTypes: ['person'],
      },
    ],
  } as unknown as Stage;

  const underage = {
    'stage-roster': [
      valuedRow('a', { age: 5 }),
      valuedRow('b', { age: 6 }),
      valuedRow('c', { age: 7 }),
    ],
  };

  it('counts every row when no constraints are supplied', () => {
    // The reading before the rules are known, kept as the safe direction: a
    // caller who cannot say which rows are drawable gets the whole pool.
    const counts = countsAskedLater([rosterStage(), census], config, underage);

    expect(nodeCountFor(counts.node, 'person', ['age'])).toBe(3);
    expect(counts.edge.has('knows')).toBe(true);
  });

  it('counts no node and no pair for rows the variable’s own bounds reject', () => {
    // Every row is below the floor `age` declares and no later form asks Age,
    // so `ruleBrokenByFixedValues` turns each of them away before any drawing
    // and the stage builds nobody. Counting them claimed three people and
    // C(3, 2) = 3 pairs, which refused a two-value `unique` edge domain over
    // edges the run never creates.
    const counts = requiredEntityCounts(
      [rosterStage(), census],
      config,
      underage,
      adult,
    );

    expect(rosterDrawn(counts)).toBe(0);
  });

  it('counts the rows whose value a later form asks, which the participant can change there', () => {
    // The same rows, with a later form that asks Age. The form shows each
    // row's age as the field's initial value and the participant can change
    // it, so the draw adds the rows and gives them an age the floor admits.
    const counts = countsAskedLater(
      [rosterStage(), census],
      config,
      underage,
      adult,
    );

    expect(nodeCountFor(counts.node, 'person', ['age'])).toBe(3);
    expect(counts.edge.has('knows')).toBe(true);
  });

  it('keeps counting rows whose values their own rules accept', () => {
    // The same shape with ages the protocol admits. Nothing here is narrowed,
    // so the refusal this pair of counts stands behind still stands.
    const counts = countsAskedLater([rosterStage(), census], config, {
      'stage-roster': [
        valuedRow('a', { age: 25 }),
        valuedRow('b', { age: 30 }),
        valuedRow('c', { age: 35 }),
      ],
    });

    expect(nodeCountFor(counts.node, 'person', ['age'])).toBe(3);
    expect(counts.edge.has('knows')).toBe(true);
  });

  it('counts the rows the rules admit out of a mixed roster', () => {
    const counts = requiredEntityCounts(
      [rosterStage({ behaviours: { minNodes: 5, maxNodes: 5 } }), census],
      config,
      {
        'stage-roster': [
          valuedRow('a', { age: 25 }),
          valuedRow('b', { age: 6 }),
          valuedRow('c', { age: 35 }),
          valuedRow('d', { age: 7 }),
        ],
      },
      adult,
    );

    expect(rosterDrawn(counts)).toBe(2);
    expect(counts.edge.has('knows')).toBe(true);
  });

  it('counts no node for a row breaking a rule between two of its own values', () => {
    const dated = personConstraints({
      startYear: { name: 'Start', type: 'number' },
      endYear: {
        name: 'End',
        type: 'number',
        validation: {
          greaterThanVariable: asEntityAttributeReference('startYear'),
        },
      },
    });

    const counts = requiredEntityCounts(
      [rosterStage()],
      config,
      {
        'stage-roster': [
          valuedRow('a', { startYear: 2020, endYear: 2010 }),
          valuedRow('b', { startYear: 2000, endYear: 2015 }),
        ],
      },
      dated,
    );

    expect(rosterDrawn(counts)).toBe(1);
  });

  it('counts a row leaving the draw no value to complete around', () => {
    // Nothing the row carries breaks a rule on its own or against another value
    // it carries: `startYear` is simply pinned where the comparator leaves
    // `endYear` nothing under its own ceiling. The draw prefers a row that it
    // can complete, but when none is left it adds this one and leaves End
    // blank, so the row is counted.
    const capped = personConstraints({
      startYear: { name: 'Start', type: 'number' },
      endYear: {
        name: 'End',
        type: 'number',
        validation: {
          maxValue: 2000,
          greaterThanVariable: asEntityAttributeReference('startYear'),
        },
      },
    });

    const counts = requiredEntityCounts(
      [rosterStage()],
      config,
      {
        'stage-roster': [
          valuedRow('a', { startYear: 2000 }),
          valuedRow('b', { startYear: 1990 }),
        ],
      },
      capped,
    );

    expect(rosterDrawn(counts)).toBe(2);
  });

  /**
   * A roster interface never fabricates, so `fixedValuesFor` spreads the row's
   * own values over the prompt's rather than the other way round. Which of the
   * two wins decides whether a row is drawable at all, so the merge is pinned
   * here rather than left to the rule check to imply.
   */
  describe('against the values a prompt fixes', () => {
    const exclusive = personConstraints({
      consented: {
        name: 'Consented',
        type: 'boolean',
      },
      flag: {
        name: 'Flag',
        type: 'boolean',
        validation: {
          differentFrom: asEntityAttributeReference('consented'),
        },
      },
    });

    function promptedRoster(...additional: string[][]): Stage {
      return rosterStage({
        prompts: additional.map((variables, index) => ({
          id: `p${index + 1}`,
          text: 'Pick people',
          additionalAttributes: variables.map((variable) => ({
            variable,
            value: true,
          })),
        })),
      });
    }

    it('judges a row against the assignment its node is written with', () => {
      // The prompt writes `flag: true` onto every node it builds, and the row
      // says `consented: true`, which the two cannot both be. No later form
      // asks either. Judging the row on its own would have counted a person
      // the stage never adds.
      const counts = requiredEntityCounts(
        [promptedRoster(['flag'])],
        config,
        { 'stage-roster': [valuedRow('a', { consented: true })] },
        exclusive,
      );

      expect(rosterDrawn(counts)).toBe(0);
    });

    it('lets the row win the collision, as the roster interface does', () => {
      // The prompt fixes both variables to a pair that cannot stand, and the
      // row overrides one of them. On a roster stage the row's value is what
      // the node holds, so the assignment is fine and the row is drawable;
      // reading the panel's merge instead would have dropped it.
      const counts = countsAskedLater(
        [promptedRoster(['consented', 'flag'])],
        config,
        { 'stage-roster': [valuedRow('a', { consented: false })] },
        exclusive,
      );

      expect(nodeCountFor(counts.node, 'person', ['consented'])).toBe(1);
    });

    it('keeps a row any one of the stage’s prompts admits', () => {
      // Which prompt draws a row is the seed's business, so a row the first
      // prompt's values turn away is still drawable under the second.
      const counts = countsAskedLater(
        [promptedRoster(['flag'], [])],
        config,
        { 'stage-roster': [valuedRow('a', { consented: true })] },
        exclusive,
      );

      expect(nodeCountFor(counts.node, 'person', ['consented'])).toBe(1);
    });
  });

  /**
   * The other half of the line. Every rejection below is one the seed settles,
   * so the rows stay counted exactly as they were before the rules were read.
   */
  describe('leaving the seed-settled pass-overs counted', () => {
    const uniqueNickname = personConstraints({
      nickname: {
        name: 'Nickname',
        type: 'text',
        validation: { unique: true },
      },
    });

    it('counts a row repeating a claimed unique value against the pairs', () => {
      // The second row is passed over only where the first was drawn first, so
      // both rows can build a person and both are inside the census's pair set.
      // What the repeat costs is the value space, which `rosterValueCount`
      // settles on its own and which the pair count does not read.
      const counts = countsAskedLater(
        [rosterStage(), census],
        config,
        {
          'stage-roster': [
            valuedRow('a', { nickname: 'Sam' }),
            valuedRow('b', { nickname: 'Sam' }),
          ],
        },
        uniqueNickname,
      );

      expect(nodeCountFor(counts.node, 'person', ['nickname'])).toBe(1);
      expect(counts.edge.has('knows')).toBe(true);
    });

    it('counts every shared row for a later node type', () => {
      // The narrowing that was declined: an earlier stage with a floor of zero
      // may consume none of the rows, so the later type really can reach all of
      // them. Reading the rules changes nothing about it.
      const shared = ['a', 'b', 'c'].map(rosterRow);
      const counts = countsAskedLater(
        [
          rosterStage({
            id: 'roster-person',
            behaviours: { minNodes: 0, maxNodes: 3 },
          }),
          rosterStage({
            id: 'roster-org',
            subject: { entity: 'node', types: ['organization'] },
            behaviours: { minNodes: 3, maxNodes: 3 },
          }),
        ],
        config,
        { 'roster-person': shared, 'roster-org': shared },
        constraintsFor({
          person: {},
          organization: {
            flag: { name: 'Flag', type: 'boolean' },
          },
        }),
      );

      expect(nodeCountFor(counts.node, 'organization', ['flag'])).toBe(3);
    });
  });

  it('keeps a row only a rule the interview never applies would reject', () => {
    // The constraints read here are the draw's own, so a variable whose rules
    // nothing applies — a binning stage's, which `buildEntityConstraints`
    // strips — has no rule for a row to break. Judging the declared rules
    // instead would pass over a row the draw builds a person from, and
    // under-count the type against a `unique` variable it really does spend.
    const counts = countsAskedLater(
      [rosterStage()],
      config,
      underage,
      constraintsFor(
        {
          person: {
            age: {
              name: 'Age',
              type: 'number',
              validation: { minValue: 18 },
            },
          },
        },
        new Set(['age']),
      ),
    );

    expect(nodeCountFor(counts.node, 'person', ['age'])).toBe(3);
  });

  it('draws those rows and their edges, and changes each age at the later form', () => {
    // The proof that the count of three above is exact. The same roster and
    // census, with a later form that asks Age: the draw adds every row, the
    // census pairs all three people, and the form gives each of them an age
    // that the floor admits.
    const codebook = {
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          variables: {
            age: { name: 'Age', type: 'number', validation: { minValue: 18 } },
          },
        },
      },
      edge: {
        knows: {
          name: 'Knows',
          color: 'edge-color-seq-1',
          variables: { strength: { name: 'Strength', type: 'boolean' } },
        },
      },
    } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

    const drawn = new Set<string>();
    const ages: (VariableValue | undefined)[] = [];
    for (let seed = 1; seed <= 50; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook,
        stages: [
          rosterStage({ behaviours: { minNodes: 3, maxNodes: 3 } }),
          census,
          nodeAlterForm('person', 'age'),
        ],
        externalData: underage,
        config: { censusEdgeProbability: { min: 1, max: 1 } },
      });
      drawn.add(`${network.nodes.length}/${network.edges.length}`);
      ages.push(
        ...network.nodes.map((node) => node[entityAttributesProperty].age),
      );
    }

    expect([...drawn]).toEqual(['3/3']);
    expect(ages.filter((age) => !(Number(age) >= 18))).toEqual([]);
  });

  it('leaves a fabricating stage’s panel rows alone', () => {
    // A NameGenerator given a panel fabricates the rest of its people, so its
    // ceiling is its own whatever the panel holds — and its prompt, not its
    // row, wins a collision. Nothing about its rows is read here.
    const counts = countsAskedLater(
      [nameGenerator({ behaviours: { minNodes: 4, maxNodes: 4 } })],
      config,
      { 'stage-1': [valuedRow('a', { age: 5 }), valuedRow('b', { age: 6 })] },
      adult,
    );

    expect(nodeCountFor(counts.node, 'person', ['age'])).toBe(4);
  });
});

describe('generateNetwork with a roster-capped unique variable', () => {
  const codebook = {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        variables: {
          consented: {
            name: 'Consented',
            type: 'boolean',
            validation: { required: true, unique: true },
          },
        },
      },
    },
  } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

  it('generates nothing, rather than refusing, for a known-empty roster', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook,
      stages: [rosterStage(), nodeAlterForm('person', 'consented')],
      externalData: { 'stage-roster': [] },
    });

    expect(network.nodes).toHaveLength(0);
  });

  it('generates the drawable rows when a roster repeats a unique value', () => {
    // Three rows, two values between them: the draw passes the repeat over and
    // adds the two people it can. Counting the pool's length instead refused
    // this protocol for needing three distinct booleans it never asks for.
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook,
      stages: [rosterStage(), nodeAlterForm('person', 'consented')],
      externalData: {
        'stage-roster': [
          valuedRow('a', { consented: true }),
          valuedRow('b', { consented: false }),
          valuedRow('c', { consented: true }),
        ],
      },
    });

    expect(network.nodes).toHaveLength(2);
  });

  it('still refuses when the rows really do exhaust the value space', () => {
    // The third row carries no `consented`, so the draw is asked for one — and
    // both booleans are already on the other two rows. Nothing is passed over
    // here, so an analysis that let this through would only move the refusal to
    // the draw, on whichever seeds reached the third person.
    const generate = (): unknown =>
      generateNetwork({
        ...ENGLISH_FORMS,
        seed: 1,
        codebook,
        stages: [rosterStage(), nodeAlterForm('person', 'consented')],
        externalData: {
          'stage-roster': [
            valuedRow('a', { consented: true }),
            valuedRow('b', { consented: false }),
            rosterRow('c'),
          ],
        },
      });

    expect(generate).toThrow(SyntheticDataConstraintError);
    expect(generate).toThrow(/3 nodes of this type must be added/);
  });

  it('still refuses when a fabricating stage needs what the roster left', () => {
    // The roster spends both booleans between its two distinct values, and the
    // name generator's person then has none left to be told apart by.
    expect(() =>
      generateNetwork({
        ...ENGLISH_FORMS,
        seed: 1,
        codebook,
        stages: [
          rosterStage(),
          nameGenerator({ id: 'ng', behaviours: { minNodes: 1, maxNodes: 1 } }),
          nodeAlterForm('person', 'consented'),
        ],
        externalData: {
          'stage-roster': [
            valuedRow('a', { consented: true }),
            valuedRow('b', { consented: false }),
            valuedRow('c', { consented: true }),
          ],
        },
      }),
    ).toThrow(/3 nodes of this type must be added/);
  });

  it('still refuses when the roster cannot be resolved', () => {
    // Nothing is known about the roster, so the stage fabricates three people
    // and two boolean values cannot tell them apart. Refusing up front is the
    // only alternative to throwing partway through the draw.
    expect(() =>
      generateNetwork({
        ...ENGLISH_FORMS,
        seed: 1,
        codebook,
        stages: [rosterStage(), nodeAlterForm('person', 'consented')],
      }),
    ).toThrow(SyntheticDataConstraintError);
  });
});

describe('generateNetwork with a filtered writer on existing nodes', () => {
  const codebook = {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        variables: {
          band: {
            name: 'Band',
            type: 'ordinal',
            options: Array.from({ length: 10 }, (_, index) => ({
              label: `Band ${String(index + 1)}`,
              value: index + 1,
            })),
            validation: { required: true, unique: true },
          },
          selected: {
            name: 'Selected',
            type: 'boolean',
            validation: { required: true, unique: true },
          },
        },
      },
    },
  } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

  const stages = [
    nameGenerator({
      form: { fields: [{ id: 'field-1', variable: 'band', prompt: 'Band?' }] },
      behaviours: { minNodes: 10, maxNodes: 10 },
    }),
    filteredNodeAlterForm('band', 'selected'),
  ];

  it('does not promote a filtered write to every earlier node', () => {
    const counts = requiredEntityCounts(
      stages,
      config,
      undefined,
      undefined,
      true,
    );

    expect(nodeCountFor(counts.node, 'person', ['selected'])).toBe(0);
  });

  it('generates when the filter reaches one holder of a unique boolean', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook,
      stages,
      respectSkipLogicAndFiltering: true,
    });

    expect(network.nodes).toHaveLength(10);
    expect(
      network.nodes.filter(
        (node) => node[entityAttributesProperty].selected !== undefined,
      ),
    ).toHaveLength(1);
  });
});

describe('generateNetwork with a unique group a roster populates unevenly', () => {
  const codebook = {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        variables: {
          consented: {
            name: 'Consented',
            type: 'boolean',
            validation: { required: true, unique: true },
          },
          mirror: {
            name: 'Mirror',
            type: 'boolean',
            validation: { required: true, sameAs: 'consented' },
          },
        },
      },
    },
  } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

  it('generates the one person three rows repeating a value can build', () => {
    // Reading `mirror` on its own counted three people against a two-value
    // space and refused this protocol. The rows share the group's `unique`
    // slot, so the draw takes the first and passes the other two over.
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook,
      stages: [rosterStage(), nodeAlterForm('person', 'consented', 'mirror')],
      externalData: {
        'stage-roster': [
          valuedRow('a', { consented: true }),
          valuedRow('b', { consented: true }),
          valuedRow('c', { consented: true }),
        ],
      },
    });

    expect(network.nodes).toHaveLength(1);
    expect(network.nodes[0]?.[entityAttributesProperty]).toEqual({
      consented: true,
      mirror: true,
    });
  });

  it('still refuses when the rows really do exhaust the group', () => {
    // Two rows spend both booleans between them, and the third carries neither
    // member — so the draw is asked for a group value it has nothing left to
    // issue. Under-counting here would move this refusal into the draw.
    expect(() =>
      generateNetwork({
        ...ENGLISH_FORMS,
        seed: 1,
        codebook,
        stages: [rosterStage(), nodeAlterForm('person', 'consented', 'mirror')],
        externalData: {
          'stage-roster': [
            valuedRow('a', { consented: true }),
            valuedRow('b', { consented: false }),
            rosterRow('c'),
          ],
        },
      }),
    ).toThrow(SyntheticDataConstraintError);
  });

  it('still refuses when a fabricating stage needs what the rows left', () => {
    // The roster's rows spend `true`, and the two people the name generator
    // fabricates have one boolean left to be told apart by.
    expect(() =>
      generateNetwork({
        ...ENGLISH_FORMS,
        seed: 1,
        codebook,
        stages: [
          rosterStage(),
          nameGenerator({ id: 'ng', behaviours: { minNodes: 2, maxNodes: 2 } }),
          nodeAlterForm('person', 'consented', 'mirror'),
        ],
        externalData: {
          'stage-roster': [
            valuedRow('a', { consented: true }),
            valuedRow('b', { consented: true }),
            valuedRow('c', { consented: true }),
          ],
        },
      }),
    ).toThrow(SyntheticDataConstraintError);
  });
});

describe('generateNetwork with a unique variable on a composer edge type', () => {
  const codebook = {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        variables: { name: { name: 'Name', type: 'text' } },
      },
    },
    edge: {
      knows: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          strength: {
            name: 'Strength',
            type: 'boolean',
            validation: { required: true, unique: true },
          },
        },
      },
    },
  } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

  it('generates when the composer own people cannot exhaust the value space', () => {
    // Two people the composer builds itself reach one pair, whatever the five
    // the name generator added before it hold. Reading the protocol-wide total
    // refused this for needing 21 distinct booleans it never asks for.
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook,
      stages: [
        nameGenerator({ behaviours: { minNodes: 5, maxNodes: 5 } }),
        networkComposer(),
        edgeFormAsking('strength'),
      ],
      config: { nodeCount: { min: 2, max: 2 } },
    });

    expect(network.nodes).toHaveLength(7);
    expect(network.edges.length).toBeLessThanOrEqual(1);
  });

  it('generates when the composer own people could exhaust it, with no more edges than the values allow', () => {
    // Four people pair six ways, and two booleans cannot tell six edges apart.
    // No stage requires an edge, so the composer stops once the values are
    // spent instead of the protocol being refused.
    for (const seed of [1, 2, 3, 4]) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook,
        stages: [networkComposer(), edgeFormAsking('strength')],
        config: {
          nodeCount: { min: 4, max: 4 },
          networkComposerEdgeProbability: { min: 1, max: 1 },
        },
      });

      expect(network.nodes).toHaveLength(4);
      expect(network.edges).toHaveLength(2);
      expectEdgesWithinValues(network, 'strength', 2);
    }
  });

  it('generates when a later census pairs everyone the composer added, with no more edges than the values allow', () => {
    // The census reads the whole draft, composer people included, and joins
    // all three pairs, but stops once the two booleans are spent.
    const census = {
      id: 'stage-census',
      type: 'DyadCensus',
      label: 'Census',
      prompts: [
        {
          id: 'p1',
          text: 'Do they know each other?',
          createEdge: 'knows',
          nodeTypes: ['person'],
        },
      ],
    } as unknown as Stage;

    for (const seed of [1, 2, 3, 4]) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook,
        stages: [networkComposer(), census, edgeFormAsking('strength')],
        config: {
          nodeCount: { min: 3, max: 3 },
          censusEdgeProbability: { min: 1, max: 1 },
        },
      });

      expect(network.edges).toHaveLength(2);
      expectEdgesWithinValues(network, 'strength', 2);
    }
  });
});

describe('generateNetwork with a filtered pair-edge stage', () => {
  const person = {
    name: 'Person',
    color: 'node-color-seq-1',
    variables: {
      band: {
        name: 'Band',
        type: 'ordinal',
        options: [
          { label: 'A', value: 1 },
          { label: 'B', value: 2 },
          { label: 'C', value: 3 },
        ],
        validation: { required: true, unique: true },
      },
    },
  };

  const filteredCensus = {
    id: 'stage-census',
    type: 'DyadCensus',
    label: 'Census',
    filter: {
      rules: [
        {
          id: 'r1',
          type: 'node',
          options: {
            type: 'person',
            attribute: 'band',
            operator: 'EXACTLY',
            value: 1,
          },
        },
      ],
    },
    prompts: [
      {
        id: 'p1',
        text: 'Do they know each other?',
        createEdge: 'knows',
        nodeTypes: ['person'],
      },
    ],
  } as unknown as Stage;

  const stages = [
    nameGenerator({ behaviours: { minNodes: 3, maxNodes: 3 } }),
    filteredCensus,
    edgeFormAsking('strength'),
  ];

  it('creates no edges at all when the filter admits one node', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook: {
        node: { person },
        edge: {
          knows: { name: 'Knows', color: 'edge-color-seq-1', variables: {} },
        },
      } as unknown as Parameters<typeof generateNetwork>[0]['codebook'],
      stages,
      respectSkipLogicAndFiltering: true,
    });

    expect(network.nodes).toHaveLength(3);
    expect(network.edges).toHaveLength(0);
  });

  it('generates, since no stage requires an edge, and creates none here', () => {
    // A census that the filter leaves with one person creates no edges. No
    // stage requires an edge, so the unique booleans are not counted against
    // its pairs and the protocol is not refused.
    const generate = (): unknown =>
      generateNetwork({
        ...ENGLISH_FORMS,
        seed: 1,
        codebook: {
          node: { person },
          edge: {
            knows: {
              name: 'Knows',
              color: 'edge-color-seq-1',
              variables: {
                strength: {
                  name: 'Strength',
                  type: 'boolean',
                  validation: { required: true, unique: true },
                },
              },
            },
          },
        } as unknown as Parameters<typeof generateNetwork>[0]['codebook'],
        stages,
        respectSkipLogicAndFiltering: true,
      });

    expect(generate).not.toThrow();
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook: {
        node: { person },
        edge: {
          knows: { name: 'Knows', color: 'edge-color-seq-1', variables: {} },
        },
      } as unknown as Parameters<typeof generateNetwork>[0]['codebook'],
      stages,
      respectSkipLogicAndFiltering: true,
    });
    expect(network.edges).toHaveLength(0);
  });
});

/**
 * A pair set covers only the people standing when its stage runs, and a form
 * fills only the edges standing when its stage runs. These pin both readings,
 * in each direction: the protocol a stage-order-blind count refused, and the
 * one that has to keep being refused because the order really does put the
 * entities within reach.
 */
describe('generateNetwork with stage order deciding what a stage can reach', () => {
  const person = {
    name: 'Person',
    color: 'node-color-seq-1',
    variables: { name: { name: 'Name', type: 'text' } },
  };

  const uniqueBooleanEdge = {
    node: { person },
    edge: {
      knows: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          strength: {
            name: 'Strength',
            type: 'boolean',
            validation: { required: true, unique: true },
          },
        },
      },
    },
  } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

  const census = {
    id: 'stage-census',
    type: 'DyadCensus',
    label: 'Census',
    prompts: [
      {
        id: 'p1',
        text: 'Do they know each other?',
        createEdge: 'knows',
        nodeTypes: ['person'],
      },
    ],
  } as unknown as Stage;

  const twoPeople = nameGenerator({
    id: 'ng-two',
    behaviours: { minNodes: 2, maxNodes: 2 },
  });
  const eightPeople = nameGenerator({
    id: 'ng-eight',
    behaviours: { minNodes: 8, maxNodes: 8 },
  });

  it('generates when a later name generator cannot reach an earlier census', () => {
    // The eight people the third stage adds are never among the census's
    // candidates, so one pair is all it can join and two booleans cover it.
    // Reading the protocol-wide total refused this for needing 45.
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook: uniqueBooleanEdge,
      stages: [twoPeople, census, eightPeople, edgeFormAsking('strength')],
    });

    expect(network.nodes).toHaveLength(10);
    expect(network.edges.length).toBeLessThanOrEqual(1);
  });

  it('generates when those people are added before the census, with no more edges than the values allow', () => {
    // The census sees all ten people, and 45 pairs. No stage requires an
    // edge, so the protocol is not refused: the census stops creating edges
    // once the two booleans are spent.
    for (const seed of [1, 2, 3, 4]) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook: uniqueBooleanEdge,
        stages: [twoPeople, eightPeople, census, edgeFormAsking('strength')],
        config: { censusEdgeProbability: { min: 1, max: 1 } },
      });

      expect(network.nodes).toHaveLength(10);
      expect(network.edges).toHaveLength(2);
      expectEdgesWithinValues(network, 'strength', 2);
    }
  });
});

/**
 * A configured per-pair probability that cannot rise above zero leaves
 * `createEdgesForPairs` unable to create anything, however many pairs it walks.
 */
describe('generateNetwork with a census configured to create no edges', () => {
  const codebook = {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        variables: { name: { name: 'Name', type: 'text' } },
      },
    },
    edge: {
      knows: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          strength: {
            name: 'Strength',
            type: 'boolean',
            validation: { required: true, unique: true },
          },
        },
      },
    },
  } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

  const census = {
    id: 'stage-census',
    type: 'DyadCensus',
    label: 'Census',
    prompts: [
      {
        id: 'p1',
        text: 'Do they know each other?',
        createEdge: 'knows',
        nodeTypes: ['person'],
      },
    ],
  } as unknown as Stage;

  const stages = [
    nameGenerator({ behaviours: { minNodes: 3, maxNodes: 3 } }),
    census,
    edgeFormAsking('strength'),
  ];

  it('records no edge type for a census whose probability ceiling is zero', () => {
    const never = resolveGenerationConfig({
      today: '2026-07-27',
      censusEdgeProbability: { min: 0, max: 0 },
    });

    expect(requiredEntityCounts(stages, never).edge.has('knows')).toBe(false);
    expect(requiredEntityCounts(stages, config).edge.has('knows')).toBe(true);
  });

  it('generates, rather than refusing, and creates the nothing it counted', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 1,
      codebook,
      stages,
      config: { censusEdgeProbability: { min: 0, max: 0 } },
    });

    expect(network.nodes).toHaveLength(3);
    expect(network.edges).toHaveLength(0);
  });

  it('generates, with no more edges than the values allow, when every pair is joined', () => {
    // Three pairs and two booleans: no stage requires an edge, so the census
    // stops once the values are spent instead of the protocol being refused.
    for (const seed of [1, 2, 3, 4]) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook,
        stages,
        config: { censusEdgeProbability: { min: 1, max: 1 } },
      });

      expect(network.nodes).toHaveLength(3);
      expect(network.edges).toHaveLength(2);
      expectEdgesWithinValues(network, 'strength', 2);
    }
  });

  it('records the edge type for an inverted range whose larger end is above zero', () => {
    // A range is read as the interval between its ends, so a `max` of zero
    // says nothing on its own: reading it alone would call this stage
    // edgeless.
    const inverted = resolveGenerationConfig({
      today: '2026-07-27',
      censusEdgeProbability: { min: 0.5, max: 0 },
    });

    expect(requiredEntityCounts(stages, inverted).edge.has('knows')).toBe(true);
  });

  it('generates edges, rather than throwing, for an inverted range', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook,
        stages,
        config: { censusEdgeProbability: { min: 1, max: 0.9 } },
      });

      expect(network.nodes).toHaveLength(3);
      expect(network.edges.length).toBeGreaterThan(0);
    }
  });
});

/**
 * The interview reuses the pair's edge when two prompts name one edge type —
 * `findEdge` on the shared graph — and the generator now
 * does the same: `createEdgesForPairs` looks the pair up on `draft.edges`
 * before drawing, so a second prompt over the same people leaves the first
 * prompt's edge alone. These pin that, and the count in `requiredEntityCounts`
 * that follows from it: one pair set per node type, not one per prompt.
 */
describe('generateNetwork with two prompts sharing one edge type', () => {
  const codebook = {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        variables: { name: { name: 'Name', type: 'text' } },
      },
    },
    edge: {
      knows: {
        name: 'Knows',
        color: 'edge-color-seq-1',
        variables: {
          band: {
            name: 'Band',
            type: 'ordinal',
            options: [1, 2, 3, 4, 5, 6].map((value) => ({
              label: `Band ${value}`,
              value,
            })),
            validation: { required: true, unique: true },
          },
        },
      },
    },
  } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

  const census = {
    id: 'stage-census',
    type: 'DyadCensus',
    label: 'Census',
    prompts: [
      {
        id: 'p1',
        text: 'Do they know each other?',
        createEdge: 'knows',
        nodeTypes: ['person'],
      },
      {
        id: 'p2',
        text: 'Are they close?',
        createEdge: 'knows',
        nodeTypes: ['person'],
      },
    ],
  } as unknown as Stage;

  const threePeople = nameGenerator({
    behaviours: { minNodes: 3, maxNodes: 3 },
  });

  function bandsOf(
    optionCount: number,
  ): Parameters<typeof generateNetwork>[0]['codebook'] {
    return {
      ...codebook,
      edge: {
        knows: {
          name: 'Knows',
          color: 'edge-color-seq-1',
          variables: {
            band: {
              name: 'Band',
              type: 'ordinal',
              options: Array.from({ length: optionCount }, (_value, at) => ({
                label: `Band ${at + 1}`,
                value: at + 1,
              })),
              validation: { required: true, unique: true },
            },
          },
        },
      },
    } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];
  }

  it('creates one edge per pair, whichever prompt reached it first', () => {
    // The edge form gives each edge its band, which tells the edges apart.
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 3,
      codebook,
      stages: [threePeople, census, edgeFormAsking('band')],
      config: { censusEdgeProbability: { min: 1, max: 1 } },
    });

    const knows = network.edges.filter((edge) => edge.type === 'knows');
    const bands = knows.map((edge) => edge[entityAttributesProperty].band);

    // C(3, 2) = 3 pairs, answered twice over and joined once.
    expect(knows).toHaveLength(3);
    expect(new Set(bands).size).toBe(3);
  });

  it('records the second prompt as answered without drawing a second edge', () => {
    // The runtime pre-selects 'Yes' for a pair a sibling prompt already
    // connected and records that answer per prompt, so both prompts read as
    // answered for all three pairs while one edge joins each of them.
    const { stageMetadata } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 3,
      codebook,
      stages: [threePeople, census],
      config: { censusEdgeProbability: { min: 1, max: 1 } },
    });

    const meta = stageMetadata?.[1] as [number, string, string, boolean][];
    expect(meta).toHaveLength(6);
    expect(meta.every(([, , , answer]) => answer)).toBe(true);
    expect(new Set(meta.map(([promptIndex]) => promptIndex))).toEqual(
      new Set([0, 1]),
    );
  });

  it('accepts a value space covering the pairs once', () => {
    // Three values for the three edges the two prompts share between them.
    // Counting a pair set per prompt would refuse this for needing six.
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 3,
      codebook: bandsOf(3),
      stages: [threePeople, census, edgeFormAsking('band')],
      config: { censusEdgeProbability: { min: 1, max: 1 } },
    });

    expect(network.edges.filter((edge) => edge.type === 'knows')).toHaveLength(
      3,
    );
  });

  it('creates no more edges than a value space too small for the pairs allows', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 3,
      codebook: bandsOf(2),
      stages: [threePeople, census, edgeFormAsking('band')],
      config: { censusEdgeProbability: { min: 1, max: 1 } },
    });

    expect(network.edges).toHaveLength(2);
    expectEdgesWithinValues(network, 'band', 2);
  });
});

/**
 * Roster rows are drawn without replacement across the whole run — one shared
 * `usedRosterUids` set, whatever node type a stage builds — so a stage can be
 * left with fewer rows than its pool holds. These pin why the tallies still
 * keep roster keys inside each node type rather than assigning each key to the
 * first stage offering it: an earlier stage is not guaranteed to draw anything,
 * so a later type really can reach every shared row.
 */
describe('requiredEntityCounts with roster rows shared across node types', () => {
  const sharedRows = ['a', 'b', 'c'].map(rosterRow);

  function orgRoster(overrides: Record<string, unknown> = {}): Stage {
    return rosterStage({
      id: 'roster-org',
      subject: { entity: 'node', types: ['organization'] },
      behaviours: { minNodes: 3, maxNodes: 3 },
      ...overrides,
    });
  }

  const codebook = {
    node: {
      person: {
        name: 'Person',
        color: 'node-color-seq-1',
        variables: { name: { name: 'Name', type: 'text' } },
      },
      organization: {
        name: 'Organization',
        color: 'node-color-seq-2',
        variables: { flag: { name: 'Flag', type: 'boolean' } },
      },
    },
  } as unknown as Parameters<typeof generateNetwork>[0]['codebook'];

  const externalData = {
    'roster-person': sharedRows,
    'roster-org': sharedRows,
  };

  it('counts every shared row for a later node type', () => {
    const counts = countsAskedLater(
      [
        rosterStage({
          id: 'roster-person',
          behaviours: { minNodes: 0, maxNodes: 3 },
        }),
        orgRoster(),
      ],
      config,
      externalData,
    );

    expect(nodeCountFor(counts.node, 'organization', ['flag'])).toBe(3);
  });

  it('draws every shared row as organizations on some seed', () => {
    // The proof the count above is not merely safe but reachable: the person
    // stage may draw none of the three rows, and then all three build
    // organizations. Assigning each key to the first stage offering it would
    // count nothing for this type and let a `unique` variable through that runs
    // out of values partway through this very draw.
    const drawn = new Set<number>();
    for (let seed = 1; seed <= 50; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        seed,
        codebook,
        stages: [
          rosterStage({
            id: 'roster-person',
            behaviours: { minNodes: 0, maxNodes: 3 },
          }),
          orgRoster(),
        ],
        externalData,
      });
      drawn.add(
        network.nodes.filter((node) => node.type === 'organization').length,
      );
    }

    expect(Math.max(...drawn)).toBe(3);
  });
});
