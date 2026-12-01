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
          'The stage on which a participant is shown one node and the group of nodes around it. Each prompt decides which way its edges point and, where it matters, whether a node stays in the list after it has been the focal node.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

/** What the researcher reads down the side of the stage. */
export const Editing: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    // The removal setting belongs to each prompt, so the stage has no
    // section for it.
    await expect(
      canvas.queryByRole('radio', { name: 'Remove them from the list' }),
    ).toBeNull();
    await expect(canvas.queryByRole('textbox', { name: 'Title' })).toBeNull();

    // The first prompt creates an undirected edge type, so a later turn could
    // ask about an edge that an earlier turn asked about.
    const [firstPrompt] = canvas.getAllByRole('button', {
      name: 'Edit prompt',
    });
    if (firstPrompt === undefined) throw new Error('No prompt to edit');
    await userEvent.click(firstPrompt);
    const dialog = within(await screen.findByRole('dialog'));
    await expect(
      await dialog.findByRole('radio', { name: 'Remove them from the list' }),
    ).toBeChecked();
    await expect(
      dialog.queryByRole('radiogroup', {
        name: 'Edges created on this prompt',
      }),
    ).toBeNull();
  },
};

/** Someone else holds the stage: every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};

/**
 * A stage that shows two node types, with a prompt about a directed edge type
 * that connects a person to a person or to a family member. A person who is
 * the focal node could be at either end of an edge, so the prompt asks which
 * way its edges point. A family member can only be at the target end, so the
 * choice does not apply to it. Every edge is asked about once, so the removal
 * setting is not shown.
 */
export const SeveralNodeTypesDirected: Story = {
  args: {
    stageId: testId('several-types-one-to-many'),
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
            id: testId('several-types-one-to-many-prompt'),
            text: { 'en-US': 'Which of these people does this person know?' },
            createEdge: KNOWS,
            focalTypes: [PERSON, FAMILY_MEMBER],
            focalRole: 'target',
            bucketSortOrder: [
              {
                id: testId('several-types-one-to-many-by-type'),
                property: '@type',
                order: [FAMILY_MEMBER, PERSON],
              },
            ],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));
    const dialog = within(await screen.findByRole('dialog'));
    await waitFor(async () => {
      await expect(
        dialog.getByRole('radio', {
          name: 'From the listed nodes to the focal node',
        }),
      ).toBeChecked();
    });
    await expect(
      dialog.getByText(
        /^This choice applies when a node of type person is the focal node, because the allowed connections of knows let a node of type person be at either end of an edge\./,
      ),
    ).toBeVisible();
    await expect(
      dialog.getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();
    await expect(
      dialog.queryByRole('radio', { name: 'Remove them from the list' }),
    ).toBeNull();
    await expect(
      dialog.getByRole('switch', { name: 'Bucket order' }),
    ).toBeChecked();
    await expect(
      dialog.getByRole('switch', { name: 'Bin order' }),
    ).not.toBeChecked();
    await expect(
      within(dialog.getByRole('list', { name: 'Order of node types' }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['family member', 'person']);
  },
};

/**
 * A prompt about a directed edge type that goes only from a person to a
 * family member, with both node types as focal node types. Each type is at
 * its own end of the edge, so the prompt does not ask for a direction and
 * neither type is an error. A person's turn and a family member's turn can ask
 * about the same edge, so the removal setting is shown.
 */
export const EachFocalTypeAtItsOwnEnd: Story = {
  args: {
    stageId: testId('own-end-one-to-many'),
    edgeTypes: {
      [KNOWS]: {
        name: 'knows',
        color: 'edge-color-seq-1',
        directed: true,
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
            id: testId('own-end-one-to-many-prompt'),
            text: { 'en-US': 'Which of these people does this person know?' },
            createEdge: KNOWS,
            focalTypes: [PERSON, FAMILY_MEMBER],
            removeAfterConsideration: true,
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));
    const dialog = within(await screen.findByRole('dialog'));
    await expect(
      await dialog.findByRole('radio', { name: 'Remove them from the list' }),
    ).toBeChecked();
    await expect(
      dialog.queryByRole('radiogroup', {
        name: 'Edges created on this prompt',
      }),
    ).toBeNull();
    await expect(
      dialog.getByRole('checkbox', { name: 'person' }),
    ).toBeChecked();
    await expect(
      dialog.getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();
    await expect(dialog.queryByText(/cannot connect/)).toBeNull();

    await userEvent.click(
      dialog.getByRole('radio', { name: 'Keep them in the list' }),
    );
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await waitFor(async () => {
      await expect(screen.queryByRole('dialog')).toBeNull();
    });
  },
};

/**
 * A prompt on a stage with two node types whose edge type connects only one
 * of them. Ticking family member as a focal node type shows why it does not
 * work, and the prompt cannot be saved while it stays ticked.
 */
export const AFocalTypeThatCannotBeConnected: Story = {
  args: {
    stageId: testId('unworkable-focal-one-to-many'),
    edgeTypes: {
      [KNOWS]: {
        name: 'knows',
        color: 'edge-color-seq-1',
        endpointRules: [{ sourceType: PERSON, targetType: PERSON }],
      },
    },
    stage: {
      type: 'OneToManyDyadCensus',
      fields: {
        label: { 'en-US': 'People and family' },
        subject: { entity: 'node', types: [PERSON, FAMILY_MEMBER] },
        prompts: [
          {
            id: testId('unworkable-focal-one-to-many-prompt'),
            text: { 'en-US': 'Who does this person know?' },
            createEdge: KNOWS,
            focalTypes: [PERSON],
          },
        ],
      },
    },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await awaitPassiveEffects();

    await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));
    const dialog = within(await screen.findByRole('dialog'));
    await userEvent.click(
      await dialog.findByRole('checkbox', { name: 'family member' }),
    );
    await expect(
      await dialog.findByText(
        'The edge type knows cannot connect a node of type family member to a node of any type on this stage, so the participant would have no nodes to select when a node of type family member is the focal node. Remove family member from the focal node types, or change the allowed connections of knows.',
      ),
    ).toBeVisible();
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await expect(screen.getByRole('dialog')).toBeInTheDocument();
  },
};
