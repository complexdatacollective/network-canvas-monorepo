import type { Meta, StoryObj } from '@storybook/react-vite';
import { type ComponentProps, useState } from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import DialogProvider from '@codaco/fresco-ui/dialogs/DialogProvider';
import { awaitPassiveEffects } from '@codaco/fresco-ui/storybook-support/awaitPassiveEffects';

import { EditorHostProvider } from '../host/EditorHostProvider.tsx';
import { createMemoryEditorHost } from '../testing/memoryEditorHost.tsx';
import { fixtureProtocol } from '../testing/protocolFixture.ts';
import { PreviewControls } from './PreviewControls.tsx';

const protocol = fixtureProtocol();

/** The foot of a sidebar, where the controls take the width that they have. */
function SidebarFoot(props: ComponentProps<typeof PreviewControls>) {
  const [host] = useState(() => createMemoryEditorHost({ protocol }));
  return (
    <DialogProvider>
      <EditorHostProvider host={host}>
        <div className="bg-surface text-surface-contrast flex h-dvh w-72 flex-col justify-end p-4">
          <PreviewControls {...props} />
        </div>
      </EditorHostProvider>
    </DialogProvider>
  );
}

const meta = {
  title: 'Preview/PreviewControls',
  component: PreviewControls,
  render: (args) => <SidebarFoot {...args} />,
  args: {
    getTarget: () => Promise.resolve({ protocol, startStage: 1 }),
    blockedReason: undefined,
  },
  parameters: {
    docs: {
      description: {
        component:
          'Opens a preview of the interview in a new window, with the settings that the button beside it opens. While the interview cannot be previewed, the button stays in the focus order and says why.',
      },
    },
  },
} satisfies Meta<typeof PreviewControls>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Ready: Story = {
  play: async ({ canvasElement }) => {
    await awaitPassiveEffects();
    await expect(
      within(canvasElement).getByRole('button', { name: 'Preview' }),
    ).not.toHaveAttribute('aria-disabled');
  },
};

/** A keyboard user who reaches the unavailable button is told the reason. */
export const Unavailable: Story = {
  args: { blockedReason: 'Finish this stage before you preview it.' },
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();
    await userEvent.tab();
    const button = page.getByRole('button', { name: 'Preview' });
    await expect(button).toHaveFocus();
    await expect(button).toHaveAccessibleDescription(
      'Finish this stage before you preview it.',
    );
    await waitFor(async () => {
      const [shown] = page
        .getAllByText('Finish this stage before you preview it.')
        .filter((element) => element !== button && element.checkVisibility());
      await expect(shown).toBeVisible();
    });
  },
};

/** The settings stay open while they are changed. */
export const Settings: Story = {
  play: async ({ canvasElement }) => {
    const page = within(canvasElement.ownerDocument.body);
    await awaitPassiveEffects();
    await userEvent.click(
      page.getByRole('button', { name: 'Preview settings' }),
    );
    const everything = await page.findByRole('switch', {
      name: 'Generate example attributes for all entities',
    });
    const entities = page.getByRole('switch', {
      name: 'Generate example entities',
    });
    await expect(entities).toBeDisabled();
    await userEvent.click(everything);
    await waitFor(() => expect(entities).toBeEnabled());
  },
};
