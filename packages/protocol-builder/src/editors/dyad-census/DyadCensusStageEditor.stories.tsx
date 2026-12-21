import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import StageEditor from '../../StageEditor.tsx';
import {
  fixtureStageId,
  fixtureTypeId,
} from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { testId } from '../../testing/testId.ts';
import { dyadCensusStageEditor } from './DyadCensusStageEditor.ts';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');
const LIVES_WITH = fixtureTypeId('edge', 'lives_with');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');

const PAIRS = 'Pairs that the participant is asked about';

const meta = {
  title: 'Protocol Builder/Stage editors/Dyad Census',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('dyad-census-1'),
    // Through the dispatcher rather than by naming the component, so the story
    // also shows that this editor claims the interface its stage is of.
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={dyadCensusStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The stage on which a participant is shown every pair of nodes and answers yes or no about an edge between them. Each prompt chooses its edge type and the node types that it asks about, and the dialog shows which pairs of node types the participant is asked about, in which directions, and how many questions each pair of nodes gets. A node type that the edge type cannot connect is shown faded and cannot be ticked, and the reason is shown in a popup over it.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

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

/** A stage with one prompt about people and family members. */
const twoTypeStage = (createEdge: string) => ({
  type: 'DyadCensus' as const,
  fields: {
    label: { 'en-US': 'People and family' },
    prompts: [
      {
        id: testId(`two-type-dyad-census-prompt-${createEdge}`),
        text: { 'en-US': 'Do these two know each other?' },
        createEdge,
        nodeTypes: [PERSON, FAMILY_MEMBER],
      },
    ],
  },
});

/** The node types that the prompt in the dialog asks about. */
const nodeTypesOf = (dialog: ReturnType<typeof within>) =>
  within(dialog.getByRole('group', { name: 'Node types' }));

const ONE_PERSON_PAIR_ONCE =
  'Each pair of nodes of type person is asked about once.';
const ONE_PERSON_PAIR_TWICE =
  'Each pair of nodes of type person is asked about twice, once for each direction of the edge.';

/** Renaming a stage and saving it: the whole editor, end to end. */
export const Editing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.type(
      canvas.getByRole('textbox', { name: 'Stage name' }),
      ' (revised)',
    );
    await userEvent.click(canvas.getByRole('button', { name: 'Save stage' }));

    await waitFor(async () => {
      await expect(
        canvas.getByRole('status', { name: 'Save status' }),
      ).toHaveTextContent('Saved “Dyad Census (revised)”.');
    });
  },
};

/** Someone else holds the stage: every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};

/**
 * One node type, and the undirected edge type knows, which connects any two
 * node types. Each pair of people is asked about once.
 */
export const OneTypeUndirected: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expect(await pairRows(dialog)).toEqual([ONE_PERSON_PAIR_ONCE]);
    await expect(
      dialog.getByText(
        'The participant is shown two nodes at a time and answers yes or no. Each pair of nodes is shown once. A yes creates an edge of type knows between the two nodes.',
        { exact: false },
      ),
    ).toBeVisible();
    await expect(
      nodeTypesOf(dialog).getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    await expect(
      nodeTypesOf(dialog).getByRole('checkbox', { name: 'family member' }),
    ).not.toBeChecked();
  },
};

/**
 * One node type, and an undirected edge type whose allowed connections
 * include an edge between two people. The stage asks the same questions as
 * one without allowed connections.
 */
export const OneTypeUndirectedWithRules: Story = {
  args: {
    edgeTypes: {
      [KNOWS]: {
        name: 'knows',
        color: 'edge-color-seq-2',
        endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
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
  args: {
    edgeTypes: {
      [KNOWS]: { name: 'knows', color: 'edge-color-seq-2', directed: true },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expect(await pairRows(dialog)).toEqual([ONE_PERSON_PAIR_TWICE]);
    await expect(
      dialog.getByText('Two questions about each pair, one for each direction'),
    ).toBeVisible();
    await expect(
      dialog.getByText(
        'Each pair of nodes is shown twice, once in each direction',
        { exact: false },
      ),
    ).toBeVisible();
  },
};

/**
 * One node type, and the directed edge type asks_for_advice, whose allowed
 * connections include an edge from a person to a person. That rule allows
 * both directions of a pair of people, so each pair is still asked about
 * twice.
 */
export const OneTypeDirectedWithRules: Story = {
  args: {
    stageId: testId('one-type-directed-rules-dyad-census'),
    stage: {
      type: 'DyadCensus',
      fields: {
        label: { 'en-US': 'Advice' },
        prompts: [
          {
            id: testId('one-type-directed-rules-dyad-census-prompt'),
            text: {
              'en-US': 'Does the first person ask the second for advice?',
            },
            createEdge: ASKS_FOR_ADVICE,
            nodeTypes: [PERSON],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expect(await pairRows(dialog)).toEqual([ONE_PERSON_PAIR_TWICE]);
    await expect(
      dialog.getByText(
        'Write a yes-or-no question about an edge from the first node to the second node',
        { exact: false },
      ),
    ).toBeVisible();
  },
};

/**
 * Two node types, and the undirected edge type knows without allowed
 * connections. Every pair of node types is asked about once.
 */
export const SeveralTypesUndirected: Story = {
  args: {
    stageId: testId('several-types-undirected-dyad-census'),
    stage: twoTypeStage(KNOWS),
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expect(await pairRows(dialog)).toEqual([
      ONE_PERSON_PAIR_ONCE,
      'Each pair of a node of type person and a node of type family member is asked about once.',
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
    stageId: testId('several-types-undirected-rules-dyad-census'),
    stage: twoTypeStage(KNOWS),
    edgeTypes: {
      [KNOWS]: {
        name: 'knows',
        color: 'edge-color-seq-2',
        endpointRules: [{ sourceType: PERSON, targetType: FAMILY_MEMBER }],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expect(await pairRows(dialog)).toEqual([
      'A pair of nodes of type person is not asked about, because the allowed connections of knows do not include this pair of node types.',
      'Each pair of a node of type person and a node of type family member is asked about once.',
      'A pair of nodes of type family member is not asked about, because the allowed connections of knows do not include this pair of node types.',
    ]);
    await expect(
      dialog.getByText(
        'A pair of nodes is shown once if the allowed connections of knows include its two node types',
        { exact: false },
      ),
    ).toBeVisible();
  },
};

/**
 * Two node types, and a directed edge type without allowed connections.
 * Every pair of node types is asked about in both directions.
 */
export const SeveralTypesDirected: Story = {
  args: {
    stageId: testId('several-types-directed-dyad-census'),
    stage: twoTypeStage(KNOWS),
    edgeTypes: {
      [KNOWS]: { name: 'knows', color: 'edge-color-seq-2', directed: true },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expect(await pairRows(dialog)).toEqual([
      ONE_PERSON_PAIR_TWICE,
      'Each pair of a node of type person and a node of type family member is asked about twice, once for each direction of the edge.',
      'Each pair of nodes of type family member is asked about twice, once for each direction of the edge.',
    ]);
  },
};

/**
 * Two node types, and the directed edge type asks_for_advice, which goes from
 * a person to a person or to a family member. A pair of people is asked about
 * in both directions, a person and a family member only from the person, and
 * two family members never.
 */
export const SeveralTypesDirectedWithRules: Story = {
  args: {
    stageId: testId('several-types-directed-rules-dyad-census'),
    stage: twoTypeStage(ASKS_FOR_ADVICE),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    // The list of prompts draws only the pairs that are asked about.
    await expect(
      canvas.getByText(
        'Each pair of a node of type person and a node of type family member is asked about once, about an edge from the node of type person to the node of type family member.',
      ),
    ).toBeInTheDocument();

    const dialog = await openPrompt(canvasElement);
    await expect(await pairRows(dialog)).toEqual([
      ONE_PERSON_PAIR_TWICE,
      'Each pair of a node of type person and a node of type family member is asked about once, about an edge from the node of type person to the node of type family member.',
      'A pair of nodes of type family member is not asked about, because the allowed connections of asks_for_advice do not include this pair of node types.',
    ]);
    await expect(
      dialog.getByText(
        'One question about each pair, in the direction of the arrow',
      ),
    ).toBeVisible();
    await expect(
      dialog.getByText(
        'A pair of nodes is shown once for each direction that the allowed connections of asks_for_advice include',
        { exact: false },
      ),
    ).toBeVisible();
  },
};

/**
 * A prompt about the edge type lives_with, which connects only family
 * members, that asks about people. The participant would be asked about no
 * pair, so the diagram says that no pair is asked about and the prompt cannot
 * be saved. Ticking family member in place of person fixes the prompt; once
 * person is unticked, it cannot be ticked again, and the reason is shown in
 * a popup over it.
 */
export const AnUnusableEdgeType: Story = {
  args: {
    stageId: testId('unusable-edge-dyad-census'),
    stage: {
      type: 'DyadCensus',
      fields: {
        label: { 'en-US': 'People' },
        prompts: [
          {
            id: testId('unusable-edge-dyad-census-prompt'),
            text: { 'en-US': 'Do these two people live together?' },
            createEdge: LIVES_WITH,
            nodeTypes: [PERSON],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expect(
      await dialog.findByRole('radio', { name: 'lives_with' }),
    ).toBeChecked();
    await expect(await pairRows(dialog)).toEqual([
      'A pair of nodes of type person is not asked about, because the allowed connections of lives_with do not include this pair of node types.',
    ]);
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await expect(
      await screen.findByText(
        'The edge type lives_with cannot connect two nodes of type person, so the participant would not be asked about any pair of nodes. Choose another edge type, change the node types of this prompt, or change the allowed connections of lives_with.',
      ),
    ).toBeVisible();
    await expect(screen.getByRole('dialog')).toBeInTheDocument();

    const person = nodeTypesOf(dialog).getByRole('checkbox', {
      name: 'person',
    });
    await expect(person).toHaveAccessibleDescription(
      'The “lives_with” edge type does not allow connections to or from this node type.',
    );
    await userEvent.click(
      nodeTypesOf(dialog).getByRole('checkbox', { name: 'family member' }),
    );
    await userEvent.click(person);
    await expect(person).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(person);
    await expect(person).not.toBeChecked();
    await expect(await pairRows(dialog)).toEqual([
      'Each pair of nodes of type family member is asked about once.',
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
    stageId: testId('prompt-summaries-dyad-census'),
    edgeTypes: {
      [FAMILY_EDGE]: {
        name: 'supports',
        color: 'edge-color-seq-1',
        directed: true,
      },
    },
    stage: {
      type: 'DyadCensus',
      fields: {
        label: { 'en-US': 'Support and advice' },
        prompts: [
          {
            id: testId('prompt-summaries-dyad-census-knows'),
            text: { 'en-US': 'Do these two people know each other?' },
            createEdge: KNOWS,
            nodeTypes: [PERSON],
          },
          {
            id: testId('prompt-summaries-dyad-census-supports'),
            text: { 'en-US': 'Does the first person support the second?' },
            createEdge: FAMILY_EDGE,
            nodeTypes: [PERSON, FAMILY_MEMBER],
          },
          {
            id: testId('prompt-summaries-dyad-census-advice'),
            text: {
              'en-US': 'Does the first person ask the second for advice?',
            },
            createEdge: ASKS_FOR_ADVICE,
            nodeTypes: [PERSON, FAMILY_MEMBER],
          },
          {
            id: testId('prompt-summaries-dyad-census-lives-with'),
            text: { 'en-US': 'Do these two family members live together?' },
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
    await expect(canvas.getAllByText(ONE_PERSON_PAIR_TWICE).length).toBe(2);
    // asks_for_advice never connects two family members, so that pair is
    // left out of its row; lives_with asks only about them.
    await expect(
      canvas.getAllByText(
        'Each pair of nodes of type family member is asked about once.',
      ).length,
    ).toBe(1);
  },
};
