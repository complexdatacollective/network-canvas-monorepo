import { describe, expect, it } from 'vitest';

import {
  type ContentNodes,
  dynamicValueNameFor,
  type LocalizedString,
  printContentDocument,
  type Stage,
  TRUE_CASE,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  type NcNetwork,
  type NcNode,
  type VariableValue,
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';
import { ValueGenerator } from '../../ValueGenerator.ts';
import { resolveGenerationConfig } from '../config.ts';
import { buildEntityConstraints } from '../constraints/buildConstraints.ts';
import { SyntheticDataConstraintError } from '../constraints/error.ts';
import { scopeKey } from '../constraints/generateEntityAttributes.ts';
import { UniqueRegistry } from '../constraints/uniqueRegistry.ts';
import type {
  GenerationContext,
  NetworkDraft,
  StageOfType,
} from '../context.ts';
import {
  handleAlterForm,
  handleNameGenerators,
  handleOrdinalBin,
} from '../stageHandlers.ts';
import { uniqueSlotFor } from '../uniqueClaims.ts';

// While a form is on screen, an answer to a field that the form asks but
// hides is not one that the entity keeps: the interview reads no answer for
// it, and clears it when the form is submitted. So the unique value of such
// an answer does not stop a field that the form shows from taking that
// value. Here A is unique and may only be 1, and B must be the same as A:
// when a form hides A and shows B, A is absent, so B is held to none of A's
// rules, and the form is answered.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);

const PERSON = 'person';
const KNOWS = 'knows';

const NAME = testId('name');
const CLOSE = testId('close');
const NEVER = testId('never');
const HIDE_A = testId('hide-a');
const H = testId('h');
const K = testId('k');
const X = testId('x');
/** Unique, from 1 to 3. */
const RANK = testId('rank');
/** Must be the same as Rank, so it shares Rank's claims. */
const RANK_TWIN = testId('rank-twin');
/** Unique, and sorted by a binning stage as well as asked by forms. */
const BAND = testId('band');
/** Unique, from 1 to 3, with no values between. */
const LEVEL = testId('level');
/** Must be the same as Level. */
const LEVEL_TWIN = testId('level-twin');
/** Unique, and may only be 1. */
const A = testId('a');
/** Must be the same as A, so it is issued from A's values. */
const B = testId('b');

const levels = [
  { label: 'One', value: 1 },
  { label: 'Two', value: 2 },
  { label: 'Three', value: 3 },
];

const variables = {
  [NAME]: { name: 'name', type: 'text' },
  [CLOSE]: { name: 'close', type: 'boolean' },
  [NEVER]: { name: 'never', type: 'boolean' },
  [HIDE_A]: { name: 'hide_a', type: 'boolean' },
  [A]: {
    name: 'a',
    type: 'number',
    validation: { unique: true, minValue: 1, maxValue: 1 },
  },
  [B]: { name: 'b', type: 'number', validation: { sameAs: A } },
  [H]: { name: 'h', type: 'boolean' },
  [K]: { name: 'k', type: 'boolean' },
  [X]: { name: 'x', type: 'boolean' },
  [RANK]: {
    name: 'rank',
    type: 'number',
    validation: { unique: true, minValue: 1, maxValue: 3 },
  },
  [RANK_TWIN]: {
    name: 'rank_twin',
    type: 'number',
    validation: { sameAs: RANK },
  },
  [LEVEL]: {
    name: 'level',
    type: 'ordinal',
    options: levels,
    validation: { unique: true },
  },
  [LEVEL_TWIN]: {
    name: 'level_twin',
    type: 'ordinal',
    options: levels,
    validation: { sameAs: LEVEL },
  },
  [BAND]: {
    name: 'band',
    type: 'ordinal',
    options: [
      { label: 'Low', value: 1 },
      { label: 'High', value: 2 },
    ],
    validation: { unique: true },
  },
};

const codebook = {
  ego: { variables },
  node: { [PERSON]: { color: 'node-color-seq-1', variables } },
  edge: { [KNOWS]: { color: 'edge-color-seq-1', variables } },
} as unknown as Codebook;

const en = (text: string): LocalizedString => ({ en: text });

const field = (variable: string) =>
  ({ kind: 'field', fieldId: `field-${variable}` }) as const;

/** A logic block that shows `content` only when a Boolean value is true. */
const whenTrue = (
  role: 'ego' | 'node',
  variableId: string,
  content: ContentNodes,
): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: dynamicValueNameFor({ kind: 'attribute', role, variableId }),
    missing: [],
    versions: [{ caseKey: TRUE_CASE, content }],
    other: [],
  },
});

/** A logic block that shows `content` only while a value has no answer. */
const whenMissing = (
  role: 'ego' | 'node',
  variableId: string,
  content: ContentNodes,
): ContentNodes[number] => ({
  kind: 'logic',
  logic: {
    kind: 'answers',
    value: dynamicValueNameFor({ kind: 'attribute', role, variableId }),
    missing: content,
    versions: [],
    other: [],
  },
});

const form = (content: ContentNodes, asked: string[]) => ({
  content: en(printContentDocument(content)),
  fields: asked.map((variable) => ({
    id: `field-${variable}`,
    variable,
    prompt: en('Question'),
  })),
});

const nameGenerator = (
  content: ContentNodes,
  asked: string[],
  people: number,
  id = 'name-generator',
): Stage =>
  ({
    id: testId(id),
    label: en('Name generator'),
    type: 'NameGenerator',
    subject: { entity: 'node', type: PERSON },
    form: { title: en('Add a person'), ...form(content, asked) },
    prompts: [
      {
        id: testId(`${id}-prompt`),
        text: en('Who?'),
        additionalAttributes: [{ variable: CLOSE, value: true }],
      },
    ],
    behaviours: { minNodes: people, maxNodes: people },
  }) as unknown as Stage;

const alterForm = (id: string, content: ContentNodes, asked: string[]): Stage =>
  ({
    id: testId(id),
    label: en('About each person'),
    type: 'AlterForm',
    subject: { entity: 'node', type: PERSON },
    form: form(content, asked),
  }) as unknown as Stage;

const dyadCensus = {
  id: testId('dyad-census'),
  label: en('Who knows whom'),
  type: 'DyadCensus',
  subject: { entity: 'node', type: PERSON },
  prompts: [
    {
      id: testId('dyad-census-prompt'),
      text: en('Do they know each other?'),
      createEdge: KNOWS,
    },
  ],
} as unknown as Stage;

const alterEdgeForm = (
  id: string,
  content: ContentNodes,
  asked: string[],
): Stage =>
  ({
    id: testId(id),
    label: en('About each relationship'),
    type: 'AlterEdgeForm',
    subject: { entity: 'edge', type: KNOWS },
    form: form(content, asked),
  }) as unknown as Stage;

/**
 * Generates with every seed, and returns the attributes that `pick` reads
 * from each network. A seed that the generator refuses is a failure, named
 * with the conflicts that refused it.
 */
const generated = (
  stages: Stage[],
  pick: (network: NcNetwork) => Record<string, VariableValue>[],
) => {
  const refused: string[] = [];
  const entities: Record<string, VariableValue>[] = [];
  for (const seed of SEEDS) {
    try {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages,
        seed,
        config: {
          censusEdgeProbability: { min: 1, max: 1 },
          nodeCount: { min: 2, max: 2 },
        },
      });
      entities.push(...pick(network));
    } catch (error) {
      if (!(error instanceof SyntheticDataConstraintError)) throw error;
      refused.push(`seed ${seed}: ${JSON.stringify(error.conflicts)}`);
    }
  }
  expect(refused).toEqual([]);
  expect(entities.length).toBeGreaterThan(0);
  return entities;
};

const nodesOf = (network: NcNetwork) =>
  network.nodes.map((node) => node[entityAttributesProperty]);
const edgesOf = (network: NcNetwork) =>
  network.edges.map((edge) => edge[entityAttributesProperty]);

describe('a unique answer that the form hides does not block an answer that it shows', () => {
  it('on an Alter Form, when an earlier Alter Form stored the answer', () => {
    // One person, so A's one value is enough for everyone.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 1),
      alterForm('first-alter-form', [field(A)], [A]),
      alterForm(
        'second-alter-form',
        [whenTrue('node', NEVER, [field(A)]), field(B)],
        [A, B],
      ),
    ];
    for (const node of generated(stages, nodesOf)) {
      expect(typeof node[B]).toBe('number');
      expect(node).not.toHaveProperty(A);
    }
  });

  it('on an Alter Edge Form, when an earlier Alter Edge Form stored the answer', () => {
    // Two people make one edge. B is asked only in a block that every edge
    // shows (an ego value that no form asks is always missing), so the edge
    // is not given B when it is created.
    const stages = [
      nameGenerator([field(NAME)], [NAME], 2),
      dyadCensus,
      alterEdgeForm('first-edge-form', [field(A)], [A]),
      alterEdgeForm(
        'second-edge-form',
        [
          whenTrue('ego', NEVER, [field(A)]),
          whenMissing('ego', NEVER, [field(B)]),
        ],
        [A, B],
      ),
    ];
    const edges = generated(stages, edgesOf);
    expect(edges).toHaveLength(SEEDS.length);
    for (const edge of edges) {
      expect(typeof edge[B]).toBe('number');
      expect(edge).not.toHaveProperty(A);
    }
  });

  it('on a name generator form, when an earlier block of the same form drew the answer', () => {
    // A is asked while Hide A has no answer, and B once Hide A is true,
    // which hides A.
    const stages = [
      nameGenerator(
        [
          field(NAME),
          whenMissing('node', HIDE_A, [field(A)]),
          whenTrue('node', CLOSE, [field(HIDE_A)]),
          whenTrue('node', HIDE_A, [field(B)]),
        ],
        [NAME, A, HIDE_A, B],
        1,
      ),
    ];
    const nodes = generated(stages, nodesOf);
    // Some people are asked B, so the check below is read.
    expect(nodes.some((node) => node[HIDE_A] === true)).toBe(true);
    for (const node of nodes) {
      if (node[HIDE_A] === true) expect(typeof node[B]).toBe('number');
      else expect(node).not.toHaveProperty(B);
      expect(node).not.toHaveProperty(A);
    }
  });
});

describe('an answer that a later answer shows again', () => {
  // There are three levels, so each of three people must end with a level
  // of their own, and Level Twin must be the same as Level. A level that is
  // still claimed when nobody holds it leaves the last person without one.

  it('takes the value of the answer drawn while it was hidden, when the form had not asked it yet', () => {
    // Two people are given a level. Then Level is hidden until K is answered
    // true, and Level Twin is drawn first, while Level is hidden. A third
    // person, added afterwards, is asked Level.
    const nodes = generated(
      [
        nameGenerator([field(NAME)], [NAME], 2),
        alterForm('asks-level', [field(LEVEL)], [LEVEL]),
        alterForm(
          'shows-level-later',
          [
            field(LEVEL_TWIN),
            whenTrue('node', K, [field(LEVEL)]),
            whenMissing('node', NEVER, [field(K)]),
          ],
          [LEVEL, LEVEL_TWIN, K],
        ),
        nameGenerator(
          [field(NAME), field(LEVEL)],
          [NAME, LEVEL],
          1,
          'last-person',
        ),
      ],
      nodesOf,
    );
    expect(nodes).toHaveLength(SEEDS.length * 3);
    // Some people are shown Level again, so the check below is read.
    expect(nodes.some((node) => node[K] === true)).toBe(true);
    for (const node of nodes) {
      if (node[K] === true) expect(node[LEVEL]).toBe(node[LEVEL_TWIN]);
    }
  });

  it('is the same as the answer drawn while it was hidden, when it was answered on the same form', () => {
    // Level is asked while H has no answer, H while K has no answer, and
    // then Level Twin and K. Level is answered, H's answer hides it, Level
    // Twin is drawn while it is hidden, and K's answer hides H, which shows
    // Level again.
    const nodes = generated(
      [
        nameGenerator([field(NAME)], [NAME], 3),
        alterForm(
          'shows-level-again',
          [
            whenMissing('node', H, [field(LEVEL)]),
            whenMissing('node', K, [field(H)]),
            whenMissing('ego', NEVER, [field(LEVEL_TWIN)]),
            whenMissing('node', NEVER, [field(K)]),
          ],
          [LEVEL, H, LEVEL_TWIN, K],
        ),
      ],
      nodesOf,
    );
    expect(nodes).toHaveLength(SEEDS.length * 3);
    for (const node of nodes) {
      expect(node).toHaveProperty(K);
      expect(node).not.toHaveProperty(H);
      expect(node[LEVEL_TWIN]).toBe(node[LEVEL]);
    }
  });

  it('is the same as the answer drawn while it was hidden, on a name generator form', () => {
    // The same form as above, answered when each person is added.
    const nodes = generated(
      [
        nameGenerator(
          [
            field(NAME),
            whenMissing('node', H, [field(LEVEL)]),
            whenMissing('node', K, [field(H)]),
            whenMissing('ego', NEVER, [field(LEVEL_TWIN)]),
            whenMissing('node', NEVER, [field(K)]),
          ],
          [NAME, LEVEL, H, LEVEL_TWIN, K],
          3,
        ),
      ],
      nodesOf,
    );
    expect(nodes).toHaveLength(SEEDS.length * 3);
    for (const node of nodes) {
      expect(node).toHaveProperty(K);
      expect(node).not.toHaveProperty(H);
      expect(node[LEVEL_TWIN]).toBe(node[LEVEL]);
    }
  });
});

describe('the registry claims the unique values of the answers that a form keeps', () => {
  const TODAY = '2026-07-27';
  const scope = { entity: 'node', type: PERSON } as const;
  const registry = scopeKey(scope);
  const structural = codebook as unknown as GenerationContext['codebook'];

  const contextFor = (seed: number): GenerationContext => ({
    codebook: structural,
    valueGen: new ValueGenerator(seed, TODAY),
    config: resolveGenerationConfig({ today: TODAY }),
    usedRosterUids: new Set(),
    externalData: undefined,
    respectSkipLogicAndFiltering: false,
    formLanguage: ENGLISH_FORMS.formLanguage,
    formLocalization: ENGLISH_FORMS.localization,
    uniqueRegistry: new UniqueRegistry(),
    entityConstraints: {
      ego: new Map(),
      node: new Map([
        [
          PERSON,
          buildEntityConstraints(structural.node?.[PERSON]?.variables, TODAY),
        ],
      ]),
      edge: new Map(),
    },
    edgeVariablesAskedWhenShown: new Map(),
  });

  /** A network of `people` people, each with a name. */
  const peopleFor = (ctx: GenerationContext, people: number): NetworkDraft => {
    const draft: NetworkDraft = {
      egoUid: 'ego',
      egoAttributes: {},
      nodes: [],
      edges: [],
      stageMetadata: {},
    };
    handleNameGenerators(
      ctx,
      draft,
      nameGenerator(
        [field(NAME)],
        [NAME],
        people,
      ) as StageOfType<'NameGenerator'>,
    );
    expect(draft.nodes).toHaveLength(people);
    return draft;
  };

  const answer = (
    ctx: GenerationContext,
    draft: NetworkDraft,
    id: string,
    content: ContentNodes,
    asked: string[],
  ) =>
    handleAlterForm(
      ctx,
      draft,
      alterForm(id, content, asked) as StageOfType<'AlterForm'>,
    );

  const attributesOf = (node: NcNode) => node[entityAttributesProperty];

  const isClaimed = (
    ctx: GenerationContext,
    variable: string,
    value: VariableValue | undefined,
  ) => {
    const slot = uniqueSlotFor(ctx, scope, variable);
    expect(slot).toBeDefined();
    expect(value).toBeDefined();
    return ctx.uniqueRegistry.isTaken(registry, slot!.slot, value!, 'other');
  };

  it('gives back the claim on a hidden answer, though a sameAs sibling that the form does not hide holds the value', () => {
    // `unique` is Rank's own rule, and Rank no longer holds the value, so
    // nothing holds it to the rule.
    for (const seed of SEEDS) {
      const ctx = contextFor(seed);
      const draft = peopleFor(ctx, 1);
      answer(
        ctx,
        draft,
        'asks-rank',
        [field(RANK), field(RANK_TWIN)],
        [RANK, RANK_TWIN],
      );
      const person = attributesOf(draft.nodes[0]!);
      const value = person[RANK];
      expect(person[RANK_TWIN]).toBe(value);

      // X is drawn while the form hides Rank and does not ask its twin.
      answer(
        ctx,
        draft,
        'hides-rank',
        [whenTrue('node', NEVER, [field(RANK)]), field(X)],
        [RANK, X],
      );
      expect(person).not.toHaveProperty(RANK);
      expect(person[RANK_TWIN]).toBe(value);
      expect(isClaimed(ctx, RANK, value)).toBe(false);
    }
  });

  it('claims a hidden answer again when a later answer on the same form shows it again', () => {
    // Rank is asked while H has no answer, and H while K has no answer.
    // Rank is answered, H's answer hides it, and K's answer hides H, which
    // then reads as missing and shows Rank again with its answer.
    for (const seed of SEEDS) {
      const ctx = contextFor(seed);
      const draft = peopleFor(ctx, 1);
      answer(
        ctx,
        draft,
        'shows-rank-again',
        [
          whenMissing('node', H, [field(RANK)]),
          whenMissing('node', K, [field(H)]),
          whenMissing('node', NEVER, [field(K)]),
        ],
        [RANK, H, K],
      );
      const person = attributesOf(draft.nodes[0]!);
      expect(person).toHaveProperty(K);
      expect(person).not.toHaveProperty(H);
      expect(isClaimed(ctx, RANK, person[RANK])).toBe(true);
    }
  });

  /** The values that the registry claims in Level's slot, for anyone. */
  const levelClaims = (ctx: GenerationContext) =>
    ctx.uniqueRegistry.claimedCount(
      registry,
      uniqueSlotFor(ctx, scope, LEVEL)!.slot,
      'other',
    );

  it('claims only the value that an answer shown again takes when it is drawn again', () => {
    let shownAgain = 0;
    for (const seed of SEEDS) {
      const ctx = contextFor(seed);
      const draft = peopleFor(ctx, 1);
      answer(ctx, draft, 'asks-level', [field(LEVEL)], [LEVEL]);
      // Level is hidden until K is answered true, and Level Twin is drawn
      // while it is hidden.
      answer(
        ctx,
        draft,
        'shows-level-later',
        [
          field(LEVEL_TWIN),
          whenTrue('node', K, [field(LEVEL)]),
          whenMissing('node', NEVER, [field(K)]),
        ],
        [LEVEL, LEVEL_TWIN, K],
      );
      const person = attributesOf(draft.nodes[0]!);
      if (person[K] === true) {
        shownAgain += 1;
        expect(person[LEVEL]).toBe(person[LEVEL_TWIN]);
        expect(levelClaims(ctx)).toBe(1);
        expect(isClaimed(ctx, LEVEL, person[LEVEL])).toBe(true);
      } else {
        // Level is cleared, and its twin declares no unique rule, so the
        // person claims no level at all.
        expect(person).not.toHaveProperty(LEVEL);
        expect(levelClaims(ctx)).toBe(0);
      }
    }
    expect(shownAgain).toBeGreaterThan(0);
    expect(shownAgain).toBeLessThan(SEEDS.length);
  });

  it('claims only the value that an answer shown again after it was answered takes', () => {
    for (const seed of SEEDS) {
      const ctx = contextFor(seed);
      const draft = peopleFor(ctx, 1);
      answer(
        ctx,
        draft,
        'shows-level-again',
        [
          whenMissing('node', H, [field(LEVEL)]),
          whenMissing('node', K, [field(H)]),
          whenMissing('ego', NEVER, [field(LEVEL_TWIN)]),
          whenMissing('node', NEVER, [field(K)]),
        ],
        [LEVEL, H, LEVEL_TWIN, K],
      );
      const person = attributesOf(draft.nodes[0]!);
      expect(person).toHaveProperty(K);
      expect(person[LEVEL]).toBe(person[LEVEL_TWIN]);
      expect(levelClaims(ctx)).toBe(1);
      expect(isClaimed(ctx, LEVEL, person[LEVEL])).toBe(true);
    }
  });

  it('keeps an answer, and its claim, when the form shows it again a second time', () => {
    // Each field is asked while the next one has no answer, so each answer
    // hides the field before it and shows the one before that again. Level
    // is shown again twice: it is drawn again the first time, and keeps its
    // value the second time, so the form ends.
    for (const seed of SEEDS) {
      const ctx = contextFor(seed);
      const draft = peopleFor(ctx, 1);
      answer(
        ctx,
        draft,
        'shows-level-twice',
        [
          whenMissing('node', H, [field(LEVEL)]),
          whenMissing('node', K, [field(H)]),
          whenMissing('node', X, [field(K)]),
          whenMissing('node', HIDE_A, [field(X)]),
          whenMissing('node', NEVER, [field(HIDE_A)]),
        ],
        [LEVEL, H, K, X, HIDE_A],
      );
      const person = attributesOf(draft.nodes[0]!);
      expect(person).toHaveProperty(HIDE_A);
      expect(person).toHaveProperty(K);
      expect(person).not.toHaveProperty(X);
      expect(person).not.toHaveProperty(H);
      expect(levelClaims(ctx)).toBe(1);
      expect(isClaimed(ctx, LEVEL, person[LEVEL])).toBe(true);
    }
  });

  it('gives back the value of a hidden answer, and holds a shown sameAs sibling to none of its rules', () => {
    // A may only be 1. The form hides A, so it gives A's 1 back, and B,
    // which must be the same as A, is drawn while A is absent: it is held to
    // neither A's bounds nor A's unique rule, and claims nothing.
    const bs = new Set<VariableValue | undefined>();
    for (const seed of SEEDS) {
      const ctx = contextFor(seed);
      const draft = peopleFor(ctx, 1);
      answer(ctx, draft, 'asks-a', [field(A)], [A]);
      answer(
        ctx,
        draft,
        'shows-b',
        [whenTrue('node', NEVER, [field(A)]), field(B)],
        [A, B],
      );
      const person = attributesOf(draft.nodes[0]!);
      expect(person).not.toHaveProperty(A);
      expect(typeof person[B]).toBe('number');
      expect(isClaimed(ctx, A, 1)).toBe(false);
      bs.add(person[B]);
    }
    expect([...bs].some((b) => b !== 1)).toBe(true);
  });

  it('never gives back a value that a binning stage wrote, whose claim is another person’s', () => {
    // Two people are issued Low and High. Where the bin then sorts both
    // into High, the second person still holds the High that the registry
    // issued them, and the first holds a High that nobody issued them.
    const bin = {
      id: testId('bin'),
      label: en('Sort'),
      type: 'OrdinalBin',
      subject: { entity: 'node', type: PERSON },
      prompts: [{ id: testId('bin-prompt'), text: en('Sort'), variable: BAND }],
    } as unknown as StageOfType<'OrdinalBin'>;
    let collided = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const ctx = contextFor(seed);
      const draft = peopleFor(ctx, 2);
      answer(ctx, draft, 'asks-band', [field(BAND)], [BAND]);
      const [first, second] = draft.nodes.map(attributesOf) as [
        Record<string, VariableValue>,
        Record<string, VariableValue>,
      ];
      const issued = second[BAND];
      handleOrdinalBin(ctx, draft, bin);
      if (second[BAND] !== issued || first[BAND] !== issued) continue;
      collided += 1;

      // Only the first person answers a form that hides Band.
      answer(
        ctx,
        { ...draft, nodes: [draft.nodes[0]!] },
        'hides-band',
        [whenTrue('node', NEVER, [field(BAND)]), field(X)],
        [BAND, X],
      );
      expect(first).not.toHaveProperty(BAND);
      expect(second[BAND]).toBe(issued);
      expect(isClaimed(ctx, BAND, issued)).toBe(true);
    }
    expect(collided).toBeGreaterThan(0);
  });
});
