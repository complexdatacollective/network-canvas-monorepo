import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import StageEditor from '../../StageEditor.tsx';
import { fixtureStageId } from '../../testing/protocolFixture.ts';
import { StageEditorStoryHost } from '../../testing/StageEditorStoryHost.tsx';
import { networkComposerStageEditor } from './NetworkComposerStageEditor.ts';

const meta = {
  title: 'Protocol Builder/Stage editors/Network Composer',
  component: StageEditorStoryHost,
  args: {
    stageId: fixtureStageId('network-composer-1'),
    // Through the dispatcher rather than by naming the component, so the story
    // also shows that this editor claims the interface its stage is of.
    renderEditor: ({ actions, ...editor }) => (
      <StageEditor
        {...editor}
        registry={networkComposerStageEditor}
        actions={actions}
      />
    ),
  },
  parameters: {
    layout: 'fullscreen',
    docs: {
      description: {
        component:
          'The canvas a participant builds their own network on. Opened on the shared all-interfaces protocol: the node type, the attributes a node is added and grouped by, and the kinds of connection that can be drawn all come from that protocol’s codebook, and saving hands the whole stage to the host.',
      },
    },
  },
  tags: ['autodocs'],
} satisfies Meta<typeof StageEditorStoryHost>;

export default meta;
type Story = StoryObj<typeof meta>;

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
      ).toHaveTextContent('Saved “Network Composer (revised)”.');
    });
    await expect(
      canvas.getByRole('region', { name: 'What the host was asked to commit' }),
    ).toHaveTextContent('"label": { "en-US": "Network Composer (revised)" }');
  },
};

/**
 * Adding a second node type: its row shows the words on its add button, it
 * gets a group of its own for its quick-add attribute and form, and groups
 * stop being offered, because a grouping attribute belongs to one node type.
 */
export const AddingANodeType: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();

    await userEvent.click(
      await canvas.findByRole('button', { name: 'Add a node type' }),
    );
    const dialog = within(await page.findByRole('dialog'));
    await userEvent.click(
      await dialog.findByRole('radio', { name: 'family member' }),
    );
    await userEvent.type(
      dialog.getByRole('textbox', { name: 'Button label' }),
      'Add a relative',
    );
    await userEvent.click(dialog.getByRole('button', { name: 'Add' }));

    // Each row shows the words on its add button beside its node type.
    const rows = within(
      await canvas.findByRole('region', { name: 'Node configuration' }),
    );
    await expect(await rows.findByText('Add a relative')).toBeInTheDocument();

    await expect(
      await canvas.findByRole('region', {
        name: 'Adding nodes of type family member',
      }),
    ).toBeInTheDocument();
    await expect(
      within(canvas.getByRole('region', { name: 'Group hulls' })).getByText(
        'Groups are available only when participants add one type of node on this stage.',
      ),
    ).toBeInTheDocument();
  },
};

/** Someone else holds the stage: every control is inert. */
export const Spectating: Story = {
  args: { readOnly: true },
};
