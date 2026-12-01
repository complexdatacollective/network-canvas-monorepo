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
          'The stage a participant is shown one person and the group around them in. It has a decision the two pairwise censuses do not: what becomes of a person once they have been considered, which is asked after the prompts that describe the task.',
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

    // Where this interface differs, in the order it is asked: the availability
    // question comes after the prompts whose task it is about.
    await expect(
      canvas.getByRole('radio', { name: 'Remove them from the list' }),
    ).toBeChecked();
    await expect(canvas.queryByRole('textbox', { name: 'Title' })).toBeNull();
  },
};

/** Someone else holds the stage: every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};

/**
 * A stage that shows two node types, with a prompt about a directed edge type
 * whose edges can only go to a family member. Only the direction "go from the
 * listed nodes to the focal node" works for both focal node types, so it is
 * chosen, and the summary says who each focal node type is asked about.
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
        behaviours: { removeAfterConsideration: true },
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

    await expect(
      canvas.getByText(
        'This choice applies only to prompts whose edge type is undirected. A prompt whose edge type is directed lists every node that the edge type allows on every turn.',
      ),
    ).toBeVisible();

    await userEvent.click(canvas.getByRole('button', { name: 'Edit prompt' }));
    const dialog = within(await screen.findByRole('dialog'));
    await waitFor(async () => {
      await expect(
        dialog.getByRole('radio', {
          name: 'go from the listed nodes to the focal node',
        }),
      ).toBeChecked();
    });
    await expect(
      dialog.getByRole('checkbox', { name: 'family member' }),
    ).toBeChecked();
    await expect(
      dialog.getByText('Each person is asked about: person.'),
    ).toBeVisible();
    await expect(
      dialog.getByText('Each family member is asked about: person.'),
    ).toBeVisible();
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
 * A prompt on a stage with two node types whose edge type connects only one
 * of them. The summary warns that family members are left out; ticking family
 * member as a focal node type shows why it does not work, and the prompt
 * cannot be saved while it stays ticked.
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
        behaviours: { removeAfterConsideration: false },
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
    await expect(
      await dialog.findByText(
        'Nodes of type family member are not part of this prompt, because the type is not a focal node type and no focal node is asked about nodes of that type.',
      ),
    ).toBeVisible();

    await userEvent.click(
      dialog.getByRole('checkbox', { name: 'family member' }),
    );
    await expect(
      await dialog.findByText(
        'This edge type cannot connect family member to any node type on this stage.',
      ),
    ).toBeVisible();
    await userEvent.click(dialog.getByRole('button', { name: 'Save' }));
    await expect(screen.getByRole('dialog')).toBeInTheDocument();
  },
};
