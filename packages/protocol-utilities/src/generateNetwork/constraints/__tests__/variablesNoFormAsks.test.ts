import { describe, expect, it } from 'vitest';

import type { Stage, StructuralCodebook } from '@codaco/protocol-validation';
import { entityAttributesProperty } from '@codaco/shared-consts';

import { ENGLISH_FORMS } from '../../../__tests__/englishForms.ts';
import { generateNetwork } from '../../../generateNetwork.ts';
import { SyntheticDataConstraintError } from '../error.ts';
import { variablesNoFormAsks } from '../stageWrites.ts';

/**
 * Three people, so a two-value `unique` space is one short of the count. Its
 * form asks only for a name, so no form asks `rank`.
 */
const nameGenerator = {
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
  prompts: [{ id: 'p1', text: 'Name people' }],
  form: {
    title: 'About this person',
    fields: [{ id: 'field-name', variable: 'name', prompt: 'Name' }],
  },
  behaviours: { minNodes: 3, maxNodes: 3 },
} as unknown as Stage;

const ordinalBin = {
  id: 'stage-bin',
  type: 'OrdinalBin',
  label: 'Sort people',
  subject: { entity: 'node', types: ['person'] },
  prompts: [{ id: 'p2', text: 'Sort', variable: 'rank' }],
} as unknown as Stage;

const codebook = {
  node: {
    person: {
      name: 'Person',
      color: 'node-color-seq-1',
      variables: {
        name: { name: 'Name', type: 'text', component: 'Text' },
        rank: {
          name: 'Rank',
          type: 'ordinal',
          component: 'RadioGroup',
          options: [
            { label: 'Low', value: 1 },
            { label: 'High', value: 2 },
          ],
          validation: { required: true, unique: true },
        },
      },
    },
  },
} as unknown as StructuralCodebook;

/** The same name generator, now also collecting `rank` in a form field. */
const nameGeneratorRankingRank = {
  ...nameGenerator,
  form: {
    title: 'About this person',
    fields: [{ id: 'field-1', variable: 'rank', prompt: 'Rank' }],
  },
} as unknown as Stage;

const narrativeDisplayingRank = {
  id: 'stage-narrative',
  type: 'Narrative',
  label: 'Review people',
  subject: { entity: 'node', types: ['person'] },
  presets: [
    {
      id: 'preset-1',
      label: 'Review',
      layout: 'layout',
      groupVariable: 'rank',
    },
  ],
} as unknown as Stage;

describe('a unique variable used only by a binning stage', () => {
  it('generates, because nothing in the interview validates it', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 3,
      codebook,
      stages: [nameGenerator, ordinalBin],
    });

    expect(network.nodes).toHaveLength(3);
    for (const node of network.nodes) {
      expect([1, 2]).toContain(node[entityAttributesProperty].rank);
    }
  });

  // The exemption rests on nothing rendering a field for the variable, so a
  // protocol that does render one takes it away again: there the participant
  // is shown a validation error, and generated data that could not pass is
  // data the preview should refuse rather than quietly produce.
  it('is still refused once a form field renders the same variable', () => {
    let error: unknown;
    try {
      generateNetwork({
        ...ENGLISH_FORMS,
        seed: 3,
        codebook,
        stages: [nameGeneratorRankingRank, ordinalBin],
      });
    } catch (thrown) {
      error = thrown;
    }

    expect(error).toBeInstanceOf(SyntheticDataConstraintError);
    if (!(error instanceof SyntheticDataConstraintError)) return;
    expect(error.conflicts).toHaveLength(1);
    expect(error.conflicts[0]?.variableNames).toEqual(['Rank']);
    expect(error.conflicts[0]?.rules).toEqual(['unique']);
  });

  it('generates when the only other reference is on a read-only stage', () => {
    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 3,
      codebook,
      stages: [nameGenerator, ordinalBin, narrativeDisplayingRank],
    });

    expect(network.nodes).toHaveLength(3);
  });

  it('generates when a form writer is proven unreachable', () => {
    const unreachableForm = {
      id: 'stage-form',
      type: 'AlterForm',
      label: 'About each person',
      subject: { entity: 'node', types: ['person'] },
      form: {
        fields: [{ id: 'field-1', variable: 'rank', prompt: 'Rank' }],
      },
      skipLogic: {
        action: 'SKIP',
        filter: {
          rules: [
            {
              id: 'missing-consent',
              type: 'ego',
              options: {
                attribute: 'consent',
                operator: 'NOT_EXISTS',
              },
            },
          ],
        },
      },
    } as unknown as Stage;

    const { network } = generateNetwork({
      ...ENGLISH_FORMS,
      seed: 3,
      codebook,
      stages: [nameGenerator, ordinalBin, unreachableForm],
      respectSkipLogicAndFiltering: true,
    });

    expect(network.nodes).toHaveLength(3);
  });
});

describe('variablesNoFormAsks', () => {
  const people = nameGenerator;

  const variables = {
    name: { name: 'Name', type: 'text' },
    rank: { name: 'Rank', type: 'ordinal' },
    contexts: { name: 'Contexts', type: 'categorical' },
    otherContext: { name: 'Other context', type: 'text' },
    given: { name: 'Given', type: 'boolean' },
    trusted: { name: 'Trusted', type: 'boolean' },
  };
  const edgeVariables = {
    strength: { name: 'Strength', type: 'ordinal' },
    asked: { name: 'Asked', type: 'boolean' },
  };
  const wide = {
    node: { person: { name: 'Person', variables } },
    edge: { knows: { name: 'Knows', variables: edgeVariables } },
  } as unknown as StructuralCodebook;

  const nodesOf = (stages: Stage[]) =>
    variablesNoFormAsks(wide, stages).node.get('person');

  it('names every variable that only a stage without a form gives', () => {
    const sociogram = {
      id: 'stage-sociogram',
      type: 'Sociogram',
      label: 'Sociogram',
      subject: { entity: 'node', types: ['person'] },
      layout: 'layout-1',
      prompts: [
        {
          id: 'p4',
          text: 'Tap',
          highlight: [{ id: 'entry', type: 'person', variable: 'trusted' }],
        },
      ],
    } as unknown as Stage;
    const giving = {
      ...people,
      prompts: [
        {
          id: 'p1',
          text: 'Name people',
          additionalAttributes: [{ variable: 'given', value: true }],
        },
      ],
    } as unknown as Stage;

    expect(nodesOf([giving, ordinalBin, sociogram])).toEqual(
      new Set(['rank', 'contexts', 'otherContext', 'given', 'trusted']),
    );
  });

  it('leaves out a variable that a form field also asks', () => {
    expect(nodesOf([nameGeneratorRankingRank, ordinalBin])).not.toContain(
      'rank',
    );
  });

  it('ignores a stage that only shows a variable', () => {
    expect(nodesOf([people, ordinalBin, narrativeDisplayingRank])).toContain(
      'rank',
    );
  });

  it('names a variable that two binning stages give', () => {
    const categoricalBin = {
      id: 'stage-categorical-bin',
      type: 'CategoricalBin',
      label: 'Sort people again',
      subject: { entity: 'node', types: ['person'] },
      prompts: [{ id: 'p3', text: 'Sort', variable: 'rank' }],
    } as unknown as Stage;

    expect(nodesOf([people, ordinalBin, categoricalBin])).toContain('rank');
  });

  // CategoricalBin's `otherVariable` is the one value a binning stage does
  // collect in a `Field`, so its rules are checked like any other field's.
  it("leaves out a categorical bin prompt's other variable", () => {
    const categoricalBin = {
      id: 'stage-categorical-bin',
      type: 'CategoricalBin',
      label: 'Sort people',
      subject: { entity: 'node', types: ['person'] },
      prompts: [
        {
          id: 'p3',
          text: 'Sort',
          variable: 'contexts',
          otherVariable: 'otherContext',
          otherVariablePrompt: 'Which?',
        },
      ],
    } as unknown as Stage;

    const unasked = nodesOf([people, categoricalBin]);
    expect(unasked).toContain('contexts');
    expect(unasked).not.toContain('otherContext');
  });

  it('names an edge variable that only a Tie Strength Census gives', () => {
    const tieStrength = {
      id: 'stage-tie-strength',
      type: 'TieStrengthCensus',
      label: 'How close',
      prompts: [
        {
          id: 'p5',
          text: 'How close?',
          nodeTypes: ['person'],
          createEdge: 'knows',
          edgeVariable: 'strength',
        },
      ],
    } as unknown as Stage;
    const edgeForm = {
      id: 'stage-edge-form',
      type: 'AlterEdgeForm',
      label: 'About each tie',
      subject: { entity: 'edge', type: 'knows' },
      form: { fields: [{ id: 'field-asked', variable: 'asked', prompt: 'Q' }] },
    } as unknown as Stage;

    expect(
      variablesNoFormAsks(wide, [people, tieStrength, edgeForm]).edge.get(
        'knows',
      ),
    ).toEqual(new Set(['strength']));
  });

  it('names no node variable for a protocol with a Family Pedigree', () => {
    const pedigree = {
      id: 'stage-pedigree',
      type: 'FamilyPedigree',
      label: 'Family',
      subject: { entity: 'node', types: ['person'] },
    } as unknown as Stage;

    expect(nodesOf([people, ordinalBin, pedigree])).toBeUndefined();
  });
});
