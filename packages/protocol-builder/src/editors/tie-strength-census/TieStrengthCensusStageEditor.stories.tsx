import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';
import type { SectionDoc } from '@codaco/protocol-builder-core/sections/apply';
import { sectionId } from '@codaco/protocol-builder-core/sections/taxonomy';

import StageEditor from '../../StageEditor.tsx';
import {
  fixtureProtocolSections,
  fixtureStageId,
  fixtureTypeId,
  fixtureVariableId,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { testId } from '../../testing/testId.ts';
import { tieStrengthCensusStageEditor } from './TieStrengthCensusStageEditor.ts';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');
const LIVES_WITH = fixtureTypeId('edge', 'lives_with');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');
const CLOSENESS = fixtureVariableId(
  { entity: 'edge', typeName: 'knows' },
  'closeness',
);

const PAIRS = 'Pairs that the participant is asked about';

const meta = {
  title: 'Protocol Builder/Stage editors/Tie-Strength Census',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('tie-strength-census-1'),
    // Through the dispatcher rather than by naming the component, so the story
    // also shows that this editor claims the interface its stage is of.
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={tieStrengthCensusStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The stage a participant rates every pair of people in. The same composition as the Dyad Census, and a prompt that records one more thing: the attribute of the connection whose ordered values are the scale the answer is given on. Each prompt chooses its edge type and the node types that it asks about, and the dialog shows which pairs of node types the participant is asked about.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Opening a prompt: the question, the connection it rates, and the scale. */
export const EditingAPrompt: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));

    // The row dialog is portalled out of the canvas, so it is found on the
    // document rather than inside the editor that opened it.
    const panel = await screen.findByRole('dialog');
    const dialog = within(panel);
    await waitFor(async () => {
      await expect(dialog.getByRole('radio', { name: 'knows' })).toBeChecked();
    });
    // The scale is the CONNECTION's attribute, not the person's.
    await expect(
      panel.querySelector('[data-attribute-type]'),
    ).toHaveTextContent('closeness');

    // Choosing a different attribute happens in a popup anchored to the
    // field, opened from inside this dialog. It is not a second modal, so the
    // dialog keeps its one dimmed layer, and the popup paints above the dialog
    // rather than behind it.
    await userEvent.click(dialog.getByRole('combobox', { name: /closeness/u }));

    const popup = await waitFor(() => {
      const opened = document.body.querySelector<HTMLElement>(
        '[data-attribute-picker-popup][data-open]',
      );
      if (opened === null) throw new Error('The attribute popup is closed.');
      return opened;
    });
    await expect(
      document.querySelectorAll('[data-modal-backdrop]'),
    ).toHaveLength(1);
    await waitFor(async () => {
      const { left, top, width, height } = popup.getBoundingClientRect();
      const front = document.elementFromPoint(
        left + width / 2,
        top + height / 2,
      );
      await expect(popup.contains(front)).toBe(true);
    });
  },
};

/**
 * The prompt shows the pairs of node types that the participant is asked
 * about, in the same diagram as the Dyad Census, under the edge type that the
 * prompt creates.
 */
export const PairsAskedAbout: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));

    const edgeGroup = within(
      await screen.findByRole('region', { name: 'Edge creation' }),
    );
    const pairs = within(
      await edgeGroup.findByRole('list', {
        name: 'Pairs that the participant is asked about',
      }),
    );
    await expect(pairs.getByText('One question about each pair')).toBeVisible();
    // Each edge type says whether it is directed and what it connects.
    await expect(
      edgeGroup.getAllByRole('radio')[0],
    ).toHaveAccessibleDescription('Undirected. Connects any two node types.');
  },
};

/** Someone else holds the stage: every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};

/**
 * The edge type knows as the fixture defines it, with its closeness scale,
 * changed by `changes`.
 */
const knows = (changes: SectionDoc): Record<string, SectionDoc> => ({
  [KNOWS]: {
    ...fixtureProtocolSections()[
      sectionId({ kind: 'codebookEdge', typeId: KNOWS })
    ],
    ...changes,
  },
});

/** A stage with one prompt about people and family members. */
const twoTypeStage = {
  type: 'TieStrengthCensus' as const,
  fields: {
    label: { 'en-US': 'People and family' },
    prompts: [
      {
        id: testId('two-type-tie-strength-census-prompt'),
        text: { 'en-US': 'How close are these two?' },
        createEdge: KNOWS,
        nodeTypes: [PERSON, FAMILY_MEMBER],
        edgeVariable: CLOSENESS,
      },
    ],
  },
};

const openPrompt = async (canvasElement: HTMLElement) => {
  const canvas = within(canvasElement);
  await awaitPassiveEffects();
  await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));
  return within(await screen.findByRole('dialog'));
};

/** What a screen reader says for each row of the diagram, in order. */
const pairRows = async (dialog: ReturnType<typeof within>) => {
  const list = await dialog.findByRole('list', { name: PAIRS });
  return within(list)
    .getAllByRole('listitem')
    .map((row) => row.querySelector('.sr-only')?.textContent);
};

/** Expects the node types ticked for the prompt in the dialog. */
const expectTicked = async (
  dialog: ReturnType<typeof within>,
  ticked: Readonly<{ person: boolean; familyMember: boolean }>,
) => {
  const group = within(
    await dialog.findByRole('group', { name: 'Node types' }),
  );
  const person = group.getByRole('checkbox', { name: 'person' });
  const family = group.getByRole('checkbox', { name: 'family member' });
  await (ticked.person
    ? expect(person).toBeChecked()
    : expect(person).not.toBeChecked());
  await (ticked.familyMember
    ? expect(family).toBeChecked()
    : expect(family).not.toBeChecked());
};

const ONE_PERSON_PAIR_ONCE =
  'Each pair of nodes of type person is asked about once.';
const ONE_PERSON_PAIR_TWICE =
  'Each pair of nodes of type person is asked about twice, once for each direction of the edge.';
const MIXED_PAIR_ONCE =
  'Each pair of a node of type person and a node of type family member is asked about once.';
const ONLY_PERSON = { person: true, familyMember: false };
const BOTH_TYPES = { person: true, familyMember: true };

/**
 * One node type, and the undirected edge type knows, which connects any two
 * node types. Each pair of people is asked about once.
 */
export const OneTypeUndirected: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expectTicked(dialog, ONLY_PERSON);
    await expect(await pairRows(dialog)).toEqual([ONE_PERSON_PAIR_ONCE]);
  },
};

/**
 * One node type, and an undirected edge type whose allowed connections
 * include an edge between two people. The prompt asks the same questions as
 * one without allowed connections.
 */
export const OneTypeUndirectedWithRules: Story = {
  args: {
    edgeTypes: knows({
      endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
    }),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expectTicked(dialog, ONLY_PERSON);
    await expect(await pairRows(dialog)).toEqual([ONE_PERSON_PAIR_ONCE]);
    await expect(
      dialog.getByRole('radio', { name: 'knows' }),
    ).toHaveAccessibleDescription(
      'Undirected. Allowed connections: between person and person.',
    );
  },
};

/**
 * One node type, and a directed edge type without allowed connections. Each
 * pair of people is asked about twice, once in each direction.
 */
export const OneTypeDirected: Story = {
  args: { edgeTypes: knows({ directed: true }) },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expectTicked(dialog, ONLY_PERSON);
    await expect(await pairRows(dialog)).toEqual([ONE_PERSON_PAIR_TWICE]);
  },
};

/**
 * One node type, and a directed edge type whose allowed connections include
 * an edge from a person to a person. That rule allows both directions of a
 * pair of people, so each pair is still asked about twice.
 */
export const OneTypeDirectedWithRules: Story = {
  args: {
    edgeTypes: knows({
      directed: true,
      endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
    }),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expectTicked(dialog, ONLY_PERSON);
    await expect(await pairRows(dialog)).toEqual([ONE_PERSON_PAIR_TWICE]);
    await expect(
      dialog.getByRole('radio', { name: 'knows' }),
    ).toHaveAccessibleDescription(
      'Directed. Allowed connections: person to person.',
    );
  },
};

/**
 * Two node types, and the undirected edge type knows without allowed
 * connections. Every pair of node types is asked about once.
 */
export const SeveralTypesUndirected: Story = {
  args: {
    stageId: testId('several-types-undirected-tie-strength-census'),
    stage: twoTypeStage,
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expectTicked(dialog, BOTH_TYPES);
    await expect(await pairRows(dialog)).toEqual([
      ONE_PERSON_PAIR_ONCE,
      MIXED_PAIR_ONCE,
      'Each pair of nodes of type family member is asked about once.',
    ]);
  },
};

/**
 * Two node types, and an undirected edge type whose allowed connections
 * include only an edge between a person and a family member. A pair of two
 * people or of two family members is never asked about, and the diagram says
 * why.
 */
export const SeveralTypesUndirectedWithRules: Story = {
  args: {
    stageId: testId('several-types-undirected-rules-tie-strength-census'),
    stage: twoTypeStage,
    edgeTypes: knows({
      endpointRules: [{ sourceType: PERSON, targetType: FAMILY_MEMBER }],
    }),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expectTicked(dialog, BOTH_TYPES);
    await expect(await pairRows(dialog)).toEqual([
      'A pair of nodes of type person is not asked about, because the allowed connections of knows do not include this pair of node types.',
      MIXED_PAIR_ONCE,
      'A pair of nodes of type family member is not asked about, because the allowed connections of knows do not include this pair of node types.',
    ]);
  },
};

/**
 * Two node types, and a directed edge type without allowed connections.
 * Every pair of node types is asked about in both directions.
 */
export const SeveralTypesDirected: Story = {
  args: {
    stageId: testId('several-types-directed-tie-strength-census'),
    stage: twoTypeStage,
    edgeTypes: knows({ directed: true }),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expectTicked(dialog, BOTH_TYPES);
    await expect(await pairRows(dialog)).toEqual([
      ONE_PERSON_PAIR_TWICE,
      'Each pair of a node of type person and a node of type family member is asked about twice, once for each direction of the edge.',
      'Each pair of nodes of type family member is asked about twice, once for each direction of the edge.',
    ]);
  },
};

/**
 * Two node types, and a directed edge type that goes from a person to a
 * person or to a family member. A pair of people is asked about in both
 * directions, a person and a family member only from the person, and two
 * family members never.
 */
export const SeveralTypesDirectedWithRules: Story = {
  args: {
    stageId: testId('several-types-directed-rules-tie-strength-census'),
    stage: twoTypeStage,
    edgeTypes: knows({
      directed: true,
      endpointRules: [
        { sourceType: PERSON, targetType: PERSON },
        { sourceType: PERSON, targetType: FAMILY_MEMBER },
      ],
    }),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expectTicked(dialog, BOTH_TYPES);
    await expect(await pairRows(dialog)).toEqual([
      ONE_PERSON_PAIR_TWICE,
      'Each pair of a node of type person and a node of type family member is asked about once, about an edge from the node of type person to the node of type family member.',
      'A pair of nodes of type family member is not asked about, because the allowed connections of knows do not include this pair of node types.',
    ]);
  },
};

/**
 * The list of prompts, with a prompt for each kind of edge type: knows is
 * undirected, supports is directed without allowed connections,
 * asks_for_advice goes from a person to a person or to a family member, and
 * lives_with connects only family members. Each row shows the prompt's edge
 * type, and the pairs of node types that it asks about joined by an edge with
 * an arrowhead for each direction that is asked about. A pair that is never
 * asked about is left out.
 */
export const PromptSummaries: Story = {
  args: {
    stageId: testId('prompt-summaries-tie-strength-census'),
    edgeTypes: {
      [FAMILY_EDGE]: {
        name: 'supports',
        color: 'edge-color-seq-1',
        directed: true,
      },
    },
    stage: {
      type: 'TieStrengthCensus',
      fields: {
        label: { 'en-US': 'Closeness, support and advice' },
        prompts: [
          {
            id: testId('prompt-summaries-tie-strength-knows'),
            text: { 'en-US': 'How close are these two people?' },
            createEdge: KNOWS,
            nodeTypes: [PERSON],
            edgeVariable: CLOSENESS,
          },
          {
            id: testId('prompt-summaries-tie-strength-supports'),
            text: {
              'en-US': 'How much does the first person support the second?',
            },
            createEdge: FAMILY_EDGE,
            nodeTypes: [PERSON, FAMILY_MEMBER],
          },
          {
            id: testId('prompt-summaries-tie-strength-advice'),
            text: {
              'en-US':
                'How often does the first person ask the second for advice?',
            },
            createEdge: ASKS_FOR_ADVICE,
            nodeTypes: [PERSON, FAMILY_MEMBER],
          },
          {
            id: testId('prompt-summaries-tie-strength-lives-with'),
            text: {
              'en-US': 'How long have these two family members lived together?',
            },
            createEdge: LIVES_WITH,
            nodeTypes: [FAMILY_MEMBER],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await expect(
      await canvas.findByText(
        'Each pair of a node of type person and a node of type family member is asked about once, about an edge from the node of type person to the node of type family member.',
      ),
    ).toBeInTheDocument();
    await expect(canvas.getAllByText(ONE_PERSON_PAIR_ONCE).length).toBe(1);
    await expect(canvas.getAllByText(ONE_PERSON_PAIR_TWICE).length).toBe(2);
  },
};
