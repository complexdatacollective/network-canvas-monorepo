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
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';
import { ValueGenerator } from '../../ValueGenerator.ts';
import { resolveGenerationConfig } from '../config.ts';
import { buildEntityConstraints } from '../constraints/buildConstraints.ts';
import { scopeKey } from '../constraints/generateEntityAttributes.ts';
import { UniqueRegistry } from '../constraints/uniqueRegistry.ts';
import type { GenerationContext } from '../context.ts';
import { answerClaims, uniqueSlotFor } from '../uniqueClaims.ts';

// A form never draws a field that it does not ask or that its logic hides,
// and it clears an answer that an earlier stage stored for a field that it
// asks but hides. A unique variable's value was issued to the entity when it
// was drawn, so clearing the answer gives the value back: a later form that
// asks the field can issue it again. Without that, each cleared value stays
// taken by nobody, and a value space that is just large enough for the
// entities runs out.

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

const SEEDS = Array.from({ length: 20 }, (_, index) => index + 1);

const PERSON = 'person';
const KNOWS = 'knows';

const NAME = testId('name');
const RANK = testId('rank');
const RANK_TWIN = testId('rank-twin');
const NEVER_ASKED = testId('never-asked');
const EDGE_NUMBER = testId('edge-number');
const EDGE_NEVER_ASKED = testId('edge-never-asked');

const en = (text: string): LocalizedString => ({ en: text });

const field = (variable: string) =>
  ({ kind: 'field', fieldId: `field-${variable}` }) as const;

const formField = (variable: string) => ({
  id: `field-${variable}`,
  variable,
  prompt: en('Question'),
});

/**
 * A logic block that shows `content` only when a Boolean value is true. The
 * tests read a value that no form asks, so the block is always hidden.
 */
const whenTrue = (
  role: 'ego' | 'node' | 'edge',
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

const form = (content: ContentNodes, variables: string[]) => ({
  content: en(printContentDocument(content)),
  fields: variables.map(formField),
});

const codebook = (twinValidation?: Record<string, unknown>): Codebook =>
  ({
    node: {
      [PERSON]: {
        color: 'node-color-seq-1',
        variables: {
          [NAME]: { name: 'name', type: 'text' },
          // Two values, 0.01 and 0.02: a later stage that asks again finds
          // one for each person only when the values of the answers that a
          // form discards are given back.
          [RANK]: {
            name: 'rank',
            type: 'number',
            validation: { unique: true, minValue: 0.01, maxValue: 0.02 },
          },
          ...(twinValidation === undefined
            ? {}
            : {
                [RANK_TWIN]: {
                  name: 'rank_twin',
                  type: 'number',
                  validation: twinValidation,
                },
              }),
          [NEVER_ASKED]: { name: 'never_asked', type: 'boolean' },
        },
      },
    },
    edge: {
      [KNOWS]: {
        color: 'edge-color-seq-1',
        variables: {
          [EDGE_NUMBER]: {
            name: 'edge_number',
            type: 'number',
            validation: { unique: true, minValue: 1, maxValue: 1 },
          },
          [EDGE_NEVER_ASKED]: { name: 'edge_never_asked', type: 'boolean' },
        },
      },
    },
  }) as unknown as Codebook;

const nameGenerator = (content: ContentNodes, variables: string[]): Stage =>
  ({
    id: testId('name-generator'),
    label: en('Name generator'),
    type: 'NameGenerator',
    subject: { entity: 'node', type: PERSON },
    form: { title: en('Add a person'), ...form(content, variables) },
    prompts: [{ id: testId('name-generator-prompt'), text: en('Who?') }],
    behaviours: { minNodes: 2, maxNodes: 2 },
  }) as unknown as Stage;

const alterForm = (
  id: string,
  content: ContentNodes,
  variables: string[],
): Stage =>
  ({
    id: testId(id),
    label: en('About each person'),
    type: 'AlterForm',
    subject: { entity: 'node', type: PERSON },
    form: form(content, variables),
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
  variables: string[],
): Stage =>
  ({
    id: testId(id),
    label: en('About each relationship'),
    type: 'AlterEdgeForm',
    subject: { entity: 'edge', type: KNOWS },
    form: form(content, variables),
  }) as unknown as Stage;

const run = (stages: Stage[], seed: number, book = codebook()): NcNetwork =>
  generateNetwork({
    ...ENGLISH_FORMS,
    codebook: book,
    stages,
    seed,
    config: { censusEdgeProbability: { min: 1, max: 1 } },
  }).network;

const ranksOf = (network: NcNetwork) =>
  network.nodes
    .map((node) => Number(node[entityAttributesProperty][RANK]))
    .toSorted((a, b) => a - b);

const asksRank = alterForm('asks-rank', [field(RANK)], [RANK]);

describe('a form gives back the unique values of the answers that it discards', () => {
  it('on a name generator form that hides the field', () => {
    const stages = [
      nameGenerator(
        [field(NAME), whenTrue('node', NEVER_ASKED, [field(RANK)])],
        [NAME, RANK],
      ),
      asksRank,
    ];
    for (const seed of SEEDS) {
      expect(ranksOf(run(stages, seed))).toEqual([0.01, 0.02]);
    }
  });

  it('on a name generator form that does not place the field', () => {
    const stages = [nameGenerator([field(NAME)], [NAME, RANK]), asksRank];
    for (const seed of SEEDS) {
      expect(ranksOf(run(stages, seed))).toEqual([0.01, 0.02]);
    }
  });

  it('on an alter form that hides the field', () => {
    // The name generator stores a rank for each person, which the form that
    // hides the field clears.
    const stages = [
      nameGenerator([field(NAME), field(RANK)], [NAME, RANK]),
      alterForm(
        'hides-rank',
        [whenTrue('node', NEVER_ASKED, [field(RANK)])],
        [RANK],
      ),
      asksRank,
    ];
    for (const seed of SEEDS) {
      expect(ranksOf(run(stages, seed))).toEqual([0.01, 0.02]);
    }
  });

  it('on an alter edge form that hides the field', () => {
    const stages = [
      nameGenerator([field(NAME)], [NAME]),
      dyadCensus,
      alterEdgeForm(
        'hides-edge-number',
        [whenTrue('edge', EDGE_NEVER_ASKED, [field(EDGE_NUMBER)])],
        [EDGE_NUMBER],
      ),
      alterEdgeForm('asks-edge-number', [field(EDGE_NUMBER)], [EDGE_NUMBER]),
    ];
    for (const seed of SEEDS) {
      const { edges } = run(stages, seed);
      expect(edges).toHaveLength(1);
      expect(edges[0]![entityAttributesProperty][EDGE_NUMBER]).toBe(1);
    }
  });
});

describe('answerClaims', () => {
  const TODAY = '2026-07-27';
  const scope = { entity: 'node', type: PERSON } as const;

  // RANK_TWIN must equal RANK, but only RANK declares unique, so RANK's
  // values are claimed in a slot of its own.
  const contextFor = (): GenerationContext => {
    const book = codebook({ sameAs: RANK });
    return {
      codebook: book,
      valueGen: new ValueGenerator(1, TODAY),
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
            buildEntityConstraints(book.node?.[PERSON]?.variables, TODAY),
          ],
        ]),
        edge: new Map(),
      },
      edgeVariablesAskedWhenShown: new Map(),
    };
  };

  /**
   * Gives back the values of `variables` for a node that holds 1 in both,
   * and says if 1 is still issued.
   */
  const stillIssuedAfterReleasing = (variables: string[]): boolean => {
    const ctx = contextFor();
    expect(uniqueSlotFor(ctx, scope, RANK_TWIN)).toBeUndefined();
    const slot = uniqueSlotFor(ctx, scope, RANK);
    expect(slot).toEqual({ slot: RANK });
    ctx.uniqueRegistry.claim(scopeKey(scope), slot!.slot, 1, 'person');

    const attributes = { [RANK]: 1, [RANK_TWIN]: 1 };
    answerClaims(ctx, scope, 'person', attributes).release(new Set(variables));
    return ctx.uniqueRegistry.isTaken(scopeKey(scope), slot!.slot, 1, 'other');
  };

  it('gives back the value of an answer that a sameAs sibling still holds', () => {
    // The sibling declares no unique rule, so nothing holds the value to it.
    expect(stillIssuedAfterReleasing([RANK])).toBe(false);
  });

  it('gives back nothing for a sibling that declares no unique rule', () => {
    expect(stillIssuedAfterReleasing([RANK_TWIN])).toBe(true);
  });
});
