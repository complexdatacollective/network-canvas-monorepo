import { describe, expect, it } from 'vitest';

import {
  asEntityAttributeReference,
  type Stage,
  type Variables,
} from '@codaco/protocol-validation';
import {
  entityAttributesProperty,
  entityPrimaryKeyProperty,
  type NcNode,
} from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../__tests__/englishForms.ts';
import { testId } from '../../__tests__/testId.ts';
import { generateNetwork } from '../../generateNetwork.ts';
import { ValueGenerator } from '../../ValueGenerator.ts';
import { resolveGenerationConfig } from '../config.ts';
import { buildEntityConstraints } from '../constraints/buildConstraints.ts';
import { UniqueRegistry } from '../constraints/uniqueRegistry.ts';
import type {
  GenerationContext,
  NetworkDraft,
  StageOfType,
} from '../context.ts';
import { handleSociogram, handleTieStrengthCensus } from '../stageHandlers.ts';

const TODAY = '2026-07-27';

type Codebook = Parameters<typeof generateNetwork>[0]['codebook'];

describe('stage-linear node writes', () => {
  it("keeps each prompt's distinct fixed attributes on its own nodes", () => {
    const codebook = {
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          variables: {
            name: { name: 'Name', type: 'text' },
            firstFlag: { name: 'First flag', type: 'boolean' },
            secondFlag: { name: 'Second flag', type: 'boolean' },
          },
        },
      },
    } as unknown as Codebook;
    const stage = {
      id: 'stage-people',
      type: 'NameGenerator',
      minNodesNotice: {
        en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        en: 'You have completed this task. Click the next arrow to continue.',
      },
      label: 'People',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'first-prompt',
          text: 'Name the first group',
          additionalAttributes: [{ variable: 'firstFlag', value: true }],
        },
        {
          id: 'second-prompt',
          text: 'Name the second group',
          additionalAttributes: [{ variable: 'secondFlag', value: true }],
        },
      ],
      behaviours: { minNodes: 1, maxNodes: 2 },
      form: { fields: [{ id: 'field-1', variable: 'name', prompt: 'Name' }] },
    } as unknown as Stage;

    let observedSecondPrompt = false;
    for (let seed = 1; seed <= 20; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [stage],
        seed,
      });
      const first = network.nodes.filter((node) =>
        node.promptIDs?.includes('first-prompt'),
      );
      const second = network.nodes.filter((node) =>
        node.promptIDs?.includes('second-prompt'),
      );
      observedSecondPrompt ||= second.length > 0;

      expect(
        first.every(
          (node) =>
            node[entityAttributesProperty].firstFlag === true &&
            node[entityAttributesProperty].secondFlag === undefined,
        ),
      ).toBe(true);
      expect(
        second.every(
          (node) =>
            node[entityAttributesProperty].firstFlag === undefined &&
            node[entityAttributesProperty].secondFlag === true,
        ),
      ).toBe(true);
    }

    expect(observedSecondPrompt).toBe(true);
  });

  it('gives highlights without the rules of a variable that no form asks', () => {
    // Highlighted is unique, and no form asks it, so the interview never
    // checks that rule: every person may be highlighted. Highlight echo must
    // be the same as Highlighted, but the form asks it before the Sociogram
    // gives Highlighted, so there is nothing to compare it with.
    const codebook = {
      node: {
        person: {
          name: 'Person',
          color: 'node-color-seq-1',
          variables: {
            highlighted: {
              name: 'Highlighted',
              type: 'boolean',
              validation: { unique: true },
            },
            highlightEcho: {
              name: 'Highlight echo',
              type: 'boolean',
              validation: {
                sameAs: asEntityAttributeReference('highlighted'),
              },
            },
          },
        },
      },
    } as unknown as Codebook;
    const people = {
      id: 'stage-people',
      type: 'NameGenerator',
      minNodesNotice: {
        en: '{count, plural, one {You must create at least # item before you can continue.} other {You must create at least # items before you can continue.}}',
      },
      maxNodesNotice: {
        en: 'You have completed this task. Click the next arrow to continue.',
      },
      label: 'People',
      subject: { entity: 'node', types: ['person'] },
      prompts: [{ id: 'people', text: 'Name people' }],
      behaviours: { minNodes: 2, maxNodes: 2 },
      form: {
        fields: [
          {
            id: 'field-1',
            variable: 'highlightEcho',
            prompt: 'Initial highlight',
          },
        ],
      },
    } as unknown as Stage;
    const sociogram = {
      id: 'stage-highlight',
      type: 'Sociogram',
      label: 'Highlight people',
      subject: { entity: 'node', types: ['person'] },
      layout: 'map',
      prompts: [
        { id: 'place', text: 'Place people' },
        {
          id: 'highlight',
          text: 'Highlight people',
          highlight: [{ id: 'entry', type: 'person', variable: 'highlighted' }],
        },
      ],
    } as unknown as Stage;

    const echoes = new Set<unknown>();
    for (let seed = 1; seed <= 20; seed++) {
      const { network } = generateNetwork({
        ...ENGLISH_FORMS,
        codebook,
        stages: [people, sociogram],
        seed,
        config: { sociogramHighlightProbability: 1 },
      });

      expect(network.nodes).toHaveLength(2);
      for (const node of network.nodes) {
        // Every node is placed, so the Sociogram's highlight write reached it.
        expect(node[entityAttributesProperty].map).toBeDefined();
        expect(node[entityAttributesProperty].highlighted).toBe(true);
        echoes.add(node[entityAttributesProperty].highlightEcho);
      }
    }
    expect(echoes).toEqual(new Set([true, false]));
  });

  it('gives a highlight without comparing it with another answer', () => {
    // Highlighted must be the same as Close, but the Sociogram asks it in no
    // form, so the interview never checks that rule: each person is
    // highlighted whatever their answer to Close.
    const variables: Variables = {
      close: { name: 'Close', type: 'boolean' },
      highlighted: {
        name: 'Highlighted',
        type: 'boolean',
        component: 'Boolean',
        options: [{ label: { 'en-US': 'Yes' }, value: true }],
        validation: { sameAs: asEntityAttributeReference('close') },
      },
    };
    const ctx: GenerationContext = {
      codebook: { node: { person: { name: 'Person', variables } } },
      valueGen: new ValueGenerator(1, TODAY),
      config: resolveGenerationConfig({
        today: TODAY,
        sociogramHighlightProbability: 1,
      }),
      usedRosterUids: new Set(),
      externalData: undefined,
      respectSkipLogicAndFiltering: false,
      formLanguage: ENGLISH_FORMS.formLanguage,
      formLocalization: ENGLISH_FORMS.localization,
      uniqueRegistry: new UniqueRegistry(),
      entityConstraints: {
        ego: new Map(),
        node: new Map([['person', buildEntityConstraints(variables, TODAY)]]),
        edge: new Map(),
      },
    };
    const person = (id: string, close: boolean): NcNode => ({
      [entityPrimaryKeyProperty]: id,
      type: 'person',
      [entityAttributesProperty]: { close },
    });
    const draft: NetworkDraft = {
      egoUid: 'ego',
      egoAttributes: {},
      nodes: [person('close', true), person('not-close', false)],
      edges: [],
      stageMetadata: {},
      sociogramWrites: new Map(),
    };

    handleSociogram(ctx, draft, {
      id: 'stage-highlight',
      type: 'Sociogram',
      label: 'Highlight people',
      subject: { entity: 'node', types: ['person'] },
      layout: 'map',
      prompts: [
        {
          id: 'highlight',
          text: 'Highlight people',
          highlight: [{ id: 'entry', type: 'person', variable: 'highlighted' }],
        },
      ],
    } as unknown as StageOfType<'Sociogram'>);

    expect(
      draft.nodes.map(
        ({ [entityAttributesProperty]: { close, highlighted } }) => ({
          close,
          highlighted,
        }),
      ),
    ).toEqual([
      { close: true, highlighted: true },
      { close: false, highlighted: true },
    ]);
  });

  it('gives a tie strength without the rules of a variable that no form asks', () => {
    // Strength is unique and must differ from Level, and its only option is
    // 1. The census asks it in no form, so the interview never checks those
    // rules: the edge is given Strength 1 although its Level is 1 and another
    // edge has already taken 1.
    const edgeVariables: Variables = {
      level: {
        name: 'Level',
        type: 'ordinal',
        options: [
          { id: testId('level-1'), label: { 'en-US': 'One' }, value: 1 },
        ],
      },
      strength: {
        name: 'Strength',
        type: 'ordinal',
        options: [
          { id: testId('strength-1'), label: { 'en-US': 'One' }, value: 1 },
        ],
        validation: {
          unique: true,
          differentFrom: asEntityAttributeReference('level'),
        },
      },
    };
    const ctx: GenerationContext = {
      codebook: {
        node: { person: { name: 'Person', variables: {} } },
        edge: { knows: { name: 'Knows', variables: edgeVariables } },
      },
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
        node: new Map([['person', new Map()]]),
        edge: new Map([
          ['knows', buildEntityConstraints(edgeVariables, TODAY)],
        ]),
      },
    };
    const person = (id: string): NcNode => ({
      [entityPrimaryKeyProperty]: id,
      type: 'person',
      [entityAttributesProperty]: {},
    });
    ctx.uniqueRegistry.claim('edge:knows', 'strength', 1, 'edge-other');
    const draft: NetworkDraft = {
      egoUid: 'ego',
      egoAttributes: {},
      nodes: [person('a'), person('b')],
      edges: [
        {
          [entityPrimaryKeyProperty]: 'edge-ab',
          type: 'knows',
          from: 'a',
          to: 'b',
          [entityAttributesProperty]: { level: 1 },
        },
      ],
      stageMetadata: {},
      sociogramWrites: new Map(),
    };

    handleTieStrengthCensus(
      ctx,
      draft,
      {
        id: 'stage-strength',
        type: 'TieStrengthCensus',
        label: 'Tie strength',
        prompts: [
          {
            id: 'strength',
            text: 'How strong is the tie?',
            nodeTypes: ['person'],
            createEdge: 'knows',
            edgeVariable: 'strength',
            negativeLabel: 'No tie',
          },
        ],
      } as unknown as StageOfType<'TieStrengthCensus'>,
      0,
    );

    expect(draft.edges.map((edge) => edge[entityAttributesProperty])).toEqual([
      { level: 1, strength: 1 },
    ]);
  });
});
