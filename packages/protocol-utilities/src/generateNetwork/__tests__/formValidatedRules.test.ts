import { describe, expect, it } from 'vitest';

import {
  type ContentNodes,
  dynamicValueNameFor,
  type LocalizedString,
  printContentDocument,
  type Stage,
  type StructuralCodebook,
  TRUE_CASE,
  defaultNodeLabel,
  englishNodeLabelWording,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNetwork,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';
import { resolveGenerationConfig } from '../config.ts';
import type { ConstraintConflict } from '../constraints/error.ts';
import { analyseFeasibility } from '../constraints/feasibility.ts';
import { variablesNoFormAsks } from '../constraints/stageWrites.ts';

// The interview checks a variable's rules only when a form that shows the
// variable's field is submitted, and only against the values that the form
// reads (`getComparisonValue` in fresco-ui). Every rule but `required` passes
// a blank answer. A value that no form checks (a prompt's attributes, a
// roster row, a highlight, a Tie Strength Census answer) is present for the
// rules of the fields that read it, but its own rules apply to nothing. So a
// protocol is refused only when a participant cannot complete it, and the
// draw leaves blank only an answer that no value fits.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = [1, 2, 3, 4, 5];
const config = resolveGenerationConfig({ today: '2026-07-27' });

const PERSON = testId('person');
const KNOWS = testId('knows');

const NAME = testId('name');
const K1 = testId('k1');
const K2 = testId('k2');
const NEVER = testId('never');
/** Offers only true, and must be different from K2. */
const ONLY_TRUE = testId('only-true');
/** Unique, and must be the same as K1. */
const SAME_AS_K1 = testId('same-as-k1');
/** Unique and required, from 1 to 4. */
const N1 = testId('n1');
/** Required, may only be 1, and must be the same as N1. */
const N4 = testId('n4');
const X = testId('x');
/** Unique and required, and may only be 1. */
const U = testId('u');
/** Unique and required. */
const FLAG = testId('flag');
/** Unique, and not required. */
const OPTIONAL_FLAG = testId('optional-flag');
/** Unique. */
const HIGHLIGHT = testId('highlight');
const LAYOUT = testId('layout');

/** Unique and required. */
const EDGE_UNIQUE = testId('edge-unique');
/** One level. */
const STRENGTH = testId('strength');
/** One level, required, and must be different from Strength. */
const NOT_STRENGTH = testId('not-strength');
/** Unique, with two levels. */
const UNIQUE_STRENGTH = testId('unique-strength');

const en = (text: string): LocalizedString => ({ en: text });

const levels = (variable: string, count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: testId(`${variable}-${index}`),
    label: en(`Level ${index + 1}`),
    value: index + 1,
  }));

const codebook = {
  node: {
    [PERSON]: {
      name: 'Person',
      color: 'node-color-seq-1',
      shape: { default: 'circle' },
      ...defaultNodeLabel(englishNodeLabelWording()),
      variables: {
        [NAME]: { name: 'name', type: 'text', component: 'Text' },
        [K1]: { name: 'k1', type: 'boolean', component: 'Boolean' },
        [K2]: { name: 'k2', type: 'boolean', component: 'Boolean' },
        [NEVER]: { name: 'never', type: 'boolean', component: 'Boolean' },
        [ONLY_TRUE]: {
          name: 'only_true',
          type: 'boolean',
          component: 'Boolean',
          options: [{ id: testId('yes'), label: en('Yes'), value: true }],
          validation: { required: true, differentFrom: K2 },
        },
        [SAME_AS_K1]: {
          name: 'same_as_k1',
          type: 'boolean',
          component: 'Boolean',
          validation: { required: true, unique: true, sameAs: K1 },
        },
        [N1]: {
          name: 'n1',
          type: 'number',
          component: 'Number',
          validation: {
            required: true,
            unique: true,
            minValue: 1,
            maxValue: 4,
          },
        },
        [N4]: {
          name: 'n4',
          type: 'number',
          component: 'Number',
          validation: { required: true, sameAs: N1, minValue: 1, maxValue: 1 },
        },
        [X]: { name: 'x', type: 'boolean', component: 'Boolean' },
        [U]: {
          name: 'u',
          type: 'number',
          component: 'Number',
          validation: {
            required: true,
            unique: true,
            minValue: 1,
            maxValue: 1,
          },
        },
        [FLAG]: {
          name: 'flag',
          type: 'boolean',
          component: 'Boolean',
          validation: { required: true, unique: true },
        },
        [OPTIONAL_FLAG]: {
          name: 'optional_flag',
          type: 'boolean',
          component: 'Boolean',
          validation: { unique: true },
        },
        [HIGHLIGHT]: {
          name: 'highlight',
          type: 'boolean',
          component: 'Boolean',
          validation: { unique: true },
        },
      },
    },
  },
  edge: {
    [KNOWS]: {
      name: 'Knows',
      color: 'edge-color-seq-1',
      variables: {
        [EDGE_UNIQUE]: {
          name: 'edge_unique',
          type: 'boolean',
          component: 'Boolean',
          validation: { required: true, unique: true },
        },
        [STRENGTH]: {
          name: 'strength',
          type: 'ordinal',
          component: 'RadioGroup',
          options: levels('strength', 1),
        },
        [NOT_STRENGTH]: {
          name: 'not_strength',
          type: 'ordinal',
          component: 'RadioGroup',
          options: levels('not-strength', 1),
          validation: { required: true, differentFrom: STRENGTH },
        },
        [UNIQUE_STRENGTH]: {
          name: 'unique_strength',
          type: 'ordinal',
          component: 'RadioGroup',
          options: levels('unique-strength', 2),
          validation: { unique: true },
        },
      },
    },
  },
  layouts: { [LAYOUT]: { name: 'layout' } },
} as unknown as Codebook;

const field = (variable: string, prefix = '') =>
  ({ kind: 'field', fieldId: testId(`${prefix}field-${variable}`) }) as const;

/** A conditional section that shows `content` only while a value has no answer. */
const whenMissing = (
  variableId: string,
  content: ContentNodes,
): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId }),
    missing: content,
    versions: [],
    other: [],
  },
});

/** A conditional section that shows `content` only when a Boolean value is true. */
const whenTrue = (
  variableId: string,
  content: ContentNodes,
): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: dynamicValueNameFor({ kind: 'attribute', role: 'node', variableId }),
    missing: [],
    versions: [{ caseKey: TRUE_CASE, content }],
    other: [],
  },
});

const form = (content: ContentNodes, prefix = '') => {
  const asked = content.flatMap((node) =>
    node.kind === 'field'
      ? [node.fieldId]
      : node.kind === 'logic' && node.logic.kind === 'answers'
        ? [
            ...(node.logic.missing ?? []),
            ...node.logic.versions.flatMap(({ content: inner }) => inner),
          ].flatMap((inner) => (inner.kind === 'field' ? [inner.fieldId] : []))
        : [],
  );
  const variableOf = (fieldId: string) =>
    [
      NAME,
      K1,
      K2,
      ONLY_TRUE,
      SAME_AS_K1,
      N1,
      N4,
      X,
      U,
      FLAG,
      OPTIONAL_FLAG,
      EDGE_UNIQUE,
      NOT_STRENGTH,
      HIGHLIGHT,
    ].find((variable) => testId(`${prefix}field-${variable}`) === fieldId) ??
    fieldId;
  return {
    content: en(printContentDocument(content)),
    fields: asked.map((fieldId) => ({
      id: fieldId,
      variable: variableOf(fieldId),
      prompt: en('Question'),
    })),
  };
};

const nameGenerator = (
  id: string,
  content: ContentNodes,
  people: number,
  extra: {
    given?: Record<string, boolean>;
    panels?: unknown[];
  } = {},
): Stage =>
  ({
    id: testId(id),
    label: 'Name generator',
    type: 'NameGenerator',
    subject: { entity: 'node', types: [PERSON] },
    form: { title: en('Add a person'), ...form(content, `${id}-`) },
    prompts: [
      {
        id: testId(`${id}-prompt`),
        text: en('Who?'),
        ...(extra.given === undefined
          ? {}
          : {
              additionalAttributes: Object.entries(extra.given).map(
                ([variable, value]) => ({ variable, value }),
              ),
            }),
      },
    ],
    ...(extra.panels === undefined ? {} : { panels: extra.panels }),
    behaviours: { minNodes: people, maxNodes: people },
  }) as unknown as Stage;

const roster = (
  id: string,
  people: number,
  given?: Record<string, boolean>,
): Stage =>
  ({
    id: testId(id),
    label: 'Roster',
    type: 'NameGeneratorRoster',
    subject: { entity: 'node', types: [PERSON] },
    dataSource: 'roster-asset',
    prompts: [
      {
        id: testId(`${id}-prompt`),
        text: en('Who?'),
        ...(given === undefined
          ? {}
          : {
              additionalAttributes: Object.entries(given).map(
                ([variable, value]) => ({ variable, value }),
              ),
            }),
      },
    ],
    behaviours: { minNodes: people, maxNodes: people },
  }) as unknown as Stage;

/** The rows of a roster's data file: one for each value of `k2`, which gives K2 that value. */
const rosterRows = (k2: readonly boolean[]): NcNode[] =>
  k2.map(
    (value, index) =>
      ({
        [entityPrimaryKeyProperty]: `row-${index}`,
        type: PERSON,
        [entityAttributesProperty]: { [K2]: value },
      }) as unknown as NcNode,
  );

const alterForm = (id: string, content: ContentNodes): Stage =>
  ({
    id: testId(id),
    label: 'About each person',
    type: 'AlterForm',
    subject: { entity: 'node', types: [PERSON] },
    form: form(content, `${id}-`),
  }) as unknown as Stage;

const dyadCensus = (id: string): Stage =>
  ({
    id: testId(id),
    label: 'Who knows whom',
    type: 'DyadCensus',
    prompts: [
      {
        id: testId(`${id}-prompt`),
        text: en('Know?'),
        createEdge: KNOWS,
        nodeTypes: [PERSON],
      },
    ],
  }) as unknown as Stage;

const tieStrengthCensus = (id: string, edgeVariable: string): Stage =>
  ({
    id: testId(id),
    label: 'How close',
    type: 'TieStrengthCensus',
    prompts: [
      {
        id: testId(`${id}-prompt`),
        text: en('How close?'),
        createEdge: KNOWS,
        nodeTypes: [PERSON],
        edgeVariable,
        negativeLabel: en('Not at all'),
      },
    ],
  }) as unknown as Stage;

const alterEdgeForm = (id: string, content: ContentNodes): Stage =>
  ({
    id: testId(id),
    label: 'About each relationship',
    type: 'AlterEdgeForm',
    subject: { entity: 'edge', type: KNOWS },
    form: form(content, `${id}-`),
  }) as unknown as Stage;

const networkComposer = (id: string, edgeFields: string[]): Stage =>
  ({
    id: testId(id),
    label: 'Compose',
    type: 'NetworkComposer',
    nodes: [
      {
        id: testId(`${id}-person`),
        subject: { entity: 'node', type: PERSON },
        label: en('Person'),
        quickAdd: NAME,
      },
    ],
    layout: LAYOUT,
    background: { circles: true },
    behaviours: { minNodes: 3, maxNodes: 3 },
    edges: [
      {
        id: testId(`${id}-edge`),
        subject: { entity: 'edge', type: KNOWS },
        label: en('Knows'),
        form: {
          fields: edgeFields.map((variable) => ({
            id: testId(`${id}-field-${variable}`),
            variable,
            prompt: en('Question'),
          })),
        },
      },
    ],
  }) as unknown as Stage;

const sociogram = (id: string): Stage =>
  ({
    id: testId(id),
    label: 'Sociogram',
    type: 'Sociogram',
    subject: { entity: 'node', types: [PERSON] },
    layout: LAYOUT,
    background: { concentricCircles: 3 },
    prompts: [
      {
        id: testId(`${id}-prompt`),
        text: en('Tap the people you trust'),
        highlight: [
          { id: testId(`${id}-highlight`), type: PERSON, variable: HIGHLIGHT },
        ],
      },
    ],
  }) as unknown as Stage;

const conflictsOf = (stages: Stage[]): ConstraintConflict[] =>
  analyseFeasibility(codebook as unknown as StructuralCodebook, stages, config);

const reasonsOf = (stages: Stage[]) =>
  conflictsOf(stages).map(({ reasonCode, variableNames }) => ({
    reasonCode,
    variableNames,
  }));

const networks = (stages: Stage[]): NcNetwork[] =>
  SEEDS.map(
    (seed) =>
      generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: { censusEdgeProbability: { min: 1, max: 1 } },
      }).network,
  );

const nodesOf = (network: NcNetwork) =>
  network.nodes.map((node) => node[entityAttributesProperty]);

const edgesOf = (network: NcNetwork) =>
  network.edges.map((edge) => edge[entityAttributesProperty]);

describe('a Name Generator form compares with the values that its prompt gives, as a quick-add field does', () => {
  it('is refused for a rule that no answer can meet against those values', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-'), field(ONLY_TRUE, 'ng-')], 2, {
        given: { [K2]: true },
      }),
    ];
    expect(reasonsOf(stages)).toEqual([
      { reasonCode: 'fixedCompletion', variableNames: ['k2', 'only_true'] },
    ]);
  });

  it('is still refused where a later form compares with the stored value', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-')], 2, { given: { [K2]: true } }),
      alterForm('alter', [field(ONLY_TRUE, 'alter-')]),
    ];
    expect(reasonsOf(stages)).toEqual([
      { reasonCode: 'fixedCompletion', variableNames: ['k2', 'only_true'] },
    ]);
  });

  it('draws an answer that meets the rule against the prompt value', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-'), field(SAME_AS_K1, 'ng-')], 1, {
        given: { [K1]: true },
      }),
    ];
    for (const network of networks(stages)) {
      const answers = nodesOf(network).map((node) => node[SAME_AS_K1]);
      expect(answers).toEqual([true]);
    }
  });
});

describe('a unique edge answer is counted only on the edges that a form asks', () => {
  it('leaves out the edges created after the only form that asks it', () => {
    const stages = [
      nameGenerator('ng1', [field(NAME, 'ng1-')], 2),
      dyadCensus('dc1'),
      alterEdgeForm('aef', [field(EDGE_UNIQUE, 'aef-')]),
      nameGenerator('ng2', [field(NAME, 'ng2-')], 2),
      dyadCensus('dc2'),
    ];
    expect(reasonsOf(stages)).toEqual([]);
  });

  it('counts every edge that exists when the form runs, and creates no more than its values allow', () => {
    // No stage requires an edge, so the protocol is not refused. The two
    // censuses create no more edges than the form's two values allow, and the
    // form gives each of them its own value.
    const stages = [
      nameGenerator('ng1', [field(NAME, 'ng1-')], 2),
      dyadCensus('dc1'),
      nameGenerator('ng2', [field(NAME, 'ng2-')], 2),
      dyadCensus('dc2'),
      alterEdgeForm('aef', [field(EDGE_UNIQUE, 'aef-')]),
    ];
    expect(reasonsOf(stages)).toEqual([]);
    for (const network of networks(stages)) {
      const answers = edgesOf(network).map((edge) => edge[EDGE_UNIQUE]);
      expect(answers).toHaveLength(2);
      expect(new Set(answers)).toEqual(new Set([true, false]));
    }
  });
});

describe('a sameAs rule narrows the unique values only of the people whose form checks it', () => {
  it('is not refused when only some people are asked both answers', () => {
    const stages = [
      nameGenerator('ng1', [field(NAME, 'ng1-'), field(N1, 'ng1-')], 3),
      nameGenerator(
        'ng2',
        [field(NAME, 'ng2-'), field(N1, 'ng2-'), field(N4, 'ng2-')],
        1,
      ),
    ];
    expect(reasonsOf(stages)).toEqual([]);
  });

  it('is refused when every person who is asked must take the one value', () => {
    const stages = [
      nameGenerator(
        'ng2',
        [field(NAME, 'ng2-'), field(N1, 'ng2-'), field(N4, 'ng2-')],
        2,
      ),
    ];
    expect(reasonsOf(stages)).toEqual([
      { reasonCode: 'insufficientUniqueValues', variableNames: ['n1', 'n4'] },
    ]);
  });
});

describe('a value that people added from a data file may carry', () => {
  const panelMapping = (variables: string[]) => ({
    id: testId('panel'),
    title: en('Known'),
    dataSource: 'file',
    columnMapping: variables.map((variable) => ({
      column: `column-${variable}`,
      variable,
    })),
  });
  const panel = panelMapping([X]);
  const hiddenWhenX = alterForm('alter', [
    whenMissing(X, [field(U, 'alter-')]),
  ]);

  it('is not read as always missing where a column of the panel is mapped to it', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-')], 3, { panels: [panel] }),
      hiddenWhenX,
    ];
    expect(reasonsOf(stages)).toEqual([]);
  });

  it('is always missing where no column of the panel is mapped to it', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-')], 3, {
        panels: [panelMapping([K1])],
      }),
      hiddenWhenX,
    ];
    expect(reasonsOf(stages)).toEqual([
      { reasonCode: 'insufficientUniqueValues', variableNames: ['u'] },
    ]);
  });

  it('is always missing without the panel, so the field is asked of everyone', () => {
    const stages = [nameGenerator('ng', [field(NAME, 'ng-')], 3), hiddenWhenX];
    expect(reasonsOf(stages)).toEqual([
      { reasonCode: 'insufficientUniqueValues', variableNames: ['u'] },
    ]);
  });

  it('is not counted against the form that people from the file skip', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-'), field(U, 'ng-')], 3, {
        panels: [panel],
      }),
    ];
    expect(reasonsOf(stages)).toEqual([]);
  });
});

describe('an edge rule compares only with the values that its own edges carry', () => {
  it('is not refused against a Tie Strength answer on other edges', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-')], 3),
      tieStrengthCensus('tsc', STRENGTH),
      networkComposer('nc', [NOT_STRENGTH]),
    ];
    expect(reasonsOf(stages)).toEqual([]);
  });
});

describe('a value that a stage gives without a form is drawn without its own rules', () => {
  it('lets the participant highlight anyone', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-')], 3),
      sociogram('s'),
    ];
    for (const network of networks(stages)) {
      for (const node of nodesOf(network)) {
        expect(typeof node[HIGHLIGHT]).toBe('boolean');
      }
    }
  });

  it('lets the participant highlight anyone, even where a form may ask it', () => {
    // The Alter Form asks the highlight only once Never is true, which it
    // never is, so the highlight keeps its rules but no form checks them
    // where the Sociogram gives it.
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-')], 3),
      alterForm('alter', [whenTrue(NEVER, [field(HIGHLIGHT, 'alter-')])]),
      sociogram('s'),
    ];
    for (const network of networks(stages)) {
      for (const node of nodesOf(network)) {
        expect(typeof node[HIGHLIGHT]).toBe('boolean');
      }
    }
  });

  it('gives every Tie Strength edge an answer', () => {
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-')], 4),
      tieStrengthCensus('tsc', UNIQUE_STRENGTH),
    ];
    for (const network of networks(stages)) {
      const edges = edgesOf(network);
      expect(edges.length).toBe(6);
      for (const edge of edges) {
        expect([1, 2]).toContain(edge[UNIQUE_STRENGTH]);
      }
    }
  });
});

describe('a roster asks nothing', () => {
  it('is not refused for the rules of the values it gives', () => {
    expect(reasonsOf([roster('roster', 3, { [FLAG]: true })])).toEqual([]);
    expect(reasonsOf([roster('roster', 3)])).toEqual([]);
    // No form asks Only true, so its rule against K2 applies to nothing.
    expect(reasonsOf([roster('roster', 3, { [K2]: true })])).toEqual([]);
  });

  it('is refused once a later form asks every person the unique answer', () => {
    const stages = [
      roster('roster', 3),
      alterForm('alter', [field(FLAG, 'alter-')]),
    ];
    expect(reasonsOf(stages)).toEqual([
      { reasonCode: 'insufficientUniqueValues', variableNames: ['flag'] },
    ]);
  });

  // A roster stage has no form: its schema has no `form` key, and the
  // interview adds a row without showing one. A `form` on a hand-built roster
  // stage is therefore not read as asking its fields, so their rules apply to
  // nothing and the draw takes the rows as they are.
  it('does not read a form on its own stage, which the interview never shows', () => {
    const withForm = (content: ContentNodes, people: number) =>
      ({
        ...roster('roster', people),
        form: form(content, 'roster-'),
      }) as unknown as Stage;

    expect(reasonsOf([withForm([field(FLAG, 'roster-')], 3)])).toEqual([]);
    expect(
      variablesNoFormAsks(codebook, [
        withForm([field(FLAG, 'roster-')], 3),
      ]).node.get(PERSON),
    ).toContain(FLAG);

    // Only true offers only true and must be different from K2, so a form
    // that showed it could not be completed for a row that gives K2 = true.
    const stages = [withForm([field(ONLY_TRUE, 'roster-')], 2)];
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        externalData: { [testId('roster')]: rosterRows([true, true]) },
      });
      expect(nodesOf(network).map((node) => node[K2])).toEqual([true, true]);
    }
  });

  // The participant chooses whom to add, so the draw adds the rows that the
  // later form can complete before any other. For a row that gives K2 = true,
  // no answer fits Only true, which offers only true and must be different
  // from K2.
  it('adds the rows that a later form can complete', () => {
    const stages = [
      roster('roster', 2),
      alterForm('alter', [field(ONLY_TRUE, 'alter-')]),
    ];
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        externalData: {
          [testId('roster')]: rosterRows([true, false, true, false]),
        },
      });
      expect(
        nodesOf(network).map((node) => [node[K2], node[ONLY_TRUE]]),
      ).toEqual([
        [false, true],
        [false, true],
      ]);
    }
  });
  // A later form shows the row's value as the field's initial value, and the
  // participant can change it there. So a row that gives K2 = true can be
  // completed when the form also shows K2, and the draw changes K2 to fit.
  it('adds rows whose value the later form shows, and changes that value to fit', () => {
    const stages = [
      roster('roster', 2),
      alterForm('alter', [field(K2, 'alter-'), field(ONLY_TRUE, 'alter-')]),
    ];
    expect(reasonsOf(stages)).toEqual([]);
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        externalData: { [testId('roster')]: rosterRows([true, true]) },
      });
      expect(
        nodesOf(network).map((node) => [node[K2], node[ONLY_TRUE]]),
      ).toEqual([
        [false, true],
        [false, true],
      ]);
    }
  });

  // The interview does not let the participant add fewer people than the
  // stage's minimum. When no row that the later form can complete is left, the
  // draw adds a row that it cannot complete and leaves Only true blank, since
  // no answer fits.
  it('adds a row that it cannot complete when no other row is left', () => {
    const stages = [
      roster('roster', 2),
      alterForm('alter', [field(ONLY_TRUE, 'alter-')]),
    ];
    expect(reasonsOf(stages)).toEqual([]);
    for (const seed of SEEDS) {
      const drawn = (rows: boolean[]) =>
        nodesOf(
          generateNetwork({
            ...ENGLISH_FORMS,
            codebook,
            stages,
            seed,
            externalData: { [testId('roster')]: rosterRows(rows) },
          }).network,
        ).map((node) => [node[K2], node[ONLY_TRUE] ?? null]);

      expect(drawn([true, false, true])).toEqual([
        [false, true],
        [true, null],
      ]);
      expect(drawn([true, true])).toEqual([
        [true, null],
        [true, null],
      ]);
    }
  });
});

describe('a unique answer that a participant must give', () => {
  it('is refused when the values that prompts give leave too few', () => {
    const stages = [
      nameGenerator('given', [field(NAME, 'given-')], 1, {
        given: { [FLAG]: true },
      }),
      nameGenerator('asked', [field(NAME, 'asked-'), field(FLAG, 'asked-')], 2),
    ];
    expect(reasonsOf(stages)).toEqual([
      { reasonCode: 'insufficientUniqueValues', variableNames: ['flag'] },
    ]);
  });

  it('is not refused when the prompt gives its value after the form asks it', () => {
    const stages = [
      nameGenerator('asked', [field(NAME, 'asked-'), field(FLAG, 'asked-')], 2),
      nameGenerator('given', [field(NAME, 'given-')], 1, {
        given: { [FLAG]: true },
      }),
    ];
    expect(reasonsOf(stages)).toEqual([]);
  });

  it('is not refused when the answer may be left blank', () => {
    const stages = [
      nameGenerator(
        'asked',
        [field(NAME, 'asked-'), field(OPTIONAL_FLAG, 'asked-')],
        3,
      ),
    ];
    expect(reasonsOf(stages)).toEqual([]);
  });

  it('is refused when it is required and there are too few values', () => {
    const stages = [
      nameGenerator('asked', [field(NAME, 'asked-'), field(FLAG, 'asked-')], 3),
    ];
    expect(reasonsOf(stages)).toEqual([
      { reasonCode: 'insufficientUniqueValues', variableNames: ['flag'] },
    ]);
  });
});

describe('a value that a later form asks again', () => {
  it('steers the answers drawn now towards the rule that form checks', () => {
    // The first person is given Same as K1 = true and is asked K1. The second
    // person answers Same as K1 = false, so when the last form asks the first
    // person Same as K1 again, only true is left, which must equal K1.
    const stages = [
      nameGenerator('ng1', [field(NAME, 'ng1-'), field(K1, 'ng1-')], 1, {
        given: { [SAME_AS_K1]: true },
      }),
      nameGenerator('ng2', [field(NAME, 'ng2-'), field(SAME_AS_K1, 'ng2-')], 1),
      alterForm('alter', [whenMissing(NEVER, [field(SAME_AS_K1, 'alter-')])]),
    ];
    for (const network of networks(stages)) {
      const [first, second] = nodesOf(network) as [
        Record<string, VariableValue>,
        Record<string, VariableValue>,
      ];
      expect(second[SAME_AS_K1]).toBe(false);
      expect(first[K1]).toBe(true);
      expect(first[SAME_AS_K1]).toBe(true);
    }
  });
});

describe('an entity carries only the values that some stage writes', () => {
  it('leaves empty every edge variable that no stage writes', () => {
    // The Tie Strength Census writes Strength, and nothing writes the other
    // edge variables, so a census edge carries Strength alone.
    const stages = [
      nameGenerator('ng', [field(NAME, 'ng-')], 3),
      tieStrengthCensus('tsc', STRENGTH),
    ];
    for (const network of networks(stages)) {
      expect(network.edges.length).toBeGreaterThan(0);
      for (const edge of edgesOf(network)) {
        expect(Object.keys(edge)).toEqual([STRENGTH]);
      }
    }
  });

  it('gives a person from a data-file panel exactly the mapped attributes and the prompt values', () => {
    // The interview adds a panel row's attributes and the prompt's values,
    // and shows no form for that person.
    const rows: NcNode[] = ['r1', 'r2', 'r3'].map((uid) => ({
      [entityPrimaryKeyProperty]: uid,
      type: PERSON,
      [entityAttributesProperty]: { [X]: true },
    }));
    const stage = nameGenerator('ng', [field(NAME, 'ng-')], 3, {
      given: { [K1]: true },
      panels: [
        {
          id: testId('panel'),
          title: en('Known'),
          dataSource: 'file',
          columnMapping: [{ column: 'column-x', variable: X }],
        },
      ],
    });
    let picked = 0;
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [stage],
        seed,
        externalData: { [stage.id]: rows },
      });
      for (const node of network.nodes) {
        if (!['r1', 'r2', 'r3'].includes(node[entityPrimaryKeyProperty])) {
          continue;
        }
        picked += 1;
        expect(node[entityAttributesProperty]).toEqual({
          [X]: true,
          [K1]: true,
        });
      }
    }
    expect(picked).toBeGreaterThan(0);
  });
});

describe('a stage adds no more people than the unique values allow, and never fewer than it requires', () => {
  const askingFlag = (id: string, minNodes: number, maxNodes: number) =>
    ({
      ...nameGenerator(id, [field(NAME, `${id}-`), field(FLAG, `${id}-`)], 0),
      behaviours: { minNodes, maxNodes },
    }) as unknown as Stage;

  const flagsOf = (network: NcNetwork) =>
    nodesOf(network).map((node) => node[FLAG]);

  it('is not refused, and stops once the values are spent, where the stage requires nobody', () => {
    // A unique Boolean has two values, and the stage may add up to eight
    // people.
    const stages = [askingFlag('ng', 0, 8)];
    expect(reasonsOf(stages)).toEqual([]);
    for (const network of networks(stages)) {
      const flags = flagsOf(network);
      expect(flags.length).toBeLessThanOrEqual(2);
      expect(new Set(flags).size).toBe(flags.length);
      expect(flags.every((flag) => typeof flag === 'boolean')).toBe(true);
    }
  });

  it('adds the people that it requires when the values allow them', () => {
    const stages = [askingFlag('ng', 2, 8)];
    expect(reasonsOf(stages)).toEqual([]);
    for (const network of networks(stages)) {
      expect(new Set(flagsOf(network))).toEqual(new Set([true, false]));
    }
  });

  it('is refused where the people that it requires need more values than there are', () => {
    expect(reasonsOf([askingFlag('ng', 3, 8)])).toEqual([
      { reasonCode: 'insufficientUniqueValues', variableNames: ['flag'] },
    ]);
  });

  it('keeps a value for each person whom a later stage requires', () => {
    // The second stage requires one person, so the first stops after one.
    const stages = [askingFlag('first', 0, 8), askingFlag('second', 1, 1)];
    expect(reasonsOf(stages)).toEqual([]);
    for (const network of networks(stages)) {
      const second = network.nodes.filter(
        (node) => node.stageId === testId('second'),
      );
      expect(second).toHaveLength(1);
      const flags = flagsOf(network);
      expect(flags.length).toBeLessThanOrEqual(2);
      expect(new Set(flags).size).toBe(flags.length);
      expect(flags.every((flag) => typeof flag === 'boolean')).toBe(true);
    }
  });
});

describe('a stage that has skip logic and runs', () => {
  const askingFlag = (
    id: string,
    minNodes: number,
    maxNodes: number,
    skipLogic?: unknown,
  ) =>
    ({
      ...nameGenerator(id, [field(NAME, `${id}-`), field(FLAG, `${id}-`)], 0),
      behaviours: { minNodes, maxNodes },
      ...(skipLogic === undefined ? {} : { skipLogic }),
    }) as unknown as Stage;
  // Shows the stage in every interview: no rule can fail.
  const alwaysShown = {
    action: 'SHOW',
    filter: { join: 'AND', rules: [] },
  };

  it('adds the people that it requires, and an earlier stage keeps a value for each of them', () => {
    const stages = [
      askingFlag('first', 0, 8),
      askingFlag('second', 2, 2, alwaysShown),
    ];
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        respectSkipLogicAndFiltering: true,
      });
      const second = network.nodes.filter(
        (node) => node.stageId === testId('second'),
      );
      expect(second).toHaveLength(2);
      const flags = nodesOf(network).map((node) => node[FLAG]);
      expect(new Set(flags).size).toBe(flags.length);
      expect(flags.every((flag) => typeof flag === 'boolean')).toBe(true);
    }
  });

  it('adds the people that it requires even once the values are spent', () => {
    // Feasibility reads the second stage as one that may be skipped, so the
    // protocol is not refused. The first stage requires one person, and
    // leaves one value for the two people whom the second requires.
    const stages = [
      askingFlag('first', 1, 8),
      askingFlag('second', 2, 2, alwaysShown),
    ];
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        respectSkipLogicAndFiltering: true,
      });
      const second = network.nodes.filter(
        (node) => node.stageId === testId('second'),
      );
      expect(second).toHaveLength(2);
    }
  });
});

describe('a Name Generator with a data-file panel', () => {
  const stage = {
    ...nameGenerator('ng', [field(NAME, 'ng-'), field(FLAG, 'ng-')], 0, {
      panels: [
        {
          id: testId('panel'),
          title: en('Known'),
          dataSource: 'file',
          columnMapping: [{ column: 'column-x', variable: X }],
        },
      ],
    }),
    behaviours: { minNodes: 0, maxNodes: 8 },
  } as unknown as Stage;
  const rows: NcNode[] = ['r1', 'r2', 'r3', 'r4'].map((uid) => ({
    [entityPrimaryKeyProperty]: uid,
    type: PERSON,
    [entityAttributesProperty]: { [X]: true },
  }));
  const isRow = (node: NcNode) =>
    rows.some(
      (row) => row[entityPrimaryKeyProperty] === node[entityPrimaryKeyProperty],
    );

  it('makes up no more people than the unique values allow for the answers that its form asks', () => {
    // The participant may add everyone from the panel, so the protocol is
    // not refused. A person whom the generator makes up is asked the form.
    expect(reasonsOf([stage])).toEqual([]);
    for (const network of networks([stage])) {
      const flags = nodesOf(network).map((node) => node[FLAG]);
      expect(flags.length).toBeLessThanOrEqual(2);
      expect(new Set(flags).size).toBe(flags.length);
      expect(flags.every((flag) => typeof flag === 'boolean')).toBe(true);
    }
  });

  it('still adds people from the panel, who answer nothing, once the values are spent', () => {
    let fromPanel = 0;
    for (const seed of SEEDS) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [stage],
        seed,
        externalData: { [stage.id]: rows },
      });
      const madeUp = network.nodes.filter((node) => !isRow(node));
      const flags = madeUp.map((node) => node[entityAttributesProperty][FLAG]);
      expect(flags.length).toBeLessThanOrEqual(2);
      expect(new Set(flags).size).toBe(flags.length);
      expect(flags.every((flag) => typeof flag === 'boolean')).toBe(true);
      fromPanel += network.nodes.length - madeUp.length;
    }
    expect(fromPanel).toBeGreaterThan(SEEDS.length * 2);
  });
});

describe('a unique answer held equal to a value that the prompt gives', () => {
  const quickAdd = (people: [number, number]): Stage =>
    ({
      id: testId('qa'),
      label: 'Quick add',
      type: 'NameGeneratorQuickAdd',
      subject: { entity: 'node', types: [PERSON] },
      quickAdd: SAME_AS_K1,
      prompts: [
        {
          id: testId('qa-prompt'),
          text: en('Who?'),
          additionalAttributes: [{ variable: K1, value: true }],
        },
      ],
      behaviours: { minNodes: people[0], maxNodes: people[1] },
    }) as unknown as Stage;
  const asking = (people: [number, number]): Stage =>
    ({
      ...nameGenerator(
        'ng',
        [field(NAME, 'ng-'), field(SAME_AS_K1, 'ng-')],
        0,
        {
          given: { [K1]: true },
        },
      ),
      behaviours: { minNodes: people[0], maxNodes: people[1] },
    }) as unknown as Stage;

  it.each([
    ['a Name Generator form', asking],
    ['a quick-add field', quickAdd],
  ])('is refused in %s when the stage requires two people', (_, stage) => {
    expect(reasonsOf([stage([2, 2])])).toEqual([
      {
        reasonCode: 'insufficientUniqueValues',
        variableNames: ['k1', 'same_as_k1'],
      },
    ]);
  });

  it.each([
    ['a Name Generator form', asking],
    ['a quick-add field', quickAdd],
  ])('adds one person in %s when the stage requires nobody', (_, stage) => {
    const stages = [stage([0, 8])];
    expect(reasonsOf(stages)).toEqual([]);
    for (const network of networks(stages)) {
      const answers = nodesOf(network).map((node) => node[SAME_AS_K1]);
      expect(answers.length).toBeLessThanOrEqual(1);
      expect(answers.every((answer) => answer === true)).toBe(true);
    }
  });
});
