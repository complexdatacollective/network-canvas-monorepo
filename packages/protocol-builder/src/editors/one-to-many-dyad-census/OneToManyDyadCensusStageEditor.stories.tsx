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
import { oneToManyDyadCensusStageEditor } from './OneToManyDyadCensusStageEditor.ts';

const PERSON = fixtureTypeId('node', 'person');
const FAMILY_MEMBER = fixtureTypeId('node', 'family member');
const KNOWS = fixtureTypeId('edge', 'knows');
const LIVES_WITH = fixtureTypeId('edge', 'lives_with');
const ASKS_FOR_ADVICE = fixtureTypeId('edge', 'asks_for_advice');
const FAMILY_EDGE = fixtureTypeId('edge', 'family_edge');

const ROLE = 'Is the focal node the source or the target?';
const FOCAL_TYPES = 'Focal node types';
const LISTED_TYPES = 'Listed node types';
const REPEATED_PAIRS = 'Repeated pairs';
const ASK_ONCE =
  'Ask about each pair once. A node that has been shown is no longer listed.';

const meta = {
  title: 'Protocol Builder/Stage editors/One-to-Many Dyad Census',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('one-to-many-dyad-census-1'),
    // Through the dispatcher rather than by naming the component, so the story
    // also shows that this editor claims the interface its stage is of.
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={oneToManyDyadCensusStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The stage on which a participant is shown one node at a time, and selects the nodes from a list that the shown node has an edge with. Each prompt chooses its edge type, the node types at each end of the edge and, for a directed edge type, which end the shown node is at.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

const openPrompt = async (canvasElement: HTMLElement, position = 0) => {
  const canvas = within(canvasElement);
  await awaitPassiveEffects();
  const button = canvas.getAllByRole('button', { name: 'Edit prompt' })[
    position
  ];
  if (button === undefined) throw new Error('No prompt to edit');
  await userEvent.click(button);
  return within(await screen.findByRole('dialog'));
};

/**
 * A prompt about people, and the undirected edge type knows. The focal and
 * listed node types are ticked from every node type in the codebook. Each
 * pair of people comes up twice, so the prompt asks whether to ask about it
 * once or twice.
 */
export const OneTypeUndirected: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await expect(
      canvas.getByText(
        'Edges of type knows connect the focal node with the listed nodes. The focal node is of type person. The listed nodes are of type person.',
      ),
    ).toBeInTheDocument();

    const dialog = await openPrompt(canvasElement);
    await expect(
      await dialog.findByRole('radio', { name: 'knows' }),
    ).toBeChecked();
    await expect(dialog.queryByRole('radiogroup', { name: ROLE })).toBeNull();
    for (const group of [FOCAL_TYPES, LISTED_TYPES]) {
      const types = within(dialog.getByRole('group', { name: group }));
      await expect(
        types.getByRole('checkbox', { name: 'person' }),
      ).toBeChecked();
      await expect(
        types.getByRole('checkbox', { name: 'family member' }),
      ).not.toBeChecked();
    }
    await expect(
      within(
        dialog.getByRole('radiogroup', { name: REPEATED_PAIRS }),
      ).getByRole('radio', { name: ASK_ONCE }),
    ).toBeChecked();
  },
};

/**
 * A prompt about people, and the directed edge type
 * asks_for_advice, with the shown person at the target end. Every pair comes
 * up once in each direction, so the repeated pairs setting is not shown.
 */
export const OneTypeDirected: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement, 1);
    const role = within(await dialog.findByRole('radiogroup', { name: ROLE }));
    await expect(role.getByRole('radio', { name: 'The Target' })).toBeChecked();
    const summary =
      'Each node of type person is shown in turn. The participant selects nodes of type person from a list. Each selection creates an edge of type asks_for_advice from the selected node to the node that is shown.';
    await expect(dialog.getByText(summary)).toBeVisible();
    await expect(
      dialog.getByRole('textbox', { name: 'Prompt text' }),
    ).toHaveAccessibleDescription(expect.stringContaining(summary));
    await expect(
      dialog.queryByRole('radiogroup', { name: REPEATED_PAIRS }),
    ).toBeNull();
  },
};

/** Spectating: someone else is editing the stage, so every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};

/**
 * A prompt about people and family members, and a directed edge type
 * that goes from a person to a person or to a family member. With the focal
 * node at the source end, a family member cannot be the focal node, so its
 * checkbox is disabled and says why.
 */
export const TwoTypesConstrainedDirected: Story = {
  args: {
    stageId: testId('two-types-directed-one-to-many'),
    edgeTypes: {
      [KNOWS]: {
        name: 'knows',
        color: 'edge-color-seq-1',
        directed: true,
        endpointRules: [
          { sourceType: PERSON, targetType: PERSON },
          { sourceType: PERSON, targetType: FAMILY_MEMBER },
        ],
      },
    },
    stage: {
      type: 'OneToManyDyadCensus',
      fields: {
        label: { 'en-US': 'People and family' },
        prompts: [
          {
            id: testId('two-types-directed-one-to-many-prompt'),
            text: { 'en-US': 'Which of these people does this person know?' },
            createEdge: KNOWS,
            focalTypes: [PERSON],
            listedTypes: [PERSON, FAMILY_MEMBER],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    const role = within(await dialog.findByRole('radiogroup', { name: ROLE }));
    await expect(role.getByRole('radio', { name: 'The Source' })).toBeChecked();

    const focal = within(dialog.getByRole('group', { name: FOCAL_TYPES }));
    await expect(focal.getByRole('checkbox', { name: 'person' })).toBeChecked();
    const familyFocal = focal.getByRole('checkbox', { name: 'family member' });
    await expect(familyFocal).toHaveAttribute('aria-disabled', 'true');
    await expect(familyFocal).toHaveAccessibleDescription(
      'The “knows” edge type does not allow connections that start at this node type.',
    );
    await userEvent.click(familyFocal);
    await expect(familyFocal).not.toBeChecked();
    const listed = within(dialog.getByRole('group', { name: LISTED_TYPES }));
    await expect(
      listed.getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();
    await expect(
      dialog.queryByRole('radiogroup', { name: REPEATED_PAIRS }),
    ).toBeNull();

    // With the focal node at the target end, only a person can be listed.
    await userEvent.click(role.getByRole('radio', { name: 'The Target' }));
    await waitFor(async () => {
      await expect(
        listed.getByRole('checkbox', { name: 'family member' }),
      ).toHaveAttribute('aria-disabled', 'true');
    });
    await expect(
      focal.getByRole('checkbox', { name: 'family member' }),
    ).not.toHaveAttribute('aria-disabled');
  },
};

/**
 * A prompt about people and family members, and an undirected edge
 * type that connects a person only with a family member. A person and a
 * family member can each be the focal node, so each pair comes up twice and
 * the repeated pairs setting is shown.
 */
export const UndirectedConstrainedRepeatedPairs: Story = {
  args: {
    stageId: testId('undirected-repeats-one-to-many'),
    edgeTypes: {
      [KNOWS]: {
        name: 'knows',
        color: 'edge-color-seq-1',
        endpointRules: [{ sourceType: PERSON, targetType: FAMILY_MEMBER }],
      },
    },
    stage: {
      type: 'OneToManyDyadCensus',
      fields: {
        label: { 'en-US': 'People and family' },
        prompts: [
          {
            id: testId('undirected-repeats-one-to-many-prompt'),
            text: { 'en-US': 'Which of these people does this person know?' },
            createEdge: KNOWS,
            focalTypes: [PERSON, FAMILY_MEMBER],
            listedTypes: [PERSON, FAMILY_MEMBER],
            removeAfterConsideration: true,
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement);
    await expect(
      within(
        await dialog.findByRole('radiogroup', { name: REPEATED_PAIRS }),
      ).getByRole('radio', { name: ASK_ONCE }),
    ).toBeChecked();
    await expect(dialog.queryByRole('radiogroup', { name: ROLE })).toBeNull();

    // A family member alone at the focal end can be connected only to a
    // person, so each pair comes up once and the setting is hidden.
    await userEvent.click(
      within(dialog.getByRole('group', { name: FOCAL_TYPES })).getByRole(
        'checkbox',
        { name: 'person' },
      ),
    );
    await waitFor(async () => {
      await expect(
        dialog.queryByRole('radiogroup', { name: REPEATED_PAIRS }),
      ).toBeNull();
    });
  },
};

/**
 * A prompt about the edge type lives_with, which connects only family
 * members, that names people as its focal and listed node types. A person
 * cannot be connected by lives_with, so person cannot be ticked, and the
 * reason is shown in a popup over it. Family members can be ticked instead.
 */
export const AnUnusableEdgeType: Story = {
  args: {
    stageId: testId('unusable-edge-one-to-many'),
    stage: {
      type: 'OneToManyDyadCensus',
      fields: {
        label: { 'en-US': 'People' },
        prompts: [
          {
            id: testId('unusable-edge-one-to-many-prompt'),
            text: { 'en-US': 'Who does this person live with?' },
            createEdge: LIVES_WITH,
            focalTypes: [PERSON],
            listedTypes: [PERSON],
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
    for (const group of [FOCAL_TYPES, LISTED_TYPES]) {
      const types = within(dialog.getByRole('group', { name: group }));
      const person = types.getByRole('checkbox', { name: 'person' });
      await waitFor(async () => {
        await expect(person).not.toBeChecked();
      });
      await expect(person).toHaveAttribute('aria-disabled', 'true');
      await expect(person).toHaveAccessibleDescription(
        'The “lives_with” edge type does not allow connections to or from this node type.',
      );
      await userEvent.click(person);
      await expect(person).not.toBeChecked();
      const family = types.getByRole('checkbox', { name: 'family member' });
      await userEvent.click(family);
      await expect(family).toBeChecked();
    }
  },
};

/**
 * The list of prompts, with a prompt for each kind of edge type: knows is
 * undirected, supports is directed without allowed connections, and
 * asks_for_advice goes from a person to a person or to a family member, with
 * the focal node at the source end in one prompt and at the target end in
 * another. Each row shows the prompt's edge type, and the focal node types
 * joined to the listed node types by an edge with an arrowhead when the edge
 * type is directed.
 */
export const PromptSummaries: Story = {
  args: {
    stageId: testId('prompt-summaries-one-to-many'),
    edgeTypes: {
      [FAMILY_EDGE]: {
        name: 'supports',
        color: 'edge-color-seq-1',
        directed: true,
      },
    },
    stage: {
      type: 'OneToManyDyadCensus',
      fields: {
        label: { 'en-US': 'Support and advice' },
        prompts: [
          {
            id: testId('prompt-summaries-one-to-many-knows'),
            text: { 'en-US': 'Which of these people does this person know?' },
            createEdge: KNOWS,
            focalTypes: [PERSON],
            listedTypes: [PERSON],
            removeAfterConsideration: true,
          },
          {
            id: testId('prompt-summaries-one-to-many-supports'),
            text: { 'en-US': 'Who does this person support?' },
            createEdge: FAMILY_EDGE,
            focalTypes: [PERSON, FAMILY_MEMBER],
            listedTypes: [PERSON, FAMILY_MEMBER],
          },
          {
            id: testId('prompt-summaries-one-to-many-asks'),
            text: { 'en-US': 'Who does this person ask for advice?' },
            createEdge: ASKS_FOR_ADVICE,
            focalTypes: [PERSON],
            listedTypes: [PERSON, FAMILY_MEMBER],
          },
          {
            id: testId('prompt-summaries-one-to-many-asked'),
            text: { 'en-US': 'Who goes to this person for advice?' },
            createEdge: ASKS_FOR_ADVICE,
            focalTypes: [PERSON],
            listedTypes: [PERSON],
            focalRole: 'target',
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
        'Edges of type knows connect the focal node with the listed nodes. The focal node is of type person. The listed nodes are of type person.',
      ),
    ).toBeInTheDocument();
    await expect(
      canvas.getByText(
        'Edges of type asks_for_advice go from the listed nodes to the focal node. The listed nodes are of type person. The focal node is of type person.',
      ),
    ).toBeInTheDocument();
  },
};
