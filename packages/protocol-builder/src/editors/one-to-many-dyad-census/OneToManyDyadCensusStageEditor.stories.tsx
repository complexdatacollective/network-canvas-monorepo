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

const ROLE = 'Which end of each edge is the focal node?';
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
 * A stage that shows one node type, and a prompt about the undirected edge
 * type knows. Both ends of the edge are the stage's one node type, so the
 * diagram is shown without checkboxes. Each pair of people comes up twice, so
 * the prompt asks whether to ask about it once or twice.
 */
export const OneTypeUndirected: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();
    await expect(
      canvas.getByText(
        'Edges of type knows connect the focal node (person) with the listed nodes (person).',
      ),
    ).toBeInTheDocument();

    const dialog = await openPrompt(canvasElement);
    await expect(
      await dialog.findByRole('radio', { name: 'knows' }),
    ).toBeChecked();
    await expect(dialog.queryByRole('radiogroup', { name: ROLE })).toBeNull();
    await expect(dialog.queryByRole('group', { name: FOCAL_TYPES })).toBeNull();
    await expect(
      within(
        dialog.getByRole('radiogroup', { name: REPEATED_PAIRS }),
      ).getByRole('radio', { name: ASK_ONCE }),
    ).toBeChecked();
  },
};

/**
 * A stage that shows one node type, and a prompt about the directed edge type
 * asks_for_advice, with the shown person at the target end. Every pair comes
 * up once in each direction, so the repeated pairs setting is not shown.
 */
export const OneTypeDirected: Story = {
  play: async ({ canvasElement }) => {
    const dialog = await openPrompt(canvasElement, 1);
    const role = within(await dialog.findByRole('radiogroup', { name: ROLE }));
    await expect(role.getByRole('radio', { name: 'The target' })).toBeChecked();
    await expect(
      dialog.getByText(
        'Each node of type person is shown in turn. The participant selects nodes of type person from a list. Each selection creates an edge of type asks_for_advice from the selected node to the node that is shown.',
      ),
    ).toBeVisible();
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
 * A stage that shows two node types, with a prompt about a directed edge type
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
        subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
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
    await expect(role.getByRole('radio', { name: 'The source' })).toBeChecked();

    const focal = within(dialog.getByRole('group', { name: FOCAL_TYPES }));
    await expect(focal.getByRole('checkbox', { name: 'person' })).toBeChecked();
    const familyFocal = focal.getByRole('checkbox', { name: 'family member' });
    await expect(familyFocal).toBeDisabled();
    await expect(familyFocal).toHaveAccessibleDescription(
      'An edge of type knows cannot go from this node type to any node type on this stage.',
    );
    const listed = within(dialog.getByRole('group', { name: LISTED_TYPES }));
    await expect(
      listed.getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();
    await expect(
      dialog.queryByRole('radiogroup', { name: REPEATED_PAIRS }),
    ).toBeNull();

    // With the focal node at the target end, only a person can be listed.
    await userEvent.click(role.getByRole('radio', { name: 'The target' }));
    await waitFor(async () => {
      await expect(
        listed.getByRole('checkbox', { name: 'family member' }),
      ).toBeDisabled();
    });
    await expect(
      focal.getByRole('checkbox', { name: 'family member' }),
    ).toBeEnabled();
  },
};

/**
 * A stage that shows two node types, with a prompt about an undirected edge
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
        subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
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
 * A prompt about the edge type lives_with, which connects only family members,
 * on a stage that shows only people. The prompt cannot be saved with it. After
 * another edge type is chosen, lives_with is listed apart from the others,
 * with the reason and a way to edit its allowed connections.
 */
export const AnUnusableEdgeType: Story = {
  args: {
    stageId: testId('unusable-edge-one-to-many'),
    stage: {
      type: 'OneToManyDyadCensus',
      fields: {
        label: { 'en-US': 'People' },
        subject: { entity: 'node', types: [PERSON] },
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
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await expect(
      await screen.findByText(
        'The edge type lives_with cannot connect any two of the node types on this stage. Choose another edge type, or change the allowed connections of lives_with.',
      ),
    ).toBeVisible();
    await expect(screen.getByRole('dialog')).toBeInTheDocument();

    await userEvent.click(dialog.getByRole('radio', { name: 'knows' }));
    const unusable = within(
      await dialog.findByRole('list', { name: 'Cannot be used on this stage' }),
    );
    await expect(
      unusable.getByText(
        'Its allowed connections do not include an edge between two nodes of type person.',
      ),
    ).toBeVisible();
    await expect(
      unusable.getByRole('button', {
        name: 'Edit allowed connections of lives_with',
      }),
    ).toBeVisible();
  },
};
